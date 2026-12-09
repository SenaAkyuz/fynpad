# MoneyPad: İkincil ekranlar denetimi (audit-3)

Kapsam: accounts, account-detail, account-edit, installment, net-worth, planning, calendar, summary, subscriptions, subscription-edit, recurring-rules (+ `src/components/recurring`), categories (+ kategori düzenleme sheet'i), debts, debt-edit, import, export, listede olmayan diğer route'lar (`src/app/auth/callback.tsx`). Ayrıca `tr.json` / `en.json` tam metin denetimi.

Yöntem: Kod salt okunur incelendi; `store-screenshots/design-review/sheets/ekranlar-11…22.jpg` görüntüleri kontrol edildi. Repo dosyasına dokunulmadı, build alınmadı, cihaz veya Metro kullanılmadı. Yalnızca kodda ya da ekran görüntüsünde doğrulanan bulgular yazıldı. Doğrulanamayanlar "doğrulanmalı" olarak işaretlendi.

Etiketler: [Görsel] [UX] [Metin] [Finans] [Erişilebilirlik] [Bug]

> Not: Ekran görüntülerinin bir kısmı koddan eski. Örneğin hesap detayında görüntüde "Toplam net değer" yazıyor, kodda `accounts.balance` = "Bakiye" (`src/app/account-detail.tsx:236`). Çelişki olduğunda koddaki güncel durum raporlandı.

---

## 0. Tüm ekranlarda ortak, kök nedeni tek olan bulgular

1. **[Görsel] İkon karosu tonları dağınık.** `src/theme/tones.ts:56-62` adları şöyle eşliyor: `lime` = dolu lime (#C9F24A, "seçili" rengi), `sky` = yumuşak lime, `green` = mint, `coral` = pembe, geri kalanlar (`teal`, `violet`, `amber`, `neutral`) = gri. Ekranlar bu adları rastgele kullanıyor:
   - İşlem listesi: gelir `green`, gider `sky` (`src/components/dashboard/TransactionItem.tsx:78-83`).
   - Planlama, takvim (planlı satırlar), özet, tekrarlayan kurallar: ton verilmiyor, yani gri (`src/components/planning/PlannedItemRow.tsx:99`, `src/app/summary.tsx:192`, `src/components/recurring/RecurringRuleItem.tsx:60`).
   - Sonuç: aynı kategori bir ekranda açık lime, diğerinde gri. Takvimin "Bugün" kartında gerçekleşen işlemler lime, planlı satırlar gri olarak yan yana duruyor (ekranlar-14, "Finansal takvim").
   - **Öneri:** Kategori karosu için tek bir yardımcı kullanılsın, ör. `categoryTone(kind)`. Gelir `green`, gider `sky`, hiçbir zaman dolu `lime` olmasın.
2. **[Görsel] Dolu lime yanlış yerlerde.** Dolu lime "seçili" anlamı taşıyor ama şu yerlerde normal karo olarak kullanılıyor:
   - Nakit hesap ikonu (`src/components/accounts/accountMeta.ts:111`, `cash: tone 'lime'`).
   - Kategori boş durumu (`src/app/categories.tsx:139`).
   - Planlama boş durumu (`src/app/planning.tsx:142`).
   - İçe aktarma 3. adımı (`src/app/import.tsx:624`).

   Hesap listesindeki tüm nakit hesaplar "seçili" gibi görünüyor (ekranlar-11, "Hesaplar"; ekranlar-21, "Hesaplar · koyu").
3. **[Görsel] Para birimi seçici tek bileşenden gelmiyor.** Dört farklı uygulama var:
   - `CurrencyScopeSelector`: segmented, "Tümü" sonda (`src/app/subscriptions.tsx:91`).
   - `Chip tone="filled"`, "Tümü" yok (`src/app/planning.tsx:74-84`, `src/app/summary.tsx:131-143`).
   - `Chip`, "Tümü (EUR)" başta (`src/app/net-worth.tsx:~104-123`).
   - Yerel `Pill` (`src/app/account-edit.tsx:369-405`).

   **Öneri:** Görünüm kapsamı için `CurrencyScopeSelector`, form içi seçim için `Chip`.
4. **[UX] Para birimi görünümü global ve yan etkili.** Planlama, özet ve net varlıkta bir çipe dokunmak `setViewCurrency` ile ana sayfa, analiz ve abonelik görünümünü de değiştiriyor (`src/app/planning.tsx:55,81`, `src/app/summary.tsx:65,139`, `src/app/net-worth.tsx:~59,120`). Kullanıcıya bunu gösteren bir ipucu yok.
5. **[Görsel] Alt boşluk eksik.** Stack ekranlarının çoğu `Screen edges={['top']}` ve `paddingBottom: spacing['2xl']` (32dp) kullanıyor. SDK 54'te Android edge-to-edge açık ve 3 tuşlu gezinti çubuğu yaklaşık 48dp. Bu yüzden kaydırma sonundaki son satır çubuğun altında kalıyor:
   - Etkilenen ekranlar: accounts.tsx:53/243, account-detail.tsx:109/392, planning.tsx:68/200, calendar.tsx:131/271, summary.tsx:95/323, installment.tsx, debts.tsx:53/238, net-worth.tsx.
   - Kanıt: ekranlar-14 "Net varlık (aşağı)" görüntüsünde dipnotun son satırı "alacakları yönet." gezinti çubuğunun altında. "Planlama (aşağı)" görüntüsünde son satır çubuğa yapışık.
   - Tutarsızlık: recurring-rules ve categories `edges={['top','bottom']}` kullanıyor.
6. **[UX] Başlığı tekrar eden alt başlıklar.** `ScreenHeader` alt başlığı çoğu ekranda başlığı yineliyor ya da tanım veriyor:
   - `accounts.subtitle` "Nakit, banka, kart ve birikimlerin"
   - `debts.subtitle` "Kime borç verdin, kimden aldın"
   - `netWorth.subtitle` "Varlıkların eksi yükümlülüklerin"
   - `planning.subtitle`, `calendar.subtitle`, `summary.subtitle` "Gelir, gider ve öne çıkanlar"
   - `subscriptions.subtitle` "Aylık tekrarlanan ödemeler"
   - `recurring.subtitle`

   Kategoriler ekranında alt başlık yok (`src/app/categories.tsx:53`), yani ekranlar kendi aralarında da tutarsız. **Öneri:** Alt başlıklar kaldırılsın ya da yalnızca dinamik bilgi gösterilsin (ör. "3 hesap").
7. **[Bug] Kullanıcı adları `t()` üzerinden çevriliyor** (ayrıntı: Bölüm 18).
8. **[Erişilebilirlik] Aç/kapa satırlarında `accessibilityState.expanded` yok.** Arşivlenenler (`src/app/accounts.tsx:142-146`) ve kapananlar (`src/app/debts.tsx:133-137`) için.

---

## 1. Hesaplar: `src/app/accounts.tsx`

- [Görsel] Nakit hesap karoları dolu lime (`accounts.tsx:220` → `accountMeta.ts:111`). Banka hesapları `sky` (yumuşak lime), kart `violet` (gri). Yani ikon rengi hesap türünü tutarsız biçimde kodluyor. Ekranlar-11 ve ekranlar-21'de üç nakit hesabın üçü de lime.
- [Görsel] Özet kartında ilk para birimi büyük (40), diğerleri küçük (28) (`accounts.tsx:88`). Sıra ana para birimine göre değil, `totalsByCurrency` hesap sırasına göre (`src/lib/accounts.ts`, `Array.from(map.values())`). Bu yüzden büyük gösterilen birim ana para birimi olmayabilir.
- [Görsel] Varlık ve kart borcu satırı boşluk hilesiyle hizalanıyor: `` `${…}   ${…}` `` (3 boşluk, `accounts.tsx:94`). Ayrı `Text` blokları ya da `ValueRow` kullanılmalı.
- [UX] Aynı bilgi üç yerde tekrarlanıyor: hesaplar hero'su "Net, EUR €18.425", net varlık hero'su "Net varlık, EUR €18.425", ana hesap detayı €18.425 (ekranlar-11, ekranlar-13). Hesaplar hero'su sadeleştirilebilir.
- [UX] Gezinme satır tonları anlamsız: `tone="teal"` ve `tone="violet"` gri olarak çiziliyor (`accounts.tsx:128,134`). Planlama ekranındaki `NavRow`'lar ise `amber` (gri) ve `sky` (lime) (bkz. §6).
- [Erişilebilirlik] Hesap satırının `accessibilityLabel` değerinde alt satır yok (`accounts.tsx:216`). Kartın "Kullanılabilir …" ya da "Limit aşıldı" bilgisi ekran okuyucuya ulaşmıyor.
- [Erişilebilirlik] Arşiv aç/kapa satırında `expanded` durumu yok (`accounts.tsx:142-146`).
- Bileşen önerisi: `AccountListItem` → `components/accounts/AccountRow`. Özet → ortak "HeroCard". Arşiv toggle → ortak `DisclosureRow` (debts ekranı ile ortaklaştırılabilir).

## 2. Hesap detayı: `src/app/account-detail.tsx`

- [UX] Gün kartlarının her biri ayrı beyaz kart. Tek işlemli günlerde art arda çok sayıda kart çıkıyor ve görsel kalabalık oluşuyor (ekranlar-11, "Hesap detayı").
- [Görsel] Boş durum ikonu `accountTone` ile çiziliyor. Nakit hesapta bu dolu lime karo demek (`account-detail.tsx:151`).
- [Erişilebilirlik] `DebtFlowRow` ve `TransferRow` etiketlerinde tutar yok, yalnızca başlık ve alt başlık var (`account-detail.tsx:310`, `364`).
- [Bug/Perf] Hesap geçmişi sayfalanmadan, `ScrollView` içinde `map` ile render ediliyor (`account-detail.tsx:153-200`). Geçmişi uzun hesaplarda yavaşlık beklenir. `SectionList` önerilir.
- [Metin] Hero'da limit satırı da 3 boşlukla birleştiriliyor (`account-detail.tsx:256`).
- Ölü stiller: `empty` ve `centered` kullanılmıyor (`account-detail.tsx:399-400`).

## 3. Hesap ekle / düzenle: `src/app/account-edit.tsx` (bildirilen sorun: "tüm ikonlar lime/seçili")

- **[Bug][Görsel] Kök neden doğrulandı.** İkon ızgarasındaki her karo `tone={ACCOUNT_TYPE_META[type].tone}` ile çiziliyor (`account-edit.tsx:354-358`):
  - Tür "Nakit" ise ton `lime`, yani 12 ikonun 12'si de dolu lime. Seçili ikon ayırt edilemiyor (ekranlar-11, "Hesabı düzenle").
  - Tür "Banka" ise ton `sky`, yani hepsi yumuşak lime (ekranlar-11, "Hesap ekle").
  - **Öneri:** Seçili olmayan karolar `tone="neutral"`, seçili karo `selected`. `CategoryEditModal` bu kalıbı zaten uyguluyor (`src/components/quick-add/CategoryEditModal.tsx:283`).
- **[Metin][UX] Para birimi çipindeki "Tümü" aslında "Diğer…" seçicisini açıyor.** `currencies.other` = "Tümü" / "All" (`account-edit.tsx:273`). Kullanıcı bunu "tüm para birimleri" diye okuyor. Aynı anahtar goal, budget, debt, subscription ve recurring formlarında da kullanılıyor. Değer "Diğer…" / "Other…" olmalı.
- [Erişilebilirlik] İkonların `accessibilityLabel` değeri ham Lucide adı (`account-edit.tsx:349`, ör. "piggy-bank"). Türkçe ekran okuyucu İngilizce kod adını okuyor.
- [UX] Varsayılan hesapta isim alanı yerine 3 satırlık uzun bir açıklama var (`accounts.edit.defaultHint`, `account-edit.tsx:230-233`). Başlık "Hesabı düzenle" olduğu hâlde hangi hesabın düzenlendiği yazmıyor (ekranlar-11).
- [UX][Finans] "Başlangıç bakiyesi €0,00" alanı, bakiyesi €18.425 olan hesapta "bakiye sıfırlandı" izlenimi veriyor (ekranlar-11). Kısa bir yardım metni gerekli, ör. "Kayıtlardan önceki bakiye".
- [Görsel] Kart limiti ve mevcut borç için iki ayrı büyük gri kart üst üste duruyor (`account-edit.tsx:292-318`). Gün alanlarıyla birlikte form uzuyor ve ekranlar-12'de Kaydet butonu gün alanlarının üzerine biniyor.
- Bileşen: yerel `Pill` (`account-edit.tsx:369-405`) yerine `Chip tone="filled"` kullanılmalı. Rol farkı da var: `Pill` role=radio, `Chip` role=button+selected. Tek bir yerde çözülmeli.

## 4. Taksit detayı: `src/app/installment.tsx`

- [UX] Bilgi tekrarı:
  - Hero "Kalan borç €200", altında "€300,00, 3 taksit" (`installment.tsx:148`).
  - "Özet" grubu yeniden "Toplam tutar €300" ve "Kalan borç €200" gösteriyor (`installment.tsx:155-169`; ekranlar-12/13).
  - Özet grubundan "Kalan" satırı kaldırılabilir.
- [Finans] Taksit tarihlerinde yıl yok: "9 Oca", "9 Şub" (`installment.tsx:179,187`). Yıl sınırını aşan planlarda belirsizlik yaratıyor.
- [UX] Hata uyarısı yalnızca başlık gösteriyor, iade aşımı dışındaki hatalarda açıklama boş (`installment.tsx:84-88`).
- [UX] İşlenmiş taksit satırları ilgili işleme gitmiyor, `ValueRow` dokunulamaz.
- Yükleniyor ve bulunamadı durumu: plan yoksa spinner gösterip geri dönüyor (`installment.tsx:50-52,62-68`). Uygun.

## 5. Net varlık: `src/app/net-worth.tsx`

- [UX][Erişilebilirlik] Dipnotun tamamı dokunulabilir ve `/debts` ekranına gidiyor (`net-worth.tsx:~214-221`). "Borçları ve alacakları yönet." cümlesi bağlantı gibi görünmüyor ve `accessibilityRole="link"` yok. Uzun bir bilgi metnine dokunmak beklenmedik bir gezinmeye yol açıyor. Ayrı bir `NavRow` olmalı.
- [Görsel] "Tümü (EUR)" çipi başta. Diğer ekranlarda "Tümü" sonda (`net-worth.tsx:~106-113`; ekranlar-13). Bkz. §0.3.
- [Görsel] Grafikte eksen ya da değer yok. Geçmiş aylar açık gri, yalnızca son çubuk siyah (`net-worth.tsx:~272-283`). Görsel amacı tartışmalı.
- [Finans] "Tümü" görünümünde geçmiş bugünkü kurla çevriliyor. Bu belirtiliyor (`netWorth.fxHistoryNote`). Ancak "Geçen ay sonuna göre −€456,87" değişimi de bu yaklaşımdan türüyor (`net-worth.tsx:~95-97`). Kur farkı değişime karışıyor ve bu metinde yazmıyor.
- [Erişilebilirlik] Grafiğin özet etiketi var (`accessibilityLabel`). Olumlu.

## 6. Planlama: `src/app/planning.tsx`

- **[Finans][Bug] "Yaklaşan ödemeler €0" görünürken liste €250 + €15 gösteriyor (ekranlar-14). Kök neden:**
  - `computeSafeToSpend`, bütçe tabanlı modda yalnızca bütçeli kategorilerdeki kuralları sayıyor (`src/lib/planning.ts:246,274-276`). Medicine ve Abonelikler kategorilerinin EUR bütçesi yok, bu yüzden toplam €0.
  - Aynı sebeple "Harcanan €0", oysa bu ay Medicine için −€250 var.
  - Pencereler de farklı: değer satırı ay sonuna kadar (`planning.ts:239,272`), liste 14 gün (`planning.tsx:28,42`).
  - Etiket ("Yaklaşan ödemeler") ve kapsam uyuşmuyor. Dipnot (`planning.basisBudget`) bunu tam açıklamıyor.
  - **Öneri:** Etiket "Bütçeli kategorilerde yaklaşan" olsun ya da tüm giderler sayılsın.
- [Finans] Seçili para birimi dışındaki planlı kalemler sessizce gizleniyor (`planning.tsx:64`). "₺ cinsinden 3 ödeme daha var" gibi bir not yok.
- [Finans] Para birimi listesine yalnızca bütçe, aktif kural ve bu ayki işlemler giriyor (`planning.tsx:45-52`). Yalnızca kart son ödemesi ya da borç vadesi olan para birimi seçilemiyor. Bu durum kodda görülüyor; gerçek veriyle doğrulanmalı.
- [Görsel] **Gelir rengi tutarsız.** Bu listedeki gelir satırında tutar yeşil (`PlannedItemRow.tsx:336`) ama karo gri (`PlannedItemRow.tsx:99`). İşlem listelerinde gelir karosu mint (`TransactionItem.tsx:81`). Tekrarlayan ekranında ise ilk karttaki gelir lime (§10). Gelir tek bir renk sistemiyle gösterilmeli.
- [Görsel] "Daha fazla" grubunda iki satırın karosu farklı: takvim `amber` (gri), özet `sky` (lime) (`planning.tsx:182,188`; ekranlar-14).
- [UX] Hero'da aynı değer iki kez görünüyor: "Bugün harcanabilir €28,26" ve hemen altında "Günlük pay €28,26" (`planning.tsx:97-113`). Bugün harcama yokken ikinci satır yeni bilgi vermiyor.
- [Görsel] Boş durum `EmptyState` yerine elle yazılmış bir kart (`planning.tsx:141-151`) ve dolu lime karo. Bileşen olarak `EmptyState` kullanılmalı.
- [Erişilebilirlik] Çipler `radiogroup` içinde ama `Chip` rolü `button` (`planning.tsx:74`; `Chip.tsx`). Rol uyuşmazlığı var.
- Yükleniyor: `isLoading && transactions.length === 0` koşulunda spinner (`planning.tsx:87`). Uygun.

## 7. Finansal takvim: `src/app/calendar.tsx`

- [Görsel] Aynı gün kartında gerçekleşen işlemler `TransactionItem` (lime/mint karo), planlı satırlar `PlannedItemRow` (gri karo) ile çiziliyor (`calendar.tsx:227-250`). Bkz. §0.1.
- [Görsel] "İşlem" noktası `colors.outline` (açık gri, 5px) ve zor seçiliyor (`calendar.tsx:197,212`). Noktaların anlamı yalnızca renkle veriliyor.
- [Erişilebilirlik] Gün hücresinin `accessibilityLabel` değeri yalnızca tarih (`calendar.tsx:174`). O günde planlı ödeme ya da gelir olup olmadığı ekran okuyucuya söylenmiyor.
- [Finans] Takvimde para birimi filtresi yok. Gün listesinde ₺ ve € karışık duruyor. Planlama ekranı ise filtreliyor (§6). Tutarlılık için en azından gün başlığında para birimi başına toplam ya da bir not gösterilebilir.
- [UX] Haftanın ilk günü cihaz bölgesine göre değil, uygulama diline göre seçiliyor (`calendar.tsx:32-37,108`).
- Premium kapısı: `PremiumGate` (`calendar.tsx:48`). Uygun.

## 8. Özet (haftalık/aylık): `src/app/summary.tsx`

- [Metin][Finans] Değişim metni "Önceki döneme göre %-100" gibi görünüyor (ekranlar-15). Şablon `%{{percent}}` ve değer "-100" olduğu için işaret yüzde işaretinden sonra geliyor (`summary.tsx:287`, `summary.change`). Türkçede doğrusu "−%100". Gelir 0'a düştüğünde "%-100" anlamlı bir karşılaştırma da değil.
- [Metin] Hafta aralığında ay ve yıl tekrar ediyor: "7 Aralık 2026 – 13 Aralık 2026" (`summary.tsx:92`). "7–13 Aralık 2026" yeterli.
- [Metin] **Türkçe ek hatası:** `summary.share` = "Giderlerin %{{percent}}'i". Sabit "'i" eki %100'ü, %50'si, %40'ı, %6'sı gibi değerlerde yanlış oluyor. Ekranda "%100'i" görünüyor (ekranlar-15).
- [Finans] "Hesaplara göre" satırlarında gider her zaman "−" önekiyle yazılıyor, 0 olsa bile "−€0,00" çıkıyor (`summary.tsx:254`). Gelir alt satırda, gider sağda; hiyerarşi ters.
- [Görsel] En çok harcanan kategorilerde karo gri (`summary.tsx:192`). Bkz. §0.1.
- [UX] Seçilebilir para birimleri yalnızca mevcut dönemde hareketi olanlar (`summary.tsx:79-85`). Dönem değişince seçim kendiliğinden başka para birimine kayıyor ve bu global `viewCurrency`'yi de etkiliyor (§0.4).
- [Metin] EN tarafında `summary.expense` "Expenses", diğer yerlerde "Expense". Küçük tutarsızlık.

## 9. Abonelikler: `src/app/subscriptions.tsx`

- **[Finans][Bug] EUR seçiliyken TRY abonelikler listeleniyor. Doğrulandı.**
  - Liste filtrelenmemiş diziyi alıyor: `<SubscriptionList items={subscriptions} …>` (`subscriptions.tsx:123`).
  - Özet kart ise `currency` ile filtreli: `totalMonthlySpend`, `count` (`src/hooks/useSubscriptions.ts:108,112`).
  - Sonuç: hero'da "Aktif abonelik 1", altında 6 satır (ekranlar-15/16).
- **[Finans][Bug] "Sıradaki" yenileme para biriminden bağımsız.** `nextDue: nextDueAcrossAll(subs)` filtresiz (`useSubscriptions.ts:111`; `src/lib/subscriptions.ts:319-330`). EUR hero'sunda Apple (₺65) logosu ve "6 gün sonra" yazıyor (ekranlar-15).
- [Finans] Yıllık abonelik satırda `amount/12` ile "/ay" gösteriliyor ve yıllık olduğu belirtilmiyor (`src/components/subscriptions/SubscriptionItem.tsx:27-28,51-54`). Kullanıcının gerçekte ödeyeceği yıllık tutar hiçbir yerde görünmüyor.
- [Metin] `subscriptions.subtitle` "Aylık tekrarlanan ödemeler" yanlış, çünkü yıllık abonelik de mümkün.
- [UX] Linkedin satırında "Sonraki" yok (ekranlar-15). `nextRenewalDate` null döndüğünde (ör. bitiş tarihi geçmiş ama `active=true`) satır "Aktif abonelikler" altında kalıyor. Kod yolu `SubscriptionItem.tsx:56`; veri tarafı doğrulanmalı.
- [Erişilebilirlik] `SubscriptionItem` içinde `accessibilityLabel` yok (`SubscriptionItem.tsx:32-36`). Tutar ve "/ay" ayrı parçalar halinde okunuyor.
- [Görsel] Reklam `ScrollView` dışında (`subscriptions.tsx:146`), içerikle çakışma yok. `bottomInset` ile alt boşluk veriliyor. Uygun.
- Ölü kod: `subscriptions.tsx:167-185` arasındaki `empty`, `emptyTitle`, `emptyHint`, `emptyText` stilleri kullanılmıyor. `subscriptions.emptyHint` anahtarı da kullanılmıyor ve "alttaki + butonunu" diyor, oysa buton sağ üstte.
- Bileşen: `CurrencyScopeSelector` doğru kullanılmış. Bu ekran diğerleri için referans olabilir (§0.3).

## 10. Abonelik ekle / düzenle: `src/app/subscription-edit.tsx`

- [UX] Önizleme kartında servis adı yokken başlık olarak yer tutucu ("örn. Netflix") gösteriliyor (`subscription-edit.tsx:325`). Aynı metin hemen alttaki alanda da yer tutucu olarak var (`:350`). Ekranda iki kez "örn. Netflix" görünüyor (ekranlar-16).
- [Metin] Bildirim izni reddedildiğinde uyarının iptal butonu `settings.signOutCancel` anahtarını kullanıyor (`subscription-edit.tsx:176`). Metin aynı ("Vazgeç") ama anahtar yanlış semantikte. `common.cancel` olmalı.
- [Metin] Önizleme alt satırı "aylık €0,00" küçük harfle başlıyor (`subscription-edit.tsx:289-294`).
- [Görsel] İkon seçicide marka ikonları renkli logo, genel ikonlar gri. 4. satırdaki ikonlar ekranlar-16'da yapışkan buton yüzünden kesik. Etiketler kodda mevcut (`ServiceIconPicker.tsx:27-34`).
- [UX] Form uzun: önizleme, ad, plan, ikon, ücret, para birimi, hesap, sıklık, gün şeridi (32 buton), tarihler. Gün şeridi yatay kaydırmalı ve seçili gün görünür alana kaydırılıyor (`:503`). Uygun.

## 11. Tekrarlayan işlemler: `src/app/recurring-rules.tsx` + `src/components/recurring/*`

- **[Finans] "Her ay otomatik" özeti tek para biriminde ve bunu söylemiyor.** Ana para biriminde kural varsa o birim, yoksa ilk kuralın birimi kullanılıyor (`recurring-rules.tsx:71-85`).
  - Diğer para birimlerindeki kurallar (ör. Freelance +₺100.000, Market, Yeme-İçme) toplamdan sessizce çıkarılıyor.
  - "Sabit ödemelerden sonra ayda €3.916,67 kalıyor" cümlesi bu yüzden yanıltıcı (ekranlar-16).
  - Hero'da para birimi etiketi ya da seçici yok.
- [Finans] Tutarlar haftalık ×52/12, günlük ×365/12 ile ondalık olarak hesaplanıyor, kuruş yuvarlaması yok (`recurring-rules.tsx:28-33,80`). Gösterim sırasında yuvarlanıyor. Toplamlar kuruşla tutulmalı.
- [Finans][Görsel] "Yaklaşan" şeridinde ₺ ve € karışık. İlk kartın tutarı gider olsa bile lime (`colors.accent`) (`recurring-rules.tsx:233-237`). Sırada ilk gelen bir gider olursa "olumlu" renkle görünür.
- [Görsel] Gelir rengi aynı ekranda iki farklı: hero ok ikonu yeşil (`ON_INK_INCOME`, `:159`), oran çubuğunda gelir lime (`:196`). Ayrıca renkler tema token'ı yerine sabit hex (`:36-37`).
- [Metin] **Türkçe ek hatası:** `recurring.summaryMonthly` = "Her ayın {{day}}'ı". Ekranda "Her ayın 12'ı" ve "Her ayın 1'ı" görünüyor (ekranlar-16). Doğrusu 12'si, 1'i, 3'ü, 6'sı. `RecurringRuleItem` aynı satırda ayrıca "Aylık" hapı da gösteriyor (`RecurringRuleItem.tsx:76-81`), yani bilgi iki kez veriliyor.
- [Metin] `recurring.listEmpty` "Quick Add'de Tekrarla'yı açıp oluştur": Türkçe metinde İngilizce ekran adı geçiyor. `recurring.listHint` ise "hızlı eklemede" diyor, iki metin tutarsız.
- [Erişilebilirlik] "Yaklaşan" kartlarında `accessibilityLabel` yok (`:239-250`). Gün numarası `allowFontScaling={false}` (`:252`), büyük yazı tipi ayarı bu sayıya uygulanmıyor.
- [Görsel] Kural satırında karo gri (`RecurringRuleItem.tsx:60`). Bkz. §0.1.
- [UX] Düzenleme modalında tutar ondalıksız ve ayraçsız görünüyor: "€5000" (ekranlar-17). Bütçe ve hedef düzenlemede de aynı: "₺7000", "₺25000" (ekranlar-06/07). Boş hâldeki "€0,00" biçimiyle tutarsız. Bu yalnızca ekran görüntüsünden doğrulandı; `AmountInput` kaynağı incelenmedi.
- [Metin] Ekranda Türkçe `defaultValue` kalıntıları var (`recurring-rules.tsx:107,111,138,153,218,287,306,323-326`; `RecurringRuleItem.tsx:70`). Anahtarlar mevcut olduğu için bugün görünmüyor, ama anahtar silinirse EN'de Türkçe metin çıkar. Kaldırılmalı.

## 12. Kategoriler: `src/app/categories.tsx` + `CategoryEditModal`

- **[UX] "Varsayılan" rozeti her varsayılan satırda tekrar ediyor** (`categories.tsx:187-192`; ekranlar-17). Özel kategoriler zaten ayrı grupta, ama varsayılan grubun başlığı yok. **Öneri:** Gruplar "Varsayılan" ve "Özel (4)" başlıklarıyla ayrılsın, rozetler kaldırılsın.
- [Bug] Varsayılan satırlar `disabled={!onPress}` olduğu için `onLongPress` hiç tetiklenmiyor (`categories.tsx:157-168`). "Varsayılan kategoriler silinemez" uyarısı ölü kod. Kullanıcı varsayılan satıra dokunduğunda hiçbir geri bildirim almıyor.
- [Erişilebilirlik] Dokunulamayan satırlar `accessibilityRole="button"` taşıyor (`:165`). Satırlarda etiket ya da rozet anlamı da yok.
- [Metin] `categoriesScreen.customCount` için çoğul formu yok. EN'de 1 kategori olduğunda "1 custom categories" çıkıyor (`en.json:880`).
- [Metin] Boş durum kartının tamamı dokunulabilir ama metin "Sağ üstteki + ile…" diyor (`categories.tsx:144-146`). Karta dokunmak da çalıştığı için talimat gereksiz. `defaultValue` da Türkçe.
- [Görsel] Boş durumdaki 56px dolu lime "+" karosu (`:139`), `EmptyState` yerine elle yazılmış kart.
- Kategori sheet'i (`CategoryEditModal.tsx`):
  - [Bug][Metin] Güncelleme hatasında da "Kategori oluşturulamadı" gösteriliyor (`CategoryEditModal.tsx:162`, `errors.category.createFailed`).
  - [Erişilebilirlik] 44 ikonun her birinin etiketi ham ad (`:280`, ör. "shopping-basket").
  - [Görsel] 44 ikon 6 sütunda dizildiği için son satırda 2 ikon kalıyor (ekranlar-18). Klavye açıkken ızgara yarıya kadar görünmüyor (ekranlar-17).
  - Renk seçici kaldırılmış ama `categoryEdit.colorLabel` anahtarı duruyor (kullanılmıyor).

## 13. Borçlar ve alacaklar: `src/app/debts.tsx`

- [Görsel] Hero arka planı mint ya da pembe (`dirTone.bg`, `debts.tsx:40,94`). Diğer tüm ekranlarda hero mürekkep renginde. "Borçlarım" sekmesinin boş durum ikonu pembe (coral) olduğu için hata gibi algılanıyor (`debts.tsx:83`; ekranlar-18).
- [Görsel] Satır karosu: verilen borçta mint, alınan borçta gri (`debts.tsx:211`). Asimetrik.
- [Erişilebilirlik] `DebtRow` etiketinde tutar yok (`debts.tsx:207`). Kapananlar aç/kapa satırında `expanded` durumu yok (`:133`).
- [UX] `debts.notCounted` dipnotu hem bu listede (`debts.tsx:166`) hem düzenleme formunda (`debt-edit.tsx:324`) tekrar ediyor.
- [Metin] Alt başlık "Kime borç verdin, kimden aldın" gereksiz (§0.6).

## 14. Borç/alacak düzenle: `src/app/debt-edit.tsx`

- [Erişilebilirlik][UX] Ödemeyi silmenin tek yolu uzun basmak (`debt-edit.tsx:452`). Satır `accessibilityRole="button"` taşıyor ama `onPress` yok. Ekran okuyucu kullanıcısı çift dokunduğunda hiçbir şey olmuyor ve `accessibilityActions` tanımlı değil. Görünür bir silme eylemi ya da swipe eklenmeli.
- [UX] Ödeme satırının alt başlığı "Hesaptan" diyor, hangi hesap olduğunu söylemiyor (`debt-edit.tsx:457`).
- [Görsel] Para birimi çipleri tutar kartının dışında ve altında (ekranlar-18). Hedef ve bütçe formlarında çipler kartın içinde.
- [Metin] `debts.flow.lent` "{{name}} kişisine borç verildi" ve `debts.flow.borrowed` "{{name}} kişisinden…" doğal değil (§18).

## 15. İçe aktar: `src/app/import.tsx` (tüm adımlar)

- **Dosya seç adımı** (`:603-681`):
  - [Görsel] Üç adım karosu üç farklı tonda: `green`, `sky` ve dolu `lime` (`:620-625`). Üçüncü adım "tamamlandı/seçili" gibi görünüyor (ekranlar-19). Adımlar numaralı değil.
  - [UX] `import.intro` ile `import.steps.*` aynı içeriği tekrar ediyor. `import.subtitle` başlığı açıklıyor.
  - [UX] "Son içe aktarmalar" listesinde "Geri al" ghost butonla gösteriliyor ve onay `Alert` ile alınıyor (`:668-673`). Yıkıcı bir eylem için görsel ağırlığı düşük. 7 günlük süre satır başına yazmıyor.
- **Sütun eşleme adımı** (`:467-600`): `PickerRow` ve `SegmentedControl` kullanılıyor, örnek satırlar ve "okunabilen satır yok" durumu var. Uygun.
- **Önizleme / yinelenenler adımı** (`:311-433`):
  - [Erişilebilirlik] Satır `Pressable` (role=checkbox) içine bir de `Checkbox` konmuş (`:389-402`). İki odak noktası ve iki ayrı toggle var. Satırın etiketinde tutar yok.
  - [UX] Kategori önizlemede değiştirilemiyor. Kategorisi önerilemeyen satırlar sessizce devre dışı kalıyor (`:381`). "Tümünü seç / kaldır" kontrolü yok.
  - [Metin] Kesinlik derecesi çelişkili: özet "muhtemelen zaten kayıtlı" derken satır etiketi kesin konuşuyor, "Aynısı zaten kayıtlı" (`import.summary` ve `import.status.likely`, `:373`).
  - [Görsel] "Daha önce aktarıldı", "aynısı var" ve "benzeri var" bayraklarının üçü de aynı kırmızı tonda (`:417-418`).
  - [Finans] Tüm satırlar seçilen hesabın para birimine yazılıyor. Bu, `import.intoAccount` ile açıkça belirtiliyor. Uygun.
  - [Bug] Öneri listesi kategori adını sabit anahtarla dışlıyor (`:230`, `c.name !== 'dashboard.categories.subscriptions'`). Ayrıca `suggestCategory(..., (c) => t(c.name))` kullanıcı adlarını da `t()` üzerinden geçiriyor (§18).
- **Sonuç adımı** (`:437-463`): başlık, eklenen ve atlanan sayıları, geri al butonu var. Uygun. Hata `Alert.alert(t('import.failed'))` ile yalnızca başlık alanında uzun bir cümle olarak gösteriliyor (`:286`).
- Premium kapısı: `PremiumGate … sheet` (`:80`). Uygun.

## 16. Dışa aktar: `src/app/export.tsx` (aralık, format, ödüllü reklam, paylaşım)

- **[Finans] Önizlemede sayı ve toplamlar farklı kapsamda.** "186 işlem" tüm para birimlerini sayıyor (`export.tsx:120`), ama Gelir €25.000 / Gider €6.575 yalnızca `summaryCurrency` için (`:124-131,309-323`). Önizlemede "yalnızca EUR" notu ya da diğer para birimi satırları yok. PDF'te ise `export.report.otherCurrencyLine` var (`src/lib/export.ts:118-131`).
- [Finans] Önizleme, ana para biriminde kayıt yoksa en yoğun para birimine düşüyor (`export.tsx:124-127`). Rapor üretimine ise `currency: mainCurrency` gönderiliyor (`:217`). Çakışma şu anda `lib/export.ts:118-121` içindeki aynı geri düşüş mantığıyla örtüşüyor. Bu mantık iki yerde kopyalanmış; tek yerden gelmeli.
- [Metin] Paylaşılan dosyanın adı her dilde İngilizce: `moneypad-transactions-…-to-….csv` (`src/lib/export.ts:293`; ekranlar-19).
- [Görsel] Format kartında seçili hâl siyah kart üzerinde lime tik. Uygulamanın geri kalanındaki "seçili = lime dolgu" diliyle uyuşmuyor (ekranlar-19).
- [UX] Ödüllü reklam akışı:
  - Reklam hazır değilse dışa aktarma engellenmiyor (`:188`). Uygun.
  - Reklam kapatılınca hata metni gösteriliyor (`:166-170`). Uygun.
  - İpucu "Aktarmadan önce kısa bir video izlenir" yalnızca reklam hazırsa görünüyor. Uygun.
  - `export.rewardedBody` pazarlama tonunda (§18).
- [Metin] `export.subtitle` "…CSV veya PDF olarak indir" diyor, ama akış indirme değil paylaşım sayfası açıyor.

## 17. Listede olmayan route: `src/app/auth/callback.tsx`

- **[Metin][Bug] Sabit Türkçe metin:** "Google oturumu tamamlanıyor..." (`auth/callback.tsx:99`). i18n'den geçmiyor, EN kullanıcı Türkçe görüyor.
- [Erişilebilirlik] Spinner ve metin canlı bölge olarak duyurulmuyor. Küçük bir eksik.

---

## 18. Metin denetimi: `src/locales/tr.json` / `en.json`

### 18.1 Anahtar kümeleri
- İki dosyada da 1294 anahtar var. **Yalnız TR'de ya da yalnız EN'de olan anahtar yok.** Yer tutucu (`{{…}}`) uyuşmazlığı yok. Ünlem işareti hiçbir metinde yok.
- **[Bug] Kodda kullanılan ama iki dilde de bulunmayan anahtar:** `common.clear` (`src/components/forms/CurrencyPicker.tsx:146`, `defaultValue: 'Temizle'`). EN ekran okuyucu Türkçe "Temizle" okuyor.
- **Ölü anahtarlar:** `placeholder.*` (7 anahtar, ör. "Dashboard (part 4)"), `goals.addGoal`, `goals.subtitle`, `subscriptions.emptyHint`, `subscriptions.activeCount`, `subscriptions.addSubscription`, `categoryEdit.colorLabel`, `dashboard.currencyChangeHint`, `analytics.subtitle`, `insights.subtitle`, `period.goToCurrent.*`. Bunlar kodda literal olarak hiç geçmiyor (dinamik kullanımlar ayrıca kontrol edildi). Temizlenebilir.

### 18.2 TR içinde İngilizce, EN içinde Türkçe
- `recurring.listEmpty`: "…**Quick Add**'de Tekrarla'yı…". TR metinde İngilizce ekran adı.
- `common.offlineSavedSyncLater`: "kayıt **online** olunca". "Bağlantı gelince" olmalı.
- `dashboard.categories.freelance`: "Freelance". Varsayılan kategori adı TR'de İngilizce. "Serbest iş" önerilir (karar ürüne ait).
- `errors.auth.redirectNotAllowed`: "**Supabase** konfigürasyonunu kontrol et". Geliştirici metni son kullanıcıya gösteriliyor, iki dilde de.
- `insights.subtitle` "paternlerinden": anglisizm.
- EN'de Türkçe: `common.clear` defaultValue "Temizle" (yukarıda), `auth/callback.tsx:99`.
- EN `pinSetup.featureBiometric` "Quick unlock with **Face ID**". Android'de Apple marka adı geçiyor.

### 18.3 Dil bilgisi ve doğallık
- **Ek hataları (sabit kesme ekleri):**
  - `recurring.summaryMonthly` "Her ayın {{day}}'ı" → 1'i, 2'si, 3'ü… ("12'ı" ekranda görünüyor).
  - `summary.share` "Giderlerin %{{percent}}'i" → %100'ü, %50'si…
  - `signUp.consentSuffix` "'nı kabul ediyorum" iki ayrı bağlantı metnine ekleniyor.
  - **Öneri:** Eki ayrı bir yardımcı üretsin ya da cümle eksiz kurulsun: "Her ay, {{day}}. gün", "Giderlerin %{{percent}} kadarı".
- `summary.change` "%{{percent}}" negatif değerle "%-100" oluyor (§8).
- `debts.flow.lent` "{{name}} kişisine borç verildi", `debts.flow.borrowed` "{{name}} kişisinden borç alındı": doğal değil. Öneri: "Borç verildi · {{name}}" ve "Borç alındı · {{name}}".
- `reminders.intro` "uygulamana dönüp": "uygulamaya" olmalı. Cümle uzun ve "biz" diliyle kurulmuş.
- `errors.transaction.createFailed` "İşlem kaydedilemedi. **t**ekrar dene.": noktadan sonra küçük harf.
- EN `signUp.consentPrefix` "By signing up, **i** agree to the ": küçük "i".
- **Hitap tutarsız ("siz" ile "sen" karışık).** Uygulama "sen" diliyle yazılmış, şu metinler "siz" kullanıyor:
  - `dashboard.currencyChangeHint` "değiştirebilirsiniz"
  - `deleteAccount.confirmPrompt` "yazın"
  - `deleteAccount.errorAuth` "giriş yapın"
  - `signUp.consentRequired` "kabul edin"
- Üç nokta işareti karışık: `common.loading` "Yükleniyor...", `common.syncing` "...", `export.exporting` "...", `auth.resetPasswordOtp.resending` "..." üç ayrı nokta kullanıyor. `auth.verifyEmailOtp.resending` ve `currencies.fxLoading` "…" karakterini kullanıyor.
- `errors.auth.invalidCredentials` "'Google ile Giriş Yap' seçeneği" diyor, gerçek buton metni `auth.continueWithGoogle` "Google ile devam et".
- `auth.verifyEmailOtp.subtitle` "**8 haneli** kodu gir". Doğrulama 6–10 haneyi kabul ediyor (`src/lib/validation.ts:136-138`). Proje notlarında kayıt OTP'si 6 hane olarak geçiyor. Supabase ayarıyla karşılaştırılmalı (doğrulanmalı).
- `lock.subtitleBiometric` "Yüzünü tara…": parmak izli cihazlarda yanlış.
- `subscriptions.renewalNotificationTitle` "2 gün sonra" sabit yazılmış. Zamanlama değişirse metin yanlış kalır.

### 18.4 Gereksiz, tekrar eden ya da pazarlama tonundaki metinler
- Başlığı tekrar eden alt başlıklar: §0.6'daki liste. Ayrıca `accounts.link` = `accounts.title`, `planning.openCalendar` = `calendar.title`.
- Pazarlama tonu:
  - `goals.hero.emptyTitle` "Hayallerin için biriktir"
  - `auth.register.subtitle` "Finansını kontrol altına al"
  - `analytics.subtitle` "Finansal akışına dair içgörüler"
  - `export.rewardedBody` "MoneyPad reklamlar sayesinde ücretsiz…"
  - `premium.headline` (premium ekranında kabul edilebilir)
- Aynı kavram için farklı adlar:
  - `widget.safeTitle` "Bugün harcayabileceğin" ile `planning.todayLeft` "Bugün harcanabilir".
  - EN `premium.items.calendar.title` "Money calendar" ile `calendar.title` "Financial calendar".
  - `insights.strategicInsights` TR "Akıllı uyarılar", EN "Strategic insights": anlam farklı.
- `subscriptions.subtitle` "Aylık…" yanlış (yıllık abonelik de var). `subscriptions.activeSubs` EN "Active subs" kısaltması.
- `import.intro` ile `import.steps.*` aynı içerik.
- `recurringEdit.isSubscriptionBanner` "Abonelik Düzenleyici'yi kullan": ekran bu adla anılmıyor.

### 18.5 EN çoğul formları eksik (`_one`/`_other` yok, 1 için hatalı metin)
- Listeleme ekranlarında:
  - `categoriesScreen.customCount` "{{count}} custom categories"
  - `transactions.count`, `export.transactionCount`, `import.rowsCount`
  - `import.importN`, `import.doneInserted`, `import.undoMessage`, `import.unreadable`
  - `subscriptions.activeCount`
- Diğer:
  - `goals.daysLeft`, `goals.daysOverdue`
  - `installments.countOption`, `installments.summaryLine`, `installments.quickSummary`
  - `recurring.pastStartSummary`
  - `premium.disclosureTrial`
- `{{days}}` ya da `{{months}}` ile kurulan `insights.*` anahtarları.
- `common.syncing` ve `common.queuedOffline` "change(s)" biçimini kullanıyor.

### 18.6 Gelir ve gider için ayrışması gereken yer tutucular
- `quickAdd.smartPlaceholder` "Yaz: dün 250 TL market" Gelir sekmesinde de aynen görünüyor (ekranlar-04). Tek bir sabit kullanılıyor (`src/components/quick-add/SmartEntryRow.tsx:56`) ve bileşene işlem türü geçirilmiyor. Gelir için ör. "Yaz: 15.000 TL maaş" gerekli.
- Aynı durum `quickAdd.smartNothing` ve `quickAdd.voiceListening` örneklerinde de var (ikisi de market harcaması örneği veriyor).
- `categoryEdit.namePlaceholder` "Kategori adı" iki tür için aynı. Türe göre örnek verilebilir ("Ör. Kira geliri" / "Ör. Spor salonu").
- `quickAdd.notePlaceholder` "Bir not ekle..." nötr ama tutarlı. Değişiklik gerekmiyor.

### 18.7 Kullanıcı adları (kategori/hedef/abonelik) asla çevrilmemeli: risk doğrulandı
- **Mekanizma:** Varsayılan kategoriler DB'de i18n anahtarı olarak saklanıyor (`'dashboard.categories.other'` vb., `supabase/migrations/0002_categories_transactions.sql:119`). Ekranda `t(category.name)` ile gösteriliyor.
- **Sorun:** Bu çağrı `isDefault` kontrolü yapılmadan **tüm** kategorilere uygulanıyor:
  - `categories.tsx:183`, `PlannedItemRow.tsx:29,39`, `RecurringRuleItem.tsx:37`, `summary.tsx:193`, `installment.tsx:73`
  - `import.tsx:237,406,413`, `transactions.tsx:155`, `budget-edit.tsx:203,277`, `quick-add.tsx:342,373,620`
  - `TransactionItem.tsx:57`, `CategoryBreakdown.tsx:78,120,126`, `TopCategoriesList.tsx:48`, `BudgetTile.tsx:65`
  - `CategoryPicker.tsx:55,114`, `CategoryEditModal.tsx:190`, `CreditCardPanel.tsx:126`, `lib/export.ts:45`, `_layout.tsx:153`
- Yalnızca `src/lib/insights.ts:54` doğru kalıbı kullanıyor: `cat.isDefault ? i18n.t(cat.name) : cat.name`.
- **i18next ile test edildi (aynı yapılandırma, node):** Kullanıcı bir kategoriye kaynak dosyalardaki üst düzey anahtarlardan birinin adını verirse ekranda kategori adı yerine şu çıkıyor:
  - Örnek adlar: `transfer`, `import`, `export`, `summary`, `calendar`, `planning`, `premium`, `goals`, `settings`, `recurring`, `subscriptions`, `debts`, `insights` (küçük harfle).
  - Çıktı: **"key 'transfer (tr)' returned an object instead of string."**
  - "premium.title" gibi noktalı bir ad ise "MoneyPad Premium" olarak çevriliyor.
  - "Ev: kira", "Dr. Ahmet", "12:30 kahve" gibi adlar sorunsuz geçti.
  - Özetle: olasılık düşük ama gerçek bir hata, ve CSV/PDF dışa aktarmaya da yansıyor (`lib/export.ts:45`).
- **Öneri:** Tek bir yardımcı yazılsın, ör. `categoryLabel(cat, t) = cat.isDefault ? t(cat.name) : cat.name`. Tüm çağrılar buna geçsin (`accountName` bu kalıbı zaten uyguluyor, `accountMeta.ts:149`).
- Hedef ve abonelik adları (`goal.name`, `serviceName`, `planName`, `personName`, `rule.note`) `t()` üzerinden geçmiyor. Doğrulandı, uygun.

---

## 19. Ekran–bileşen eşlemesi (öneri)

| Parça | Kullanılması gereken bileşen |
|---|---|
| Ekran başlığı | `ScreenHeader` (alt başlık opsiyonel ve dinamik) |
| Para birimi görünüm kapsamı | `CurrencyScopeSelector` ("Tümü" sonda) |
| Form içi para birimi | `Chip tone="filled"` + "Diğer…" (yerel `Pill` kaldırılır) |
| Boş durum | `EmptyState` (planning:141, categories:125, summary zaten kullanıyor) |
| Etiket/tutar satırı | `ValueRow` (accounts/account-detail'deki 3 boşluk birleştirmeleri yerine) |
| Gezinme satırı | `NavRow` + tek nötr ton |
| Kategori karosu | `CategoryIcon` + tek `categoryTone(kind)` yardımcısı |
| Planlı ve gerçekleşen satır | `PlannedItemRow` / `TransactionItem`, aynı karo tonlarıyla |
| Aç/kapa listesi | ortak `DisclosureRow` (accounts arşiv, debts kapananlar) |
| Hero kartı | ortak mürekkep hero (debts'teki pastel hero kaldırılır) |
