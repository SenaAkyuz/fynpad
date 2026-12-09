import { File, Paths } from 'expo-file-system';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';

import { categoryLabel, listCategories } from '@/lib/categories';
import { formatAbsoluteDate, formatCurrency, toISODate } from '@/lib/format';
import { getTotals, listTransactions } from '@/lib/transactions';
import { distinctCurrencies } from '@/lib/currencyScope';
import type { Category, Currency, Locale, Transaction } from '@/types';
import { withExternalActivity } from '@/lib/externalActivity';

/** Çağıran taraftan gelen çevirici (react-i18next `t`). */
export type Translate = (key: string, options?: Record<string, unknown>) => string;

export type ExportFormat = 'csv' | 'pdf';

export type ExportParams = {
  /** ISO 'YYYY-MM-DD' */
  from: string;
  /** ISO 'YYYY-MM-DD' */
  to: string;
  format: ExportFormat;
  locale: Locale;
  t: Translate;
  /**
   * Özet satırlarının (gelir/gider/net) hesaplanacağı para birimi — profilin varsayılanı.
   * Eskiden toplam, ilk işlemin currency'siyle ETİKETLENİYOR ama tüm para birimleri
   * ham olarak toplanıyordu. Artık toplamlar bu currency'ye filtreli; işlem satırları
   * kendi para birimini göstermeye devam eder.
   */
  currency: Currency;
};

/** Sebebi koda göre ayırt edilebilen export hatası (UI mesajı için). */
export class ExportError extends Error {
  constructor(public code: 'NO_TRANSACTIONS' | 'SHARING_UNAVAILABLE' | 'UNKNOWN') {
    super(code);
    this.name = 'ExportError';
  }
}

/** Kategori adı: default'larda i18n anahtarı çevrilir, kullanıcının adı olduğu gibi yazılır. */
function categoryName(tx: Transaction, byId: Map<string, Category>, t: Translate): string {
  const cat = byId.get(tx.categoryId);
  return cat ? categoryLabel(cat, t) : t('dashboard.categories.other');
}

