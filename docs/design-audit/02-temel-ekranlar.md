# MoneyPad: Çekirdek ekranlar denetimi (Audit 2)

Kapsam: `(auth)/*`, `index.tsx` (karşılama), `set-password`, `pin-setup`, `(tabs)/dashboard`, `transactions`, `quick-add`, `transaction-edit`, `transfer-edit`, `(tabs)/analytics`, `budget-edit`, `(tabs)/goals`, `goal-edit`, `(tabs)/settings`, `profile-edit`, `reminders`, `premium`, `privacy`, `terms`, `delete-account`.

Yöntem: Kod okundu (dosya:satır referanslı). Ekran görüntüleri `store-screenshots/design-review/sheets/ekranlar-01…22.jpg` ve tekil PNG'lerden incelendi. Cihaza, Metro'ya ve repo dosyalarına dokunulmadı. Yalnızca doğrulanan bulgular yazıldı. Ekran görüntüsünün eski bir build'e ait olabileceği yerler "(SS eski olabilir)" notuyla işaretlendi.

Etiketler: [Görsel] [UX] [Metin] [Finans] [Erişilebilirlik] [Bug]

---

## 0. Fonksiyonel bug: Google kullanıcısında profil/hesap bilgisine dokununca e-posta uygulaması açılıyor

### Bulgular (kod)
- `src` içinde `mailto`, `Linking.openURL(mailto)`, `dataDetectorType`, `autoLink` ya da `selectable` yok (grep ile doğrulandı). Uygulama bu intent'i kendisi başlatmıyor. Açılış Android'in sistem davranışından geliyor.
- E-postanın render edildiği iki yer var:
  1. `src/components/settings/SettingsHero.tsx:68-76`: düz `<Text>`. Pressable içinde değil. `selectable` ve `dataDetectorType` yok. RN 0.81'de `dataDetectorType` varsayılanı `none` (`ReactTextAnchorViewManager.kt:186-208`). Bu metin dokunuşa tepki vermez.
  2. `src/app/profile-edit.tsx:86-91`: `<TextInput value={email} editable={false} />`. Bu, `src/components/ui/TextInput.tsx:86-101` üzerinden native `ReactEditText` olarak çiziliyor.
