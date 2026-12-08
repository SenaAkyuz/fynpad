import * as Crypto from 'expo-crypto';
import { File } from 'expo-file-system';

import { decodeBytes, parseCsv, type Table } from '@/lib/importParse';
import { isMissingRelation } from '@/lib/installments';
import { supabase } from '@/lib/supabase';
import type { CategoryKind } from '@/types';

/** Dosya boyutu sınırı (banka dökümleri genelde < 1 MB). */
export const MAX_IMPORT_BYTES = 5 * 1024 * 1024;
/** Tek seferde içe aktarılabilecek satır (sunucu da aynı sınırı uygular). */
export const MAX_IMPORT_ROWS = 5000;
/** Geri alma penceresi (gün); sunucu da denetler. */
export const UNDO_DAYS = 7;

export type ImportSource = 'csv' | 'xlsx';

export class ImportFileError extends Error {
  constructor(public reason: 'tooLarge' | 'unsupported' | 'empty' | 'unreadable') {
    super(reason);
  }
}

/** Uzantı/MIME'a göre kaynak türü; desteklenmiyorsa null. */
export function importSourceOf(name: string, mime?: string | null): ImportSource | null {
  const ext = name.toLowerCase().split('.').pop() ?? '';
  if (
    ext === 'csv' ||
    ext === 'txt' ||
    mime === 'text/csv' ||
    mime === 'text/comma-separated-values'
  ) {
    return 'csv';
  }
  if (
    ext === 'xlsx' ||
    ext === 'xls' ||
    mime?.includes('spreadsheet') ||
    mime === 'application/vnd.ms-excel'
  ) {
    return 'xlsx';
  }
  return null;
}

/**
 * Dosyayı cihazda okur ve tabloya çevirir. Excel (xlsx/xls) için SheetJS yalnızca burada,
 * ihtiyaç anında yüklenir; CSV için kodlama (UTF-8 / Windows-1254) kendimiz çözülür.
 */
export async function readImportFile(
  uri: string,
  name: string,
  mime?: string | null
): Promise<{ table: Table; source: ImportSource }> {
  const source = importSourceOf(name, mime);
  if (!source) throw new ImportFileError('unsupported');
  const file = new File(uri);
  if (file.size > MAX_IMPORT_BYTES) throw new ImportFileError('tooLarge');
  let bytes: Uint8Array;
  try {
    bytes = await file.bytes();
  } catch {
    throw new ImportFileError('unreadable');
  }
  let table: Table;
  if (source === 'csv') {
    table = parseCsv(decodeBytes(bytes));
  } else {
    const XLSX = await import('xlsx');
    let wb: import('xlsx').WorkBook;
    try {
      // Formül, makro ve dış bağlantılar değerlendirilmez; yalnızca hücre değerleri okunur.
      wb = XLSX.read(bytes, {
        type: 'array',
        cellDates: false,
        cellFormula: false,
        cellHTML: false,
      });
    } catch {
      throw new ImportFileError('unreadable');
    }
    const sheet = wb.Sheets[wb.SheetNames[0]];
    table = sheet
      ? (XLSX.utils.sheet_to_json(sheet, {
          header: 1,
          raw: true,
          defval: null,
          blankrows: false,
        }) as Table)
      : [];
  }
  if (table.length < 2) throw new ImportFileError('empty');
  return { table, source };
}

/** Çift kayıt anahtarlarının SHA-256 özeti (sunucuda saklanan biçim). */
export async function hashImportKeys(keys: readonly string[]): Promise<string[]> {
  return Promise.all(
    keys.map((k) => Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, k))
  );
}

export type ImportRowPayload = {
  categoryId: string;
  amount: number;
  kind: CategoryKind;
  date: string;
  note: string | null;
  hash: string;
};

export async function importTransactions(input: {
  batchId: string;
  fileName: string;
  source: ImportSource;
  accountId: string;
  rows: ImportRowPayload[];
}): Promise<{ inserted: number; skipped: number }> {
  const { data, error } = await supabase.rpc('import_my_transactions', {
    p_batch_id: input.batchId,
    p_file_name: input.fileName,
    p_source: input.source,
    p_account_id: input.accountId,
    p_rows: input.rows.map((r) => ({
      category_id: r.categoryId,
      amount: r.amount,
      kind: r.kind,
      date: r.date,
      note: r.note,
      hash: r.hash,
    })),
  });
  if (error) throw error;
  const res = data as { inserted: number; skipped: number };
  return { inserted: Number(res.inserted), skipped: Number(res.skipped) };
}

export async function undoImport(batchId: string): Promise<number> {
  const { data, error } = await supabase.rpc('undo_my_import', { p_batch_id: batchId });
  if (error) throw error;
  return Number(data);
}

export type ImportBatch = {
  id: string;
  fileName: string | null;
  source: ImportSource;
  accountId: string | null;
  rowCount: number;
  createdAt: string;
};

/**
 * Geri alınabilir (son 7 gün, geri alınmamış, satırı olan) partiler. 0020 henüz uygulanmamışsa
 * `null` döner: ekran özelliği "hazır değil" olarak gösterir.
 */
export async function listImportBatches(): Promise<ImportBatch[] | null> {
  const since = new Date(Date.now() - UNDO_DAYS * 86400000).toISOString();
  const { data, error } = await supabase
    .from('import_batches')
    .select('id, file_name, source, account_id, row_count, created_at')
    .is('undone_at', null)
    .gt('row_count', 0)
    .gte('created_at', since)
    .order('created_at', { ascending: false });
  if (error) {
    if (isMissingRelation(error)) return null;
    throw error;
  }
  return (data ?? []).map((r) => ({
    id: r.id,
    fileName: r.file_name,
    source: r.source,
    accountId: r.account_id,
    rowCount: r.row_count,
    createdAt: r.created_at,
  }));
}
