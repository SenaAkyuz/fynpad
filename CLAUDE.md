@AGENTS.md

# MoneyPad geliştirme kuralları (tüm görevlerde geçerli)

- Çalışan özellikleri, kullanıcı akışlarını ve mevcut tasarım sistemini bozma.
- Renk paleti, tipografi, ikonlar, navigasyon, açık/koyu tema ve TR/EN desteğini koru.
- Yeni ekranlar profesyonel, modern, sade ve mevcut tasarımla uyumlu olsun; gereksiz kart ve görsel kalabalık yok.
- UI işlerinde kökteki `DESIGN.md` tasarım rehberine (renk, ikon, yüzey ve metin minimalizmi kuralları) uy.
- Bilgi ikonu (i) istisnasız: yalnız ortak `InfoButton` kullanılır; açıklama gizli, dokununca kompakt balonda açılır (karartılmış alt panel yok). Aynı metin ekranda ve (i) içinde tekrar etmez; tutar, ayar değeri, güvenlik/yasal bilgi ve hatalar ekranda kalır.
- Eski kullanıcıların hesaplarını, finans kayıtlarını, ayarlarını ve oturumlarını koru.
- Supabase migration'ları geriye uyumlu ve veri kaybına karşı güvenli olsun. Onay almadan production migration çalıştırma.
- Android ve iOS uyumluluğunu birlikte gözet.
- AdMob kimliklerini, reklam akışlarını, UMP/ATT, Google ve Apple giriş entegrasyonlarını bozma.
- Package ID, Bundle ID, EAS proje kimliği, imzalama anahtarları ve üretim ortamı bağlantılarını değiştirme.
- Görevle ilgisiz dosyalara dokunma; gereksiz refactoring veya bağımlılık ekleme.
- Yeni ücretli API/servis kullanmadan önce onay al.
- Finansal hesaplamalarda doğruluk, para birimi, yuvarlama, veri tutarlılığı ve güvenlik önceliklidir.
- Her geliştirmeden sonra ilgili testleri, regresyon testlerini, `tsc` ve lint kontrollerini çalıştır.
- Her tamamlanan görevi ayrı commit olarak kaydet.
- Onay almadan build alma, mağazaya yükleme veya yayınlama yapma.
- Kritik mimari ve tasarım kararlarında onay al.
- Kısa ve net raporla: yapılanlar, test sonuçları, varsa eksikler. Token kullanımını verimli tut.
