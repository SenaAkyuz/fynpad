# MoneyPad tasarım rehberi

Bu rehber kalıcıdır; her yeni ekran ve değişiklik ona uyar. Tokenlar: `src/theme/tokens.ts`,
renk tonları: `src/theme/tones.ts`. Ayrıntılı denetim: `docs/design-audit/`.

## Kimlik (korunur)
- Siyah–lime karakter: mürekkep `#17181B`, kâğıt `#F2F3F5`, lime `#C9F24A`. Yazı ailesi Geist.
- Referans ekranlar: Ana sayfa ve Analiz. Siyah üst alan, büyük tutar, halka ve çubuk grafikler,
  finansal kartlar ve yüzen alt menü değiştirilmez; yeni ekranlar bunlara uyar, tersi değil.
- Minimal, renksiz demek değildir. Rakip uygulamalar kopyalanmaz.

## Renk
- Lime yalnız marka, seçim ve ana eylem (FAB, ana buton, açık anahtar, seçili seçenek).
- Yeşil yalnız gelir ve olumlu fark; kırmızı yalnız aşım, hata ve silme.
- Kategori ikonu: herkes için aynı nötr karo, renk yalnız çizgide (`categoryHue`; zeytin, adaçayı,
  arduvaz, mürdüm, hardal, kil, taş). Pastel karo zemini yok.
- Sistem ikonu (ayar satırı, form satırı, araç çubuğu): karosuz, ikincil mürekkep.
- Gradient, ışıltı ikonu, dekoratif animasyon yok.

## Yüzey ve yerleşim
- Kart yalnız tek başına anlam taşıyan blokta (özet, grafik, grup listesi). Kart içinde kart yok,
  rozet yağmuru yok. Sürüklenmeyen panelde tutamaç yok.
- Reklam kendi opak bandında, alt menünün üstünde; içeriği ve menüyü örtmez. Premium'da bant yok.
- Sabit alt butonlar içeriği örtmez; alt güvenli alan her ekranda hesaba katılır.
- Dokunma alanı en az 44 pt; yazı ölçeği %200'e kadar bozulmaz; açık ve koyu tema birlikte denenir.

## Metin minimalizmi
Tasarım kendini açıklar; kullanıcı bir ekranın ne işe yaradığını anlamak için paragraf okumaz.
- Ekran başlığının altına aynı işlevi anlatan alt başlık konmaz.
- Ne işe yaradığı belli olan buton, kart ve alana açıklama eklenmez.
- Slogan, gereksiz yönlendirme ve tekrar eden metin yok.
- Açıklama isteyen finansal kavram (ör. günlük harcanabilir, net varlık, birikim oranı, kurla
  toplam) yanında küçük bilgi (i) ikonu durur; dokununca kısa açıklama açılır.

### Bilgi ikonu (istisnasız)
- (i) yalnız dokunulabilir bir bilgi düğmesidir; açıklama varsayılan olarak gizlidir.
- Tek ortak bileşen: `src/components/ui/InfoButton.tsx`. Başka bilgi ikonu veya kopya bileşen yazılmaz.
- Açıklama ikonun yanında kompakt bir bilgi balonunda açılır; ekran karartılmaz, alt panel açılmaz.
- Aynı metin hem ekranda hem (i) içinde yer almaz. Dekoratif (i) yok; kaldırılan metinden boşluk
  veya sahipsiz ikon kalmaz.
- Gerçek tutarlar, ayar değerleri, finansal durum, güvenlik uyarısı, yasal bilgi ve hata mesajı
  (i) içine taşınmaz; ekranda görünür kalır.
- Balon 1–2 kısa cümle; gerekiyorsa hizalı değer satırları. Dokunma alanı en az 44pt, ekran
  okuyucuda "Bilgi: <kavram>" etiketli.
- Ünlem (!) ikonu yalnız gerçek uyarı ve dikkat gerektiren durumda.
- Görünür kalması gerekenler: finansal doğruluk, veri kaybı, güvenlik, izinler, hata mesajları,
  abonelik ücreti ve yenileme koşulları, yasal zorunluluklar ve işlem yapmak için gereken bilgi.
- Boş durum: kısa bir ifade, gerekiyorsa tek bir eylem butonu.
- Metin kaldırılınca boşluk bırakılmaz; yerleşim yeniden dengelenir.
- TR ve EN birlikte yazılır, aynı kısalıkta; kullanıcının oluşturduğu adlar çevrilmez.
