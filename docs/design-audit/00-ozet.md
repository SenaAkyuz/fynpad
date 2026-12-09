# MoneyPad UI/UX denetimi — özet (Aşama 1)

Tarih: 9 Aralık 2026. Ayrıntılar ve `dosya:satır` kanıtları:
[01-tasarim-sistemi.md](01-tasarim-sistemi.md), [02-temel-ekranlar.md](02-temel-ekranlar.md), [03-diger-ekranlar-ve-metinler.md](03-diger-ekranlar-ve-metinler.md).
Tasarım yönü önerisi (Aşama 2) ayrı bir tasarım tuvalinde; onay bekliyor.

## A. Fonksiyonel hatalar (tasarımdan bağımsız, öncelikli)

| # | Hata | Etki | Kaynak |
|---|------|------|--------|
| A1 | Google ile giren kullanıcıda profil e-postasına dokununca mail uygulaması açılıyor | Yanlış yönlendirme | profile-edit: e-posta salt okunur `TextInput`; Android akıllı seçimi "E-posta" aksiyonu öneriyor (cihazda doğrulanacak) |
| A2 | Tarihi geçmiş hedef hiç kaydedilemiyor; Kaydet pasif, hata yok | Hedef düzenlenemiyor | `lib/validation.ts:250` |
| A3 | Kullanıcının "transfer", "import" gibi adlı özel kategorisi i18n hata metni olarak görünüyor (dışa aktarmada da) | Veri yanlış görünüyor | `t(category.name)` ~25 yerde, `isDefault` kontrolü yok |
| A4 | Abonelikler: EUR seçiliyken TRY abonelikler listeleniyor; "Sıradaki" de filtrelenmiyor | Yanlış kapsam | `subscriptions.tsx:123`, `useSubscriptions.ts:111` |
| A5 | Taksit/borç bağlı hesap "Sil" gösteriyor, sunucu reddediyor | **Düzeltildi** (3b641ff) | account-edit |
| A6 | Planlama: "Yaklaşan ödemeler €0" — yalnızca bütçeli kategoriler sayılıyor | Yanıltıcı | `lib/planning.ts:246,274` |
| A7 | Tekrarlayan işlemler özeti tek para birimini sayıyor, bunu söylemiyor | Yanıltıcı tutar | `recurring-rules.tsx:71-85` |
| A8 | Dışa aktarma önizlemesi: işlem sayısı tüm para birimleri, toplamlar yalnız ana para birimi | Yanıltıcı | export |
| A9 | Hedefler "yolundasın": vadesi geçmiş hedefler hesaba katılmıyor | Yanlış durum | `lib/goals.ts:358` |
| A10 | Ana sayfa yuvarlama: Gider kartı €2.253, halka €2.254 | Tutarsız tutar | `AmountText.tsx:55` vs `format.ts:54` |
| A11 | Son işlemler para birimi filtresini yok sayıyor; Tüm işlemler özeti yalnız EUR net | Kapsam karışık | dashboard, transactions |
| A12 | Analiz: "Sabit" seçiliyken net yalnız sabit gideri düşüyor; bütçeler hep bu ayı gösteriyor | Yanıltıcı | analytics |
| A13 | Tüm işlemler: yükleme durumu yok, yüklenirken "eşleşen işlem yok" görünüyor | Yanlış boş durum | transactions |
| A14 | Google ile giriş, kayıttaki koşul onayını atlayarak yeni hesap açabiliyor | Yasal/uyum riski | login |
| A15 | Fiş: A101 fişinde TOPLAM 746,75 yerine ara toplam 766,75 ve para birimi € | Yanlış tutar | receiptParse (son aşamada) |
| A16 | Yeni işlemde kategoriye uzun basınca kategori siliniyor | Kazara veri kaybı riski | quick-add |

## B. UX sorunları

- Analiz başlığında dört filtre grubu ve dört seçili durum aynı anda; dönem/para birimi ana sayfayla paylaşılıyor.
- Yeni işlem: kategori ızgarası sınırsız büyüyor, formu aşağı itiyor; Kaydet pasifken sebep yazmıyor; "dün 250 TL market" örneği gelir sekmesinde ve EUR kullanıcısında da çıkıyor.
- "Tümü" etiketi formlarda "diğer para birimleri" anlamında kullanılıyor (`currencies.other`); kullanıcı "tüm para birimleri" sanıyor.
- ~8 ekranda başlığı tekrar eden alt başlık; her varsayılan kategoride "Varsayılan" rozeti; taksit ve planlamada aynı değer iki kez.
- Hiçbir tutamaç sürüklenmiyor (projede sürükleme kodu yok): HeroScreen, dashboard ve 6 seçici.
- Ayarlar: büyük profil alanı ve kart karoları yer kaplıyor; "Tehlikeli alan" çeviri gibi duruyor.
- Hesabı sil metni: sen/siz karışık, mağaza aboneliğinin iptal edilmediğini söylemiyor.

## C. Görsel sorunlar

- İki paralel renk sistemi: `tokens.ts` ve `tones.ts`; pastel tonlar tema dışında. 22 token hiç kullanılmıyor.
- Eksik token: disabled (0.35–0.5 opaklık dağınık), positive/negative.
- account-edit: tüm ikonlar hesap türünün tonunu alıyor, nakitte hepsi lime → seçili ayırt edilemiyor; hesap listesinde de nakit hesaplar "seçili" görünüyor.
- İkon ve gelir renkleri ekranlara göre değişiyor (mint, açık lime, gri, yeşil).
- Literal stiller: 191 fontSize, 166 fontFamily, 496 boşluk, 135 radius; en çok kullanılan radius'lar (20, 18) ölçekte yok.
- Kopya bileşenler: PaperGroup ×3, 7 seçim hapı, 6 para birimi hap satırı, 7 sheet başlığı, AuthTextInput.
- Koyu temada pasif butonlar zeytin yeşili.

## D. Yerleşim, erişilebilirlik, metin

- Reklam ve tab bar içerik üstünde saydam katman; alt boşluk sabit `max(190, inset+170)`, banner yüksekliği ölçülmüyor.
- Stack ekranlarında alt güvenli alan yok (32 pt); son satır Android nav barın altında kalabiliyor.
- Android nav bar rengi temaya bağlanmıyor (`expo-system-ui` kullanılmıyor).
- `allowFontScaling={false}` 14 yerde; dokunma alanları 36–42 pt olan chip'ler; ikon etiketleri ham İngilizce ("piggy-bank"); şifre göz butonu "Show password".
- Metin: "12'ı", "%100'i", "%-100"; EN tekil/çoğul eksik ("1 custom categories"); "i agree"; `common.clear` eksik; TR içinde "Quick Add", "online".
- Doğrulanacak: kayıt kodu "8 haneli" ↔ Supabase ayarı.
