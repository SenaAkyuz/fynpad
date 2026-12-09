# Yayın öncesi gerçek cihaz test listesi

Release (production-test-apk / TestFlight) build üzerinde, **ayrı test hesabıyla** yapılır. Gerçek kullanıcı hesabında test kaydı oluşturulmaz.

## Bu sürümde eklenenler (öncelikli)

- [ ] **Ücretsiz kullanıcı · Tümü görünümü** (en az 2 para birimi olan ücretsiz test hesabı)
  - Ana sayfa, Analiz, Abonelikler, Net varlık: her para biriminin toplamı ayrı satırda, kendi kuruşuyla.
  - "Tek toplamda gör · Premium" Premium ekranını açar; kurla birleşik toplam gösterilmez.
  - Birleştirilemeyen grafikler ve kategori dağılımı Tümü'de gizli; tek para birimi seçilince geri gelir.
  - Bütçeler: Tümü/TRY filtresi yalnız listeyi değiştirir; harcanan ve kalan değişmez.
  - Planlama ve Özet'te "Tümü" seçeneği yok.
- [ ] **Premium · Tümü görünümü**: tutarlar "≈ ANA BİRİM" etiketli ve kuruşsuz; (i) kur tarihini açıklar. İnternet kapalıyken yanlış/eksik toplam görünmez.
- [ ] **Sesli giriş · Android 12+ (tercihen 13+)**, Premium test hesabı
  - Mikrofon etkin görünür; ilk dokunuşta mikrofon izni sorulur.
  - Uçak modunda da çalışır (cihaz içi tanıma). "dün markete iki yüz elli lira" → tutar, tarih ve kategori dolar.
  - Türkçe ses paketi yoksa "Paketi indir" seçeneği çıkar ve indirme sonrası çalışır.
  - İzin reddedilince kısa uyarı çıkar; yazıyla ekleme etkilenmez.
- [ ] **Sesli giriş · desteklenmeyen cihaz** (ör. Android 11): mikrofon soluk görünür, dokununca kısa bilgi balonu açılır, izin sorulmaz.
- [ ] **Sesli giriş · iOS**: Konuşma tanıma ve mikrofon izinleri sorulur; cihaz içi tanıma çalışır.

## Her sürümde

- [ ] Kayıt, e-posta OTP doğrulama, giriş, şifre sıfırlama (OTP), Google ve Apple ile giriş.
- [ ] PIN ve biyometrik kilit; uygulama arka plandan dönünce kilit.
- [ ] Premium satın alma (sandbox / lisans test hesabı), geri yükleme, iptal sonrası durum.
- [ ] Reklamlar: UMP onay penceresi (AB), iOS ATT, ücretsizde reklam var, Premium'da yok.
- [ ] Fiş tarama (kamera ve galeri), CSV/Excel içe aktarma önizleme ve içe aktarma.
- [ ] Abonelik hatırlatma bildirimi; Android widget ve iOS widget güncelleniyor.
- [ ] Çevrimdışı açılış ve tekrar bağlanınca senkron.
- [ ] Hesap silme akışı uçtan uca (test hesabıyla).
- [ ] Açık/koyu tema, TR/EN dil, küçük ekran ve büyük yazı boyutu.
- [ ] Release build açılışında çökme yok (R8/minify), AdMob başlatma çökme üretmiyor.