/** RFC 4180: ayraç/çift tırnak/yeni satır içeren alanları tırnakla, iç tırnağı ikiye katla. */
function csvCell(value: string, delimiter: string): string {
  if (value.includes(delimiter) || /["\n\r]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

/**
 * Excel, CSV'yi Windows'un liste ayırıcısına göre sütunlara böler: tr-TR'de ';', en-US'te ','.
 * Ondalık ayraç da aynı locale'i izlemeli — tr-TR'de '.' binlik ayırıcı sayıldığı için
 * "150.75" tutarı 15075 veya düz metin olarak okunur.
 */
function csvSyntax(locale: Locale): { delimiter: string; amount: (value: number) => string } {
  if (locale === 'tr') {
    return { delimiter: ';', amount: (v) => v.toFixed(2).replace('.', ',') };
  }
  return { delimiter: ',', amount: (v) => v.toFixed(2) };
}

function buildCsv(
  transactions: Transaction[],
  byId: Map<string, Category>,
  t: Translate,
  locale: Locale
): string {
  const { delimiter, amount } = csvSyntax(locale);

  const header = [
    t('export.columns.date'),
    t('export.columns.kind'),
    t('export.columns.category'),
    t('export.columns.amount'),
    t('export.columns.currency'),
    t('export.columns.note'),
    t('export.columns.recurring'),
  ];

  const rows = transactions.map((tx) => [
    tx.date,
    tx.kind === 'income' ? t('export.kindIncome') : t('export.kindExpense'),
    categoryName(tx, byId, t),
    amount(tx.amount),
    tx.currency,
    tx.note ?? '',
    tx.recurringRuleId ? t('export.yes') : t('export.no'),
  ]);

  return [header, ...rows]
    .map((cols) => cols.map((col) => csvCell(col, delimiter)).join(delimiter))
    .join('\r\n');
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function buildHtml(
  transactions: Transaction[],
  byId: Map<string, Category>,
  params: ExportParams
): string {
  const { from, to, locale, t } = params;
  // Para birimleri ASLA tek toplama karışmaz. Ana özet ana para biriminde (o dönemde kaydı yoksa
  // en çok kaydı olan para biriminde); diğer her para biriminin toplamı ayrı satırda.
  const present = distinctCurrencies(transactions);
  const currency =
    present.length === 0 || present.includes(params.currency)
      ? params.currency
      : (dominantOf(transactions) ?? params.currency);
  const totals = getTotals(transactions, currency);
  const otherLines = present
    .filter((c) => c !== currency)
    .map((c) => {
      const o = getTotals(transactions, c);
      return t('export.report.otherCurrencyLine', {
        currency: c,
        income: formatCurrency(o.income, c, locale),
        expense: formatCurrency(o.expense, c, locale),
        net: formatCurrency(o.net, c, locale),
      });
    });

  const rows = transactions
    .map((tx) => {
      const sign = tx.kind === 'income' ? '+' : '-';
      const amount = `${sign}${formatCurrency(tx.amount, tx.currency, locale)}`;
      return `<tr>
        <td class="muted">${escapeHtml(formatAbsoluteDate(tx.date, locale))}</td>
        <td><span class="pill ${tx.kind}">${escapeHtml(tx.kind === 'income' ? t('export.kindIncome') : t('export.kindExpense'))}</span></td>
        <td>${escapeHtml(categoryName(tx, byId, t))}</td>
        <td class="num ${tx.kind}">${escapeHtml(amount)}</td>
        <td class="muted">${escapeHtml(tx.note ?? '')}</td>
        <td class="muted">${escapeHtml(tx.recurringRuleId ? t('export.yes') : t('export.no'))}</td>
      </tr>`;
    })
    .join('');

  const period = `${formatAbsoluteDate(from, locale)} – ${formatAbsoluteDate(to, locale)}`;
  const generatedAt = formatAbsoluteDate(toISODate(new Date()), locale);
  const netClass = totals.net < 0 ? 'neg' : 'pos';

  // Tasarım: uygulamadaki "hero" dili — mürekkep (#17181B) üst blok + lime logo karosu, gelir yeşil
  // (#1E8A4C / koyu üstünde #5BD68B), gider mercan (#C93A30 / koyu üstünde #FF8A7E). Arka plan
  // renklerinin yazdırılması için print-color-adjust: exact.
  return `<!DOCTYPE html>
<html lang="${locale}">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <style>
    @page { margin: 28px; }
    * { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    body {
      font-family: -apple-system, "SF Pro Text", "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
      color: #17181B;
      margin: 0;
      font-size: 12px;
      font-variant-numeric: tabular-nums;
    }
    .hero { background: #17181B; color: #F2F3F5; border-radius: 22px; padding: 26px 28px 24px; }
    .brand { display: flex; align-items: center; gap: 10px; margin-bottom: 26px; }
    .brand-name { font-size: 17px; font-weight: 700; letter-spacing: -0.3px; }
    h1 { font-size: 30px; line-height: 1.1; font-weight: 700; letter-spacing: -0.8px; margin: 0 0 6px; }
    .period { color: #A3A6AD; font-size: 13px; margin: 0; }
    .stats { display: flex; gap: 10px; margin-top: 22px; }
    .stat { flex: 1; background: #24262B; border-radius: 16px; padding: 14px 16px; }
    .stat .label { color: #A3A6AD; font-size: 11px; margin-bottom: 6px; }
    .stat .value { font-size: 18px; font-weight: 700; letter-spacing: -0.3px; white-space: nowrap; }
    .stat.income .value { color: #5BD68B; }
    .stat.expense .value { color: #FF8A7E; }
    .stat.net { background: #C9F24A; }
    .stat.net .label { color: #3D4A0C; }
    .stat.net .value { color: #17181B; }
    .note { color: #6B6E76; font-size: 11px; margin: 14px 4px 18px; }
    table { width: 100%; border-collapse: collapse; }
    thead th {
      background: #F2F3F5; color: #6B6E76; font-weight: 600; font-size: 11px;
      text-align: left; padding: 10px 12px;
    }
    thead th:first-child { border-radius: 12px 0 0 12px; }
    thead th:last-child { border-radius: 0 12px 12px 0; }
    td { padding: 11px 12px; border-bottom: 1px solid #ECEDEF; vertical-align: top; }
    tr { page-break-inside: avoid; }
    td.num { text-align: right; white-space: nowrap; font-weight: 600; }
    td.income { color: #1E8A4C; }
    td.expense { color: #17181B; }
    td.muted { color: #6B6E76; }
    .pill { display: inline-block; border-radius: 999px; padding: 2px 9px; font-size: 10px; font-weight: 600; }
    .pill.income { background: #E3F3E9; color: #1E8A4C; }
    .pill.expense { background: #FBE3E0; color: #C93A30; }
    .footer { display: flex; justify-content: space-between; color: #9A9DA5; font-size: 10px; margin-top: 18px; }
    .neg { color: #C93A30; }
  </style>
</head>
<body>
  <div class="hero">
    <div class="brand">
      <svg width="30" height="30" viewBox="0 0 30 30" xmlns="http://www.w3.org/2000/svg">
        <rect width="30" height="30" rx="8" fill="#C9F24A"/>
        <rect x="7" y="9" width="16" height="2.6" rx="1.3" fill="#17181B"/>
        <rect x="7" y="13.7" width="12" height="2.6" rx="1.3" fill="#17181B"/>
        <rect x="7" y="18.4" width="8" height="2.6" rx="1.3" fill="#17181B"/>
      </svg>
      <span class="brand-name">MoneyPad</span>
    </div>
    <h1>${escapeHtml(t('export.report.title'))}</h1>
    <p class="period">${escapeHtml(period)}</p>
    <div class="stats">
      <div class="stat income">
        <div class="label">${escapeHtml(t('export.report.totalIncome'))}</div>
        <div class="value">${escapeHtml(formatCurrency(totals.income, currency, locale))}</div>
      </div>
      <div class="stat expense">
        <div class="label">${escapeHtml(t('export.report.totalExpense'))}</div>
        <div class="value">${escapeHtml(formatCurrency(totals.expense, currency, locale))}</div>
      </div>
      <div class="stat net">
        <div class="label">${escapeHtml(t('export.report.net'))}</div>
        <div class="value ${netClass}">${escapeHtml(formatCurrency(totals.net, currency, locale))}</div>
      </div>
    </div>
  </div>

  <p class="note">${escapeHtml(t('export.report.summaryIn', { currency }))}</p>
  ${otherLines.map((l) => `<p class="note">${escapeHtml(l)}</p>`).join('')}

  <table>
    <thead>
      <tr>
        <th>${escapeHtml(t('export.columns.date'))}</th>
        <th>${escapeHtml(t('export.columns.kind'))}</th>
        <th>${escapeHtml(t('export.columns.category'))}</th>
        <th style="text-align:right">${escapeHtml(t('export.columns.amount'))}</th>
        <th>${escapeHtml(t('export.columns.note'))}</th>
        <th>${escapeHtml(t('export.columns.recurring'))}</th>
      </tr>
    </thead>
    <tbody>${rows}</tbody>
  </table>

  <div class="footer">
    <span>MoneyPad</span>
    <span>${escapeHtml(t('export.report.generatedAt'))}: ${escapeHtml(generatedAt)}</span>
  </div>
</body>
</html>`;
}

/** Cache'e dosya yazar (varsa üzerine yazar) ve uri'sini döner. */
function writeCacheFile(filename: string, content: string): string {
  const file = new File(Paths.cache, filename);
  if (file.exists) {
    file.delete();
  }
  file.create();
  file.write(content);
  return file.uri;
}

/**
 * Seçili tarih aralığındaki işlemleri CSV veya PDF olarak üretip native share sheet'i açar.
 * Brief 5 madde 2. DB değişmez; sadece okuma + dosya üretimi.
 */
export async function exportTransactions(params: ExportParams): Promise<void> {
  const { from, to, format, locale, t } = params;

  if (!(await Sharing.isAvailableAsync())) {
    throw new ExportError('SHARING_UNAVAILABLE');
  }

  const [transactions, categories] = await Promise.all([
    listTransactions({ from, to }),
    listCategories(),
  ]);

  if (transactions.length === 0) {
    throw new ExportError('NO_TRANSACTIONS');
  }

  const byId = new Map(categories.map((c) => [c.id, c]));
  const base = `moneypad-transactions-${from}-to-${to}`;

  if (format === 'csv') {
    // Excel'in TR karakterlerini UTF-8 okuması için BOM ekle.
    const csv = '﻿' + buildCsv(transactions, byId, t, locale);
    const uri = writeCacheFile(`${base}.csv`, csv);
    await withExternalActivity(() =>
      Sharing.shareAsync(uri, {
        mimeType: 'text/csv',
        UTI: 'public.comma-separated-values-text',
        dialogTitle: t('export.title'),
      })
    );
    return;
  }

  const html = buildHtml(transactions, byId, params);
  const { uri: printedUri } = await Print.printToFileAsync({ html });

  // printToFileAsync rastgele isim verir → istenen isme taşı (kullanıcıya düzgün dosya adı).
  const dest = new File(Paths.cache, `${base}.pdf`);
  if (dest.exists) {
    dest.delete();
  }
  new File(printedUri).move(dest);

  await withExternalActivity(() =>
    Sharing.shareAsync(dest.uri, {
      mimeType: 'application/pdf',
      UTI: 'com.adobe.pdf',
      dialogTitle: t('export.title'),
    })
  );
}

/** Hızlı seçim aralıkları için ISO tarih aralığı üretir. */
export type QuickPick = 'thisMonth' | 'lastMonth' | 'thisYear' | 'last3Months' | 'allTime';

function dominantOf(transactions: Transaction[]): Currency | null {
  const counts = new Map<Currency, number>();
  for (const tx of transactions) counts.set(tx.currency, (counts.get(tx.currency) ?? 0) + 1);
  let best: Currency | null = null;
  let max = 0;
  for (const [c, n] of counts) {
    if (n > max) {
      best = c;
      max = n;
    }
  }
  return best;
}