- RN 0.81.5 Android tarafında:
  - `ReactTextInputManager.kt:602-605`: `editable=false` yalnızca `view.isEnabled = false` yapıyor. Alan hâlâ bir **EditText**.
  - `ReactEditText.kt:946` (`onAttachedToWindow`): **her** EditText için `super.setTextIsSelectable(true)` çağrılıyor (issue #6805 düzeltmesi). Bu çağrı devre dışı alanlarda da yapılıyor. TextView seçilebilir moda geçiyor: focusable/clickable/longClickable olur ve Editor'ün seçim denetleyicileri (çift dokunma ile kelime seçme, seçim araç çubuğu) bağlanır.
- Android 9+ sürümünde seçilebilir bir TextView'de seçim yapıldığında **TextClassifier (Smart Text Selection)** seçimi e-posta varlığına genişletiyor. Kayan araç çubuğunun ilk (birincil) düğmesi olarak "E-posta"/"Gmail" eylemini koyuyor. Bu düğmeye basılınca `ACTION_SENDTO mailto:` intent'i, yani e-posta yazma ekranı açılıyor.

### En güçlü hipotez
Kullanıcı Ayarlar'da profil alanına (avatar ya da "Profili düzenle") dokunuyor, **Profili düzenle** sheet'i açılıyor. Burada salt-okunur e-posta alanına bir dokunuş, çift dokunuş ya da uzun basış seçim moduna giriyor. TextClassifier e-postayı tanıyıp birincil eylem olarak "E-posta/Gmail" düğmesini gösteriyor. Kullanıcı bunu (ya da aynı noktaya gelen ikinci dokunuşu) seçince Gmail'in yazma ekranı açılıyor. "Bazen" olması da bununla örtüşüyor: hareket türüne (çift dokunma ya da uzun basış) ve cihazın TextClassifier'ına (Samsung/Google) bağlı.

"Neden Google kullanıcıları?" sorusu kodla açıklanamıyor. Muhtemel nedenler: Google ile girenlerin adresinin her zaman `@gmail.com` olması (Gmail varsayılan işleyici olduğu için doğrudan "Gmail" eylemi önerilir) ve Google kullanıcılarının kullanıcı tabanının çoğunluğu olması. Kodda Google'a özel bir dal yok. `profile-edit.tsx:46` her kullanıcı için `profile.email` gösteriyor.

Alternatif ve daha zayıf hipotez: SettingsHero'daki ad/e-posta bloğu tıklanabilir değil (`SettingsHero.tsx:64-77`). Kullanıcı oraya defalarca dokunuyor, sonra profil sheet'ine geçip aynı hareketi e-posta alanında yapıyor. Hero'daki `Text` tek başına mailto açamaz.

### Cihazda doğrulama (kullanıcının test cihazında yapılmalı, cihaz ayarı değiştirmeden)
1. `adb logcat -v time | grep -iE "START u0|SENDTO|mailto|TextClassif|SelectionActionMode"` açıkken sorunu yeniden üretin. `act=android.intent.action.SENDTO dat=mailto:` satırının ve öncesinde `SelectionActionModeHelper`/TextClassifier loglarının görünmesi hipotezi doğrular.
2. Profili düzenle'de e-posta alanına sırayla tek dokunun, çift dokunun ve uzun basın. Seçim tutamaçlarının ve "E-posta/Gmail" eylemli araç çubuğunun çıkıp çıkmadığına bakın.
3. Android Studio Layout Inspector'da ilgili `ReactEditText` için `isEnabled=false`, `isTextSelectable=true`, `isLongClickable=true` değerlerini görmek kök nedeni kanıtlar.
4. Karşılaştırma için aynı hareketleri Ayarlar hero'sundaki e-posta metninde yapın. Burada hiçbir şey olmaması beklenir.

### Kök neden düzeltme önerisi (uygulanmadı)
- Salt-okunur değerleri **EditText ile göstermeyin**. `ui/TextInput` içine ya da ayrı olarak `ReadOnlyField` ekleyin: aynı etiket ve dolgu görünümü (`TextInput.tsx:61-83` stilleri), içinde `<Text selectable={false} numberOfLines={1}>`. `profile-edit.tsx:86-91` bununla değiştirilsin. Böylece seçim, TextClassifier ve autofill tetiklenmez. Bu çözüm iOS'ta da tutarlı çalışır.
- TextInput'u korumak zorunluysa geçici (savunma) çözüm: `contextMenuHidden`, `selectTextOnFocus={false}`, `focusable={false}`, `importantForAutofill="no"`, kapsayıcıya `pointerEvents="none"`. Ama `ReactEditText.onAttachedToWindow` seçilebilirliği yine açtığı için asıl çözüm ReadOnlyField.
- İsteğe bağlı UX: `SettingsHero.tsx:52-94` içinde avatar, ad ve e-posta tek bir Pressable olsun (şu an yalnızca avatar ve hap tıklanabilir). E-posta metnine de açıkça `selectable={false}` verilsin.

---

## 1. Auth: login, register, forgot-password, reset-password(-otp), verify-email-otp

Ortak kabuk: `src/components/auth/AuthShell.tsx`.

- [Görsel] Hero başlığı (ör. "Tekrar hoş geldin", "Şifremi unuttum") ekranın ~%30'unu kaplıyor. Kısa formlarda (forgot-password) alt yarı boş kalıyor (SS ekranlar-01). Kompakt yüksekliklerde başlık ölçeği küçültülmeli.
- [UX] Kayıt ekranında "Hesap oluştur", Google ve Apple düğmeleri, onay kutusu işaretlenene kadar gri. Ne eksik olduğu söylenmiyor (`register.tsx:219,232,237`; SS ekranlar-01). `signUp.consentRequired` metni var ama düğme pasif olduğu için hiç gösterilmez. Düğme aktif kalıp basılınca bu uyarı gösterilmeli ya da onay satırının altında ipucu olmalı.
- [Bug/UX, hukuki] Login'deki Google düğmesi koşulları kabul ettirmeden çalışıyor (`login.tsx:173-180`). Kayıt ekranındaki ipucu ise Google ile devam etmenin **yeni hesap oluşturabileceğini** söylüyor (`signUp.googleContinueHint`). Böylece login üzerinden onaysız hesap açılabiliyor, register'daki "onay olmadan kayıt başlamaz" kuralı (`register.tsx:91`, `:228`) delinmiş oluyor.
- [Metin] `signUp.googleContinueHint` metni Türkçede doğal değil ve Apple düğmesi de varken yalnızca Google'dan söz ediyor: "Google ile devam etmek mevcut hesabında oturum açabilir veya yeni bir hesap oluşturabilir." Öneri: "Google veya Apple ile devam edersen hesabın varsa giriş yapılır, yoksa yeni hesap açılır."
- [Metin] `signUp.consentRequired`: "kabul edin" (siz) diyor, ekranın geri kalanı "sen" diliyle yazılmış.
- [Bug, doğrulanmalı] OTP uzunluğu tutarsız. Arayüzde sabit `EMAIL_OTP_LENGTH = 8` kutu var (`AuthShell.tsx:415`). Metin "8 haneli kodu gir" diyor (`tr.json:646`). Doğrulama ise 6-10 haneyi kabul ediyor (`validation.ts:127,138`). Proje notları 6 haneli Supabase OTP'sinden söz ediyor. Supabase OTP uzunluğu 6 ise kullanıcı 8 kutu ve "8 haneli" metni görür. Değer sunucu ayarından okunmalı ya da metin "e-postana gelen kodu gir" olmalı.
- [Erişilebilirlik] OTP kutularında `allowFontScaling={false}` var (`AuthShell.tsx:467`). Gizli input erişilebilir (`one-time-code`, `oneTimeCode`, etiketli), bu kabul edilebilir. Kutular SR'dan gizli, doğru.
- [Erişilebilirlik] `ui/TextInput.tsx:105` içinde göz düğmesinin etiketi sabit İngilizce: "Show password"/"Hide password". TR ekran okuyucuda İngilizce okunur. i18n'e alınmalı.
- Paylaşılan bileşen: Form alanları için `ui/TextInput` doğru. Pasif düğme ve ipucu deseni ortak bir `SubmitButton` + `hint` yapısıyla çözülmeli (aşağıdaki "Ortak" bölümüne bakın).

## 2. Karşılama (`src/app/index.tsx`)
- [Finans/Metin] Demo rakamlar tutarlı: 38.200 − 13.620 = 24.580 ve oran %64. EN locale'de demo yine ₺ gösteriyor (`index.tsx:68-74`). EN kullanıcı için `$` ya da nötr bir sembol daha doğal olur.
- [Erişilebilirlik] Dekoratif blok SR'dan gizlenmiş (`:155`), doğru. Demo satırları ise `allowFontScaling={false}` (`:157,168,183,260,266`), bu bilinçli bir tercih.
- Ekran görüntüsü yok, görsel değerlendirme yapılmadı.

## 3. set-password
- [Metin] Change modunda başlık "Şifre değiştir", alt başlık "Hesabın için yeni bir şifre belirle." Alt başlık başlığı tekrar ediyor (SS ekranlar-09), kaldırılabilir.
- [Metin] Create modunda alt başlık yalnızca Google'ı anıyor (`setPassword.createSubtitle`). Apple ile giriş yapanlar da bu akışı görüyor. "Google/Apple'ın yanı sıra" olmalı.
- [UX] Bu formda Kaydet her zaman aktif ve hata gönderimde gösteriliyor (`set-password.tsx:109-116`). Diğer formlarda ise kaydet sessizce pasif. Uygulama içinde iki farklı desen var.

## 4. pin-setup
- [Metin] `pinSetup.doneSubtitle` "Cihaz kilidi etkin" diyor. Bu bir uygulama kilidi, Ayarlar'da da "Uygulama kilidi (PIN)" deniyor. "Uygulama kilidi etkin" olmalı (EN: "Device lock is on" → "App lock is on").
- [Görsel] Değiştirme akışındaki adım çubuğu (`pin-setup.tsx:402-415`) lime renkte, bu kabul edilebilir. Koyu tam ekran tasarımı Lock ile tutarlı (SS ekranlar-09).
- [Erişilebilirlik] PinDots `progressbar` + `accessibilityValue` kullanıyor (`PinDots.tsx:83-85`), iyi. Tuş takımı rakamlarında `allowFontScaling={false}` var (`PinKeypad.tsx:93`).

## 5. Ana sayfa: `(tabs)/dashboard` ve bileşenleri

- [Finans/Bug] **Gelir ve harcama dağılımı toplamı farklı yuvarlanıyor.** Gider kartı €2.253, donut merkezi €2.254 gösteriyor (SS ekranlar-02). Nedeni: `AmountText` `hideDecimals` ile ondalığı **kesiyor** (`AmountText.tsx:55`), `formatCompactCurrency` ise **yuvarlıyor** (`format.ts:54`, kullanım `CategoryBreakdown.tsx:84`). Aynı değer iki farklı tutar olarak görünüyor. Tek bir yuvarlama kuralı seçilmeli (öneri: her ikisi de yuvarlasın).
- [Finans] "Bugün harcanabilir €28,26" bağlantısı (`dashboard.tsx:76,133-147`) yalnızca seçili para birimindeki **bütçeli kategorileri** ve **içinde bulunulan ayı** baz alıyor (Planlama: Bütçe €650, Harcanan €0; SS ekranlar-14). Hero ise aynı anda dönemin €2.253 giderini ve −€450 neti gösteriyor. Şu durumlarda da aynı değer gösteriliyor ve dönemle ilişkisiz kalıyor:
  - "Tümü" (kurla çevrili) kapsamında (değer ana para biriminin bütçesi),
  - Gün/Yıl/Özel dönemde,
  - geçmiş bir ay gezilirken.

  Öneri: yalnızca güncel ay/gün görünümünde gösterilsin ve metin "Bu ay bütçeden bugün harcanabilir" netliğinde olsun.
- [Finans] "Son işlemler" listesi para birimi kapsamına göre filtrelenmiyor (`dashboard.tsx:71`: `transactions.slice(0,10)`). EUR seçiliyken ₺ ve $ satırlar listede görünüyor (SS ekranlar-02, ekranlar-19).
- [Finans/UX] Trend çipi neti, önceki dönemin netiyle `Math.abs(prevNet)` üzerinden kıyaslıyor (`dashboard.tsx:82`). Negatif netlerde "−112,1% geçen aya göre" gibi anlamı belirsiz değerler çıkıyor. Çip `numberOfLines={1}` olduğu için de kesiliyor: "-112,1% geçen aya ..." (`TotalBalanceCard.tsx:79-81`; SS ekranlar-02). Net yerine gider değişimi ya da mutlak fark ("geçen aydan €500 daha az") daha anlaşılır olur.
- [UX] "Son işlemler" yanındaki sayı rozeti aslında listedeki öğe sayısı ve en fazla 10 oluyor (`RecentTransactionsList.tsx:61`). "10" toplam işlem sayısı gibi okunuyor. Rozet kaldırılmalı ya da dönemin gerçek işlem sayısı gösterilmeli.
- [UX] Zil ikonu, izin yoksa **sessizce bildirim izni isteyip günlük hatırlatmaları açıyor** (`DashboardHeader.tsx:31-50`). Zil bir bildirim kutusu beklentisi yaratıyor. Önce açıklama gösterilmeli ya da doğrudan Hatırlatmalar ekranına gidilmeli.
- [UX] Avatar (`DashboardHeader.tsx:55-59`) tıklanabilir değil. Kullanıcı profil ya da Ayarlar bekleyebilir.
- [Görsel] Hero'da aynı anda çok fazla kontrol var. Rakam (52pt), trend çipi, para birimi hapları ("Tümü" seçili değilken bile lime yazıyla öne çıkıyor, `HeroCurrencyPills.tsx:48`), iki bağlantı, Gün/Ay/Yıl/Özel segmenti ve ay gezgini birlikte duruyor. Seçili durum (beyaz hap) ile lime "Tümü" iki ayrı vurgu olarak yarışıyor (SS ekranlar-22).
- [Görsel] Kâğıt sayfanın üstündeki tutamaç (`dashboard.tsx:187`) dekoratif, sürüklenmiyor. Aynı durum `HeroScreen.tsx:53` için de geçerli (Analiz, Hedefler, Ayarlar).
- [Görsel/Bug] Reklam bandı ve tab bar içeriğin üstüne biniyor. "≈ İşlem tarihindeki ECB kuruyla…" kur notu, "Son işlemler" başlığı ve "Tümü" bağlantısı banner ile yüzen tab bar'ın altında kalıyor (SS ekranlar-02 sol alt). `paddingBottom: max(190, insets.bottom+170)` (`dashboard.tsx:99`), 468x60 banner + tab bar yüksekliği için yetersiz görünüyor. Banner yüksekliği ölçülüp padding'e eklenmeli.
- [Görsel] Donut'un üstündeki "En çok: Kira %75" çipi lime/pastel zeminde (dekoratif lime). Dağılım listesi aynı bilgiyi zaten veriyor.
- [Bug, SS eski olabilir] SS ekranlar-02'de "Dün −₺350,00" başlığı ₺ ve € karışık bir günde görünüyor. Güncel kod çok para birimli günlerde neti gizliyor (`TransactionDayGroup.tsx:73`). Yeni build'de doğrulanmalı. Ayrıca bazı günlerde toplam görünüp bazılarında görünmemesi tutarsız bir deneyim.
- [Metin] Boş durum başlığı "Henüz işlem yok", alt metni "+ tuşuna basarak ilk işlemini ekle". Kart zaten dokunulabilir (`dashboard.tsx:244-266`), metin "Dokun, ilk işlemini ekle" olabilir.
- [Metin] "Gelir − gider" etiketi doğru (`tr.json:160`). Eski SS'deki "Toplam net değer" güncel kodda düzeltilmiş. `dashboard.totalBalance` ve `currencyChangeHint` anahtarları artık kullanılmıyor, temizlenebilir.
- [Erişilebilirlik] Para birimi hapları 26pt yüksekliğinde (`HeroCurrencyPills.tsx:88`). hitSlop yalnızca dikey 8 olduğundan dokunma alanı yaklaşık 42pt. Başlık ve avatar `allowFontScaling={false}` (`DashboardHeader.tsx:56,61`).
- Paylaşılan bileşen: Hero için `TotalBalanceCard` + `HeroCurrencyPills` + `SegmentedControl`. Liste için `TransactionDayGroup`. Boş durum için yerel `DashboardEmptyState` yerine `ui/EmptyState` kullanılmalı (Tüm işlemler zaten onu kullanıyor).

## 6. Tüm işlemler (`src/app/transactions.tsx`)
- [Bug] Yükleme durumu yok. `useTransactions()` yüklenirken `filtered.length === 0` olduğu için "Bu filtrelerle eşleşen işlem yok" mesajı ve "Filtreleri temizle" düğmesi görünüyor (`transactions.tsx:67,298-307`). Hiç işlemi olmayan kullanıcı da filtresi yokken aynı "filtre" mesajını görüyor.
- [Finans] Özet kartı "Net, EUR +€18.425" gösteriyor ve altında "152 işlem başka para biriminde; özete eklenmedi" yazıyor. Liste ise ₺ ağırlıklı (SS ekranlar-02). Kullanıcı ₺ satırların altında € net görüyor. Para birimi filtresi yoksa özet kartı ya her para birimi için ayrı satır göstermeli ya da listenin baskın para birimini seçmeli. Ayrıca bu kart "Tüm tarihler" için tüm zamanların neti; "Net" etiketi dönem belirtmiyor.
- [UX] Yatay filtre satırında kayan 5 çip var (Tür, Kategori, Tarih, Hesap, Para birimi). Üçüncü çip ekranda kesik: "Tüm ta…" (SS ekranlar-02/03). Aktif filtre sayısı ya da tek bir "Filtrele" sheet'i daha sade olur.
- [UX] Kategori filtresi sheet'i uzun ve düz bir liste. Gelir ve gider kategorileri karışık, ikon yok (SS ekranlar-03).
- [Metin] Başlık "Tüm işlemler", alt başlık "186 işlem". Filtre uygulanınca da başlık "Tüm" kalıyor.
- [Görsel] Ay başlığındaki "Aralık 2026 11" sayı rozeti ve gün kartı başlığındaki net, aynı ekranda üçüncü düzey sayı kalabalığı yaratıyor.
- Paylaşılan bileşen: `PreferencePicker` (filtre sheet'leri), `TransactionsSummaryCard`, `ui/EmptyState`, `TransactionItem`. Doğru kullanılıyor.

## 7. Yeni işlem (`src/app/quick-add.tsx`) ve akıllı giriş / ses / fiş

- [UX] **Dikey alan:** Gider sekmesinde 10 kategori + "Yeni kategori" 3 satır kaplıyor. Tarih, Hesap, Not ve Tekrarla grubu ekranın altına itiliyor, ilk ekranda yalnızca "Tarih" görünüyor (SS ekranlar-04). Kategori ızgarası sınırsız büyüyor (`CategoryPicker.tsx:77-134`: tüm kategoriler, 4 sütun, satır sınırı yok). 20+ özel kategoride kaydet düğmesine ulaşmak için uzun kaydırma gerekir. Öneri:
  - en sık kullanılan 7 kategori + "Tümü" sheet'i, ya da
  - yatay kaydırmalı 2 satır.
- [UX] **Pasif kaydet, ipucu yok:** "İşlemi kaydet" `!isValid` iken gri, neyin eksik olduğu söylenmiyor (tutar mı, kategori mi; `quick-add.tsx:545`). Koyu temada pasif lime %35 opaklıkla **zeytin** rengine dönüyor (`SubmitButton.tsx:29,57-58`; SS ekranlar-20 sağ alt, ekranlar-22).
- [Metin] Akıllı giriş placeholder'ı Gelir sekmesinde de "Yaz: dün 250 TL market" (`quick-add.tsx`, `SmartEntryRow.tsx:56`; SS ekranlar-04 sağ). Gelir için "Yaz: 15.000 maaş" gibi bir örnek olmalı. Ayrıca EUR ana para birimli kullanıcıya "TL" örneği veriliyor, örnek ana para birimine göre üretilmeli. EN: "Type: 250 groceries yesterday". Ses dinleme placeholder'ı da (`voiceListening`) "lira" diyor.
- [UX] "Abonelikler" kategorisi ızgarada normal bir kategori gibi duruyor. Sağ üstteki siyah ↗ rozeti (`CategoryPicker.tsx:102-106`) dokununca başka bir ekrana (subscription-edit) geçileceğini yeterince anlatmıyor ve form kaybolur. Ayrı bir "Abonelik ekle" bağlantısı daha açık olur. Erişilebilirlik ipucu da yok.
- [UX/Bug riski] Özel kategori, Hızlı Ekle ızgarasında **uzun basarak siliniyor** (`CategoryPicker.tsx:48-74`) ve işlemleri "Diğer"e taşınıyor. Hızlı giriş ekranında gizli ve yıkıcı bir hareket bu. Kategoriler ekranına taşınmalı.
- [Görsel] "Diğer" ve "Travel" aynı "…" ikonunu kullanıyor. Özel kategorilerde ikon seçilmemişse varsayılan `more-horizontal` geliyor (`CategoryPicker.tsx:96`) ve kategoriler ayırt edilemiyor.
- [Görsel] Başarı ekranının tamamı lime (`quick-add.tsx:797`), bu dekoratif bir lime alanı. "Ekran kendiliğinden kapanır" metni gereksiz (`autoCloseHint`).
- [Görsel] Taksitli durumda Tekrar özeti kutusu `primaryContainer` (açık lime) rengini kullanıyor (`quick-add.tsx:764`). Kaydet düğmesinin üstünde kesik bir lime şerit görünüyor (SS ekranlar-05 sağ üst).
- [Görsel] Sheet tutamacı (`SheetScreen.tsx:49`) dekoratif. Android'de `presentation: 'modal'` (`_layout.tsx:451…`) aşağı kaydırarak kapanmayı desteklemiyor, tutamaç yanlış beklenti yaratıyor.
- [Metin] Ses uyarısı (SS'deki "Bu cihaz cihaz içi…" tekrarlı metin) güncel locale'de değişmiş: `voice_unsupported`. Yine de 4 cümle ve teknik ("Android'de 12 veya daha yeni sürüm…"), kısaltılabilir.
- [Metin] Fiş akışı metinleri (`receiptBody`, `receipt_uncertain`) net ve doğru. Belirsiz toplamda uyarı gösterilmesi iyi.
- [UX] Ses ve fiş Premium (`useRequirePremium`). İkonlarda kilit göstergesi yok, kullanıcı ancak dokununca paywall'u görüyor (`SmartEntryRow.tsx:86-101`).
- [Metin] "Yeni işlem" + "Gider/Gelir/Transfer" doğru. Transfer sekmesi yalnızca 2+ hesap varken görünüyor (`quick-add.tsx:567-573`), tek hesaplı kullanıcıda segment 2'ye düşüyor. Tutarlı ama keşfedilebilirlik düşük.
- [UX] Çevrimdışı modda footer'da "kaydedildi, sonra eşitlenecek" notu var, iyi. Başarı ekranı ise atlanıyor (`quick-add.tsx:322-329`), onay geri bildirimi yok.
- [Erişilebilirlik] Kategori Pressable'larında `accessibilityLabel` yok. Çocuk metin okunuyor, ama uzun basışla silme için `accessibilityHint` ya da `accessibilityActions` yok. Akıllı giriş yuvarlak eylemleri 34pt + hitSlop 6 = 46pt, sınırda.
- Paylaşılan bileşen: `KindToggle`, `SmartEntryRow`, `AmountInput`, `CurrencyChip`, `CategoryPicker`, `PaperGroup` (yerel), `DateRow`, `AccountRow`, `InstallmentCountRow`, `RecurringConfig`, `SubmitButton`. `PaperGroup` hem burada yerel (`quick-add.tsx:745`) hem `components/forms/PaperGroup.tsx` olarak var; `forms/PaperGroup` kullanılmalı.

## 8. İşlemi düzenle (`src/app/transaction-edit.tsx`)
- [Metin/UX] Para birimi satırında "EUR · TRY · USD · **Tümü**" seçenekleri var (SS ekranlar-05). "Tümü" (`currencies.other` = "Tümü", EN "All") bir işlem için anlamsız. Bu düğme aslında "diğer para birimleri" listesini açıyor. "Diğer…" ya da "Daha fazla" olmalı. Aynı anahtar goal-edit, budget-edit ve account-edit'te de kullanılıyor.
- [UX] Hızlı Ekle'de para birimi tutarın altında hap olarak seçiliyor (`CurrencyChip`). Burada ise satır içi çiplerle seçiliyor (`CurrencyRow`, `transaction-edit.tsx:263`). Aynı alan için iki farklı desen var.
- [UX] Kaydet `!isValid` iken ipucusuz pasif (`transaction-edit.tsx:183`).
- [Görsel] Kategori ızgarası ile para birimi çiplerindeki lime seçimi ve Gider sekmesi aynı anda üç lime vurgu oluşturuyor.
- Paylaşılan bileşen: `KindToggle` (transfer'siz), `CategoryPicker`, `CurrencyChip`'e geçilmeli. Sil için `Button variant="ghostDanger"`.

## 9. Transfer (`src/app/transfer-edit.tsx`)
- [UX] "Transferi kaydet" ipucusuz pasif (`transfer-edit.tsx:247`).
- [Finans] Kurlar arası transferde "Alınan tutar (TRY)" ayrı bir alan, bu doğru. Ama girilen iki tutardan türeyen kur (`transfer.rate` anahtarı var) SS'de görünmüyor; kur ancak her iki tutar girilince çıkıyorsa sorun yok, doğrulanmalı. Bilgi notu ("Transferler gelir veya gider olarak sayılmaz") yararlı.
- [Görsel] SS ekranlar-13'te alt kısım boş, düzen sade. Uygun.

## 10. Analiz (`src/app/(tabs)/analytics.tsx`)
- [UX] **Aynı anda çok fazla filtre ve seçili durum var.** Hero'da şunlar birlikte duruyor (SS ekranlar-20, ekranlar-22):
  - gider tipi (Tümü/Sabit/Değişken, lime aktif; `HeroExpenseTypePills.tsx:32`),
  - para birimi (TRY/USD/EUR/Tümü, beyaz aktif + lime "Tümü" metni),
  - dönem (Gün/Ay/Yıl/Özel),
  - ay gezgini (‹ Aralık 2026 ›),
  - koşullu "Bugüne dön" bağlantısı.

  Bu dört ayrı seçili vurgu demek. Öneri:
  - gider tipini kâğıt sayfadaki "En çok harcanan kategoriler" bölümüne taşıyın,
  - para birimini tek bir açılır menüye toplayın,
  - dönem ve gezgini tek satırda birleştirin.
- [UX] Dönem ve para birimi durumu ana sayfayla **paylaşılıyor** (`usePeriodStore`, `useCurrencyView`). Analiz'de "Yıl" seçilince ana sayfa da Yıl'a geçiyor. Bilinçliyse belirtilmeli, değilse ekran başına ayrılmalı.
- [Finans] Net çipi `getTotals(filterByExpenseType(...))` ile hesaplanıyor (`analytics.tsx:88-91,140-145`). "Sabit" seçilince "net" = gelir − yalnızca sabit giderler oluyor. Bu sayı "net" diye etiketleniyor ama gerçek dönem neti değil.
- [Finans] Aylık bütçeler her zaman **güncel ayı** gösteriyor (`analytics.tsx:72-75,111`). Dönem gezgini, para birimi kapsamı (EUR seçiliyken ₺ ve $ bütçeler görünüyor, SS ekranlar-05/06) ve gider tipi filtresinden etkilenmiyor. Kullanıcı geçmiş bir aya bakarken bu ayın bütçesini görüyor. Başlık "Bu ayın bütçeleri" olmalı ya da bölüm yalnızca güncel ayda gösterilmeli.
- [Finans] "Kira ₺69.071,97 aşıldı · ≈ ₺94.071,97 / ₺25.000,00" (SS ekranlar-06): ₺ bütçeye $ harcama kurla sayılıyor (Premium). "≈" işareti var, iyi. Ama aşım tutarı ana rakamda büyük kırmızıyla ve "≈" olmadan gösteriliyor. Ana rakama da "≈" eklenmeli.
- [Finans] Birikim oranı net ≤ 0 ise "—" ve boş çubuk gösteriyor (`NetSavingsCard.tsx:27-44`). Negatif oran ("−%X") kullanıcıya daha bilgilendirici olur. Ayrıca "Toplam harcama" büyük rakamı ana sayfadaki "Gider" kartının tekrarı.
- [Görsel] Nakit akışı çubukları gideri **lime** ile çiziyor (`CashFlowChart.tsx:73`) ve "Toplam harcama" noktası da lime (`analytics.tsx:159`). Lime marka vurgusu, giderle anlamsal olarak çakışıyor. "En çok" #1 kartı (`TopCategoriesList.tsx:59-77`) ve akıllı uyarı kartı (pastel lime zemin, SS ekranlar-06) da dekoratif lime/pastel kullanıyor.
- [Görsel] Bütçe kartlarında "%0" ve "kaldı" yeşil hap ve yeşil metinle gösteriliyor (`BudgetTile.tsx:66,83,102`). Hiç harcanmamış bütçe "olumlu" bir vurgu alıyor, bu gereksiz yeşil kullanımı. Nötr renk yeterli.
- [Görsel] "Aylık bütçeler" başlığının sağında "+" ve ızgarada kesik çizgili "Bütçe ekle" kartı var. Aynı eylem iki kez sunuluyor.
- [Görsel/Bug] Reklam bandı ile tab bar "Akıllı uyarılar" başlığını ve son kartın altını örtüyor (SS ekranlar-05 sağ alt).
- [Metin/UX] Kur notu `numberOfLines={1}` ile kesiliyor: "Ayrıca diğer para birimlerinde gider: ₺3.165,00 · $1.850,…" (`analytics.tsx:268`; SS ekranlar-20). Kesilen kısım finansal veri. İki satıra izin verilmeli ya da dokunulabilir olmalı.
- [Metin] `analytics.subtitle` ("Finansal akışına dair içgörüler") ve `insights.subtitle` kullanılmıyor gibi görünüyor, doğrulanıp temizlenebilir.
- [Erişilebilirlik] Gider tipi hapları 28pt (`HeroExpenseTypePills.tsx:53`), para birimi hapları 26pt; hitSlop yalnızca dikey. Başlık 17pt sabit stil, ölçekleme serbest.
- Paylaşılan bileşen: `HeroScreen`, `HeroCurrencyPills`, `SegmentedControl`, `HeroStatTile`, `BudgetList/BudgetTile`, `TopCategoriesList`, `InsightsList`. Gider tipi için `SegmentedControl` (kâğıt tonu) kullanılmalı.

## 11. Bütçe ekle/düzenle (`src/app/budget-edit.tsx`)
- [UX] Yeni bütçede önizleme kartı kategori seçilmeden "Kategori seç €0,00, %0 kullanıldı" gösteriyor (SS ekranlar-06 sol alt), bilgi değeri yok. Kategori seçilene kadar gizlenmeli.
- [UX] Kaydet ipucusuz pasif (`budget-edit.tsx:175`).
- [Metin] Para birimi çiplerinde "Tümü" yanlış (madde 8'e bakın). Hazır tutarlar her para birimi için sabit 1.000/2.500/5.000/10.000 (`PRESETS`). JPY ve KRW gibi para birimlerinde anlamsız kalıyor.
- [Görsel] Düzenleme modunda "₺7000" binlik ayırıcısız (`AmountInput`), aşağıda ise "₺7.000,00" var (SS ekranlar-06). Hedef düzenlemede de "₺25000" görünüyor (SS ekranlar-07). Girdi alanında binlik ayırıcı tutarsız.
- [Görsel] Önizleme kartı koyu mürekkep zeminde ve "kaldı" lime ile gösteriliyor. Analiz'deki bütçe kartından farklı bir dil kullanıyor.
- Paylaşılan bileşen: `AmountInput`, `ChoicePill`, `OtherCurrencyPicker`, `SubmitButton`, `Button ghostDanger`.

## 12. Hedefler (`(tabs)/goals` + `components/goals/*`)
- [Finans] **"Aylık birikim hedefi ₺41.722 · Hedefi aştı"** (SS ekranlar-07):
  - Gereken tutar yalnızca son tarihi **gelecekte** olan hedeflerden hesaplanıyor. Gecikmiş hedefler (`daysUntilDeadline > 0` koşulu, `lib/goals.ts:353-362`) hesaba katılmıyor. Ekranda "Tatil 162 gün geçti" ve "Vacation 100 gün geçti" varken hero "Hedefi aştı" diyor.
  - "Gerçekleşen" değer, bu ayın tüm gelir − gider netinden geliyor (`computeMonthlyNetSavings`, `lib/analytics.ts:198-214`). Hedeflere gerçekten ayrılan para değil.

  Etiket "Bu ayki net (gelir−gider) vs gereken" netliğinde olmalı. Gecikmiş hedefler ayrı bir uyarıyla gösterilmeli.
- [UX] Aynı bilgi iki kez veriliyor: hero'daki "Aylık birikim hedefi ₺41.722" ve "Birikim önerileri" kartındaki "₺96.835, Bu ay yolundasın, Gereken ₺41.722,22" (SS ekranlar-07). Ayrıca "Tatil" hem öne çıkan koyu kart hem de liste. Kart ve hero yoğunluğu fazla.
- [Görsel] Hero'da para birimi başına iki "Toplam birikim" satırı var (₺ ve €), ikinci satır "€0,00 / €7.500,00 %0". Dev rakamlar birbiriyle yarışıyor. Çok para birimli durumda ana rakam bir tane olmalı.
- [Görsel] Birikim önerileri yatay kaydırma kartları mint/pastel lime zeminde (dekoratif pastel). Sağdaki kart kesik ("₺41.72…").
- [UX] "Tamamlanan 0/3" karosu düşük değerli bir bilgi, hero'da yer kaplıyor.
- [Görsel/Bug] Reklam ve tab bar hedef ızgarasının alt satırını örtüyor (SS ekranlar-07 sol alt: "Vaca…", "€7.500" banner altında).
- [Erişilebilirlik] Halka yüzdeleri `allowFontScaling={false}` (`GoalCard.tsx:148,205`, `GoalsHero.tsx:106`).
- Paylaşılan bileşen: `HeroScreen`, `GoalCard`, `ProgressRing`, `MonthlySavingsGoalCard`, `SavingsInsightsSection`.

## 13. Hedef ekle/düzenle (`src/app/goal-edit.tsx`)
- [Bug] **Son tarihi geçmiş bir hedef düzenlenemiyor.** Şema `targetDate >= today` koşulunu zorunlu tutuyor (`validation.ts:250`). Düzenleme formu mevcut tarihle açılıyor (`goal-edit.tsx:85-93`), `isValid` false oluyor ve Kaydet sessizce pasif kalıyor (`goal-edit.tsx:217`). Hata metni (`goals.errors.targetDateInPast`) ekranda gösterilmiyor. SS ekranlar-07'de "Tatil / Son tarih 30 Haziran 2026 / Kaydet gri". Kullanıcı adı ya da tutarı bile değiştiremez. Öneri: geçmiş tarih yalnızca **değiştirildiğinde** doğrulansın ya da hata alan altında gösterilsin.
- [Metin] Para birimi çiplerinde "Tümü" yanlış (madde 8'e bakın).
- [UX] Kaydet ipucusuz pasif (yeni hedefte ad ve tutar eksik olduğunda).
- [Görsel] Hedef tutarında "₺25000" binlik ayırıcısız (madde 11'e bakın). İkon ızgarasında seçili ikon lime, bu kabul edilebilir.
- Paylaşılan bileşen: `ui/TextInput`, `AmountInput`, `ChoicePill`, `Switch`, `DateRow`.

## 14. Ayarlar (`(tabs)/settings` + `components/settings/*`)
- [Bug] Madde 0'a bakın (e-posta ve mailto).
- [Görsel] Hero'da 84pt lime avatar, 22pt ad, e-posta, "Profili düzenle" hapı ve 2×2 durum karosu var. İlk ekranın tamamı profil ve tercihlerle doluyor, "Yönet" bölümü banner altında kalıyor (SS ekranlar-21). Avatar boyutu düşürülüp karolar tek satıra alınabilir.
- [UX] Hero karolarından üçü (Para birimi, Tema, Dil) sheet açıyor. Dördüncüsü (Hatırlatmalar) başka bir ekrana gidiyor (`settings.tsx:177-184`). Aynı görünümlü karolar farklı davranıyor. Hatırlatmalar karosu hem lime ikon hem yeşil nokta ile "aktif" gösteriliyor (`SettingsHero.tsx:112-130`), bu çift gösterge.
- [Metin] "**Tehlikeli alan**" (`settings.dangerZone`) çeviri kokuyor (Danger zone). Tek satır olduğu için başlık hiç gerekmeyebilir. Ya kaldırılsın ya da "Hesap" bölüm başlığı altında kırmızı "Hesabı sil" satırı olarak dursun.
- [Görsel] "Çıkış yap" tam genişlikte, 56pt, coral zeminli bir hap (`settings.tsx:381-397`). "Hesabı sil"den daha baskın görünüyor. Çıkış nötr bir `SettingsRow` olabilir.
- [Görsel] "MoneyPad Premium" satırında lime ikon, ManageGrid'de lime/sky/green tonlu ikonlar var (`settings.tsx:197-260`). Renkler anlamsal değil, dekoratif.
- [UX] Biyometri satırı `hint` ile "PIN yerine hızlı açılış" diyor. Güvenlik bölümü 4 satır + açıklamalar, uygun.
- [Metin] `settings.languageEn` = "İngilizce" artık kullanılmıyor (diller kendi adlarıyla gösteriliyor), temizlenebilir. "Sürüm 1.1.0" satırı uygun.
- [Erişilebilirlik] Hero başlığında ve avatar harfinde `allowFontScaling={false}` (`SettingsHero.tsx:46,59`). "Profili düzenle" hapının hitSlop'u 4, yüksekliği 40.
- Paylaşılan bileşen: `SettingsSection/Row/Toggle`, `ManageGrid`, `PreferencePicker`, `CurrencyPicker`. Çıkış için `SettingsRow` önerilir.

## 15. Profili düzenle (`src/app/profile-edit.tsx`)
- [Bug] Salt-okunur e-posta bir EditText (madde 0'a bakın).
- [Bug, küçük] Profil yüklenmemişse e-posta boş görünüyor: `profile?.email ?? ''` (`profile-edit.tsx:46`). Ayarlar ise `profile?.email || authEmail` geri dönüşünü kullanıyor (`settings.tsx:78`). Tutarsız.
- [Metin] Etiket "Tam ad", placeholder "İsmin (opsiyonel)". Etiket "Ad soyad" ya da "Adın" olmalı. "opsiyonel" yerine "isteğe bağlı" kullanılmalı.
- [Görsel] Avatar 96pt koyu zemin + lime harf. Ayarlar hero'sundaki avatar ise lime zemin + koyu harf. İki ekran ters renklerde (SS ekranlar-08).
- [Erişilebilirlik] Avatar harfinde `allowFontScaling={false}` (`:80`), dekoratif olduğu için sorun değil.

## 16. Hatırlatmalar (`src/app/reminders.tsx`)
- [Metin] Alt başlık 3 satır ("Sana günde iki kez, uygulamana dönüp harcamalarını kaydetmen için hatırlatma gönderiyoruz."). Toggle ipucu "İstediğin zaman buradan kapatabilirsin." ise gereksiz. Saatler (10:00 ve 20:00) `settings.dailyExpenseRemindersHint` içinde var ama bu ekranda gösterilmiyor. Öneri: alt başlık kaldırılsın, toggle ipucu "Her gün 10:00 ve 20:00" olsun.
- [UX] Ödeme hatırlatıcıları Premium. Bölüm başlığına "· Premium" ekleniyor (`reminders.tsx:95-99`) ama toggle'larda kilit yok, dokununca paywall açılıyor.
- [Görsel] Günlük hatırlatma satırında lime ikon zemini (`tone='lime'`) dekoratif.
- Paylaşılan bileşen: `ScreenHeader`, `SettingsSection`, `SettingsToggle`. Doğru.

## 17. Premium (`src/app/premium.tsx`)
- [Görsel/UX] Hero'daki üç vurgu karosundan ilki ("Finansal takvim") lime zeminli (`premium.tsx:209-235`, `lead = i === 0`). **Seçili ya da tıklanabilir bir plan gibi** görünüyor ama düz bir View. Üç karo da aynı tonda olmalı.
- [UX] Aynı özellikler önce hero karolarında, sonra gruplu listede tekrar ediliyor (Finansal takvim, Fişten ekle, Net varlık).
- [Metin] Başlık "Paranı planla, hızlı kaydet, net gör." ile grup adları ("Planla", "Hızlı kaydet", "Net gör") birebir aynı. Alt başlık ("Planlama, hızlı kayıt ve gelişmiş görünüm araçları. Reklamsız.") başlığı üçüncü kez tekrar ediyor.
- [Metin] Açıklama metinleri (deneme ve otomatik yenileme) mağaza kurallarıyla uyumlu ve net.
- Paylaşılan bileşen: `HeroScreen` deseni ve `ListGroup`.

## 18. Gizlilik / Koşullar (`privacy.tsx`, `terms.tsx` → `components/legal/LegalScreen.tsx`)
- [Metin] "Yürürlük tarihi: 2026-12-09" ISO biçiminde gösteriliyor (`LegalScreen.tsx:10,34`). `formatAbsoluteDate` ile "9 Aralık 2026" olmalı.
- [Görsel] Büyük başlık + geri düğmesi + uzun metin, okunabilir (SS ekranlar-10). Sorun yok.
- [Metin] Gizlilik metninde "GÖNDERİLMEZ" büyük harfle yazılmış (SS), bağırıyor gibi duruyor.

## 19. Hesabı sil (`src/app/delete-account.tsx`)
- [Metin] Hitap karışık: başlık "Hesabını silmek üzeresin" ("sen") ama "Devam etmek için aşağıya SİL **yazın**" ve "lütfen tekrar giriş **yapın**" ("siz").
- [Metin/UX] Uyarı maddeleri yalnızca işlemler, bütçeler ve abonelikleri sayıyor. Hesaplar, hedefler, borçlar ve kategoriler de siliniyor ama anılmıyor.
- [Metin/Finans] "Tüm aboneliklerin silinecek" ifadesi, kullanıcının **mağazadaki Premium aboneliğinin** de iptal edileceği gibi anlaşılabilir. Hesap silmek store aboneliğini iptal etmiyor. Bunun açıkça yazılması ve "Aboneliği yönet" bağlantısı verilmesi gerekir.
- [Metin] Google'a özel madde (`warningPoints.4`) e-posta ve Apple kullanıcılarına da gösteriliyor (`delete-account.tsx:35`, koşulsuz).
- [Görsel] Pastel kırmızı uyarı kutusu ve pastel kırmızı pasif düğme (SS ekranlar-10), sade. Uygun.
- [UX] Onay kelimesi doğru girilmeden düğme pasif ama ipucu etiket olarak verilmiş, sorun yok. Çevrimdışı ipucu var, iyi.

---

## Ortak / çapraz bulgular
- [UX] **Pasif kaydet + ipucu yok** deseni quick-add, transaction-edit, transfer-edit, budget-edit, goal-edit ve register'da tekrarlıyor. `SubmitButton`'a `disabledReason?: string` eklenip düğmenin altında ya da basılınca gösterilmesi tek noktadan çözer.
- [Görsel] Koyu temada pasif `SubmitButton` zeytin rengine dönüyor (`SubmitButton.tsx:29,57`). Pasif durum için ayrı bir nötr renk (`surfaceContainerHigh` + `outline` metin) kullanılmalı.
- [Görsel] Dekoratif tutamaçlar `HeroScreen.tsx:53`, `SheetScreen.tsx:49` ve `PreferencePicker.tsx:69` içinde. Android'de hiçbiri sürüklenemiyor.
- [Görsel/Bug] Reklam bandı ve yüzen tab bar ana sayfa, analiz, hedefler ve ayarlarda içeriğin son öğelerini örtüyor. `AdBannerDock` yüksekliği ölçülüp `HeroScreen` alt padding'ine eklenmeli.
- [Metin] `currencies.other` = "Tümü" / "All": "diğer para birimleri" düğmesi "Tümü" diye etiketlenmiş ve kapsam seçicideki "Tümü" (kurla çevrili toplam) ile çakışıyor.
- [Metin] Seed kategori "Freelance" TR ve EN'de aynı. TR için "Serbest iş" düşünülebilir (mevcut kayıtlar `name` anahtarıyla bağlı olduğundan yalnızca locale değişir).
- [Erişilebilirlik] `ui/TextInput.tsx:105` şifre göz düğmesi etiketi İngilizce ve sabit.
- [Metin, geliştirme] SS ekranlar-04'teki "Refreshing..." şeridi Expo dev client'ın Fast Refresh bandı, uygulama metni değil. Mağaza görüntülerine girmemeli.
