# MoneyPad: Tasarım Sistemi Denetimi (1/…)

Kapsam: `src/theme`, `src/components`, `src/app` (Expo SDK 54, RN 0.81.5). Salt okuma yapıldı; repoda dosya değiştirilmedi, build alınmadı, cihaza ya da Metro'ya dokunulmadı. Sayımlar `rg` ile yapıldı; `src/theme/**`, `iconPaths.ts`, `brandPaths.ts` ve (renk sayımında) HTML/PDF şablonu üreten `src/lib/export.ts` hariç tutuldu. Satır numaraları denetim anındaki `chore/build-fix-optimize` (3b641ff) dalına aittir.

Korunacak marka yönü: siyah ve lime vurgu, Geist, açık/koyu tema, lime "+" butonlu siyah hap alt menü.

---

## 1. Tokenlar

### 1.1 Mevcut yapı
- `src/theme/tokens.ts:7-88` `lightColors`, `:93-162` `darkColors`. Şema Material 3'ten alınmış: surface×13, primary/secondary/tertiary/error aileleri ve "Fixed" varyantları. Bunlara ek olarak özel `hero*`, `nav*`, `accent`, `offWhite` var.
- `src/theme/tones.ts`: ikinci ve paralel bir renk sistemi (`getTone`: neutral/lime/green/coral/sky). Değerler hex olarak tema dışında tanımlı (`:13-16`, `:45-50`).
- Tipografi `tokens.ts:164-178`: 11 stil (headlineXl/XlMobile/Lg/Md/Sm, bodyLg/Md, titleSm, labelMd, caption, labelSm). Hepsi Geist 400/500/600.
- Spacing `tokens.ts:182-198`: 4/8/12/16/24/32/40/48 ve semantik takma adlar (`base`, `containerMargin`=24, `gutter`, `stackSm/Md/Lg`).
- Radii `tokens.ts:200-207`: 4/8/12/16/24/9999.
- Gölge `tokens.ts:209-218`: yalnızca `floating`. Ayrıca `SCRIM` (`:221`).
- Erişim: `ThemeProvider.tsx:109-135` (`useMemo` ile colors/typography/spacing/radii/shadows), `useTheme.ts`. Sistem temasını takip etme kaldırılmış (`ThemeProvider.tsx:113`: `resolved = mode`).

### 1.2 Eksikler
| # | Bulgu | Kanıt | Öneri |
|---|---|---|---|
| T1 | `disabled` tokenı yok. Devre dışı görünüm dosyadan dosyaya 0.35 / 0.4 / 0.45 / 0.5 opaklıkla çiziliyor. | `IconButton.tsx:54` 0.35, `account-edit.tsx:429` 0.35, `Switch.tsx:45` 0.4, `Button.tsx:134` 0.45, `goal-edit.tsx:615` 0.45, `AppleSignInButton.tsx:54` 0.5, `Chip.tsx:51` 0.5 | `state.disabledOpacity` ve `state.pressedOpacity` tokenları ekle (pressed şu an 0.6–0.88 arasında 6 farklı değer alıyor). |
| T2 | Semantik `positive` / `negative` / `warning` / `info` yok. Gelir `secondary`, gider `tertiary` adını taşıyor. | `tokens.ts:48` "secondary (gelir)", `:58` "tertiary (gider)" | `income`, `expense`, `positive`, `negative`, `warning` ve `on*`/`*Container` çiftlerini ekle; `secondary`/`tertiary` geriye uyumluluk için takma ad olarak kalsın. |
| T3 | Koyu zemin ("ink/hero") üstü gelir/gider renkleri token değil; 8 dosyada sabit olarak kopyalanmış. | `HeroStatTile.tsx:8-9`, `GoalsHero.tsx:19`, `MonthlySavingsGoalCard.tsx:21-22`, `SubscriptionSummaryCard.tsx:13-14`, `GoalCard.tsx:16`, `recurring-rules.tsx:36-37`, `budget-edit.tsx:36`, `SettingsHero.tsx:152`, `InkPinShell.tsx:13` | `onHeroPositive` / `onHeroNegative` tokenları. |
| T4 | Aynı kırmızının 5 farklı tonu var: light `error #c4302b` ile `tertiary #c93a30`; dark `error #ff8a80`, `tertiary #ff7a6e`, ON_INK `#FF8A7E`, `tones DARK_RED #FF8A7E`, `TotalBalanceCard rgba(255,122,110)`. | `tokens.ts:59,69,137,146`; `tones.ts:48`; `TotalBalanceCard.tsx:50`; `Toast.tsx:41` `#ff8a80` | Tek `negative` skalası, ondan da `error` türet. |
| T5 | Pastel tint'ler (mint, açık lime, açık kırmızı) tema dışında, `tones.ts` içinde hex/rgba olarak duruyor ve tema tokenlarıyla çakışıyor: `LIGHT_GREEN.bg #E3F3E9` ile `secondaryContainer #ddf3e4`, `LIGHT_LIME_SOFT.bg #F4FAD9` ile `primaryContainer #e6f7b0`. | `tones.ts:45-50`; `tokens.ts:36,51` | Tint'leri `colors` altına taşı (`positiveContainer`, `accentContainerSoft`); `getTone` yalnızca bunlara başvursun. |
| T6 | Satır içi rgba tint'ler. | `analytics.tsx:183` `rgba(91,214,139,0.14)` / `rgba(255,138,126,0.14)`; `TotalBalanceCard.tsx:50` | T5'teki container tokenlarına bağla. |
| T7 | Grafik paleti `tones.ts:19-20` içinde ayrı hex dizileri olarak duruyor. | `tones.ts:19-20` | `colors.chart[0..7]` olarak tema içine al. |
| T8 | Gölge tek seviyeli (`floating`). Kart/sheet yükselti dili yok. | `tokens.ts:209-218` | `elevation.none/raised/floating` tanımla (marka "düz" kalacaksa bunu belgeye yaz). |
| T9 | Ölçek dışı radius'lar baskın: 20 (31×) ve 18 (20×) en çok kullanılan değerler, ama tokenlarda yoklar. Toplam 27 farklı literal değer var. | `rg borderRadius` sayımı; `PaperGroup.tsx:29` 18; `HeroScreen.tsx:9` 28 | `radii` ölçeğini gerçek kullanıma göre yeniden kur (ör. 8/12/16/20/28/full) ve `card`, `field`, `sheet`, `pill` semantik adlarını ekle. |
| T10 | Ölçek dışı spacing'ler çok sık: 10 (80×), 14 (71×), 2 (65×), 6 (51×), 20 (32×), 22 (17×), 18 (15×). `containerMargin`=24 yalnızca 3 kez kullanılıyor; sayfa kenarı fiilen 16 (içerik) ve 20 (başlık/sheet). | `ScreenHeader.tsx:63` (`containerMargin - 4`), `HeroScreen.tsx:71,80` (20/16), `SheetScreen.tsx:113,120,129` (20), `transactions.tsx` `PAGE_X = 16` | `pageX`, `sheetX`, `sectionGap`, `rowGap` semantik tokenları; 10/14 değerleri için karar ver (ölçeğe ekle ya da kaldır). |
| T11 | Tutar (display) tipografisi yok. Büyük tutarlar 26–40 pt arasında elle boyutlanıyor. | `AmountText.tsx:68-74` (size prop), `index.tsx` bigNumber; fontSize 32/34/38/40 literal | `amountXl/Lg/Md` stillerini tabular-nums ile birlikte token yap. |

### 1.3 Yanıltıcı ya da ölü token adları
| # | Bulgu | Kanıt | Öneri |
|---|---|---|---|
| N1 | `primary` koyu temada beyaz (`#f2f3f5`). Bu yüzden ana butonlar dark'ta özel olarak `accent`'e çevriliyor; aynı kural en az 3 yerde tekrar ediyor. | `tokens.ts:115`; `Button.tsx:46`; `SubmitButton.tsx:29`; `SegmentedControl.tsx:44` | `actionPrimary` / `onActionPrimary` tokenı ekle (light: ink, dark: lime); bileşenlerdeki dallanmayı kaldır. |
| N2 | `tones.ts` içindeki `sky` aslında "yumuşak lime". `teal`, `violet`, `amber` adları sessizce `neutral`a düşüyor; kullanıldıkları yerde okuyan kişiyi yanıltıyor. | `tones.ts:44,56-61`; `accounts.tsx:128,134` (teal/violet), `planning.tsx:182` (amber), `accountMeta.ts:9` (violet) | `ToneName`'i `neutral / accent / accentSoft / positive / negative` ile sınırla. |
| N3 | `tones.ts` başlığı "kategori … nötr karo" diyor, ama gider kategorileri `sky` (açık lime), gelir kategorileri `green` (mint) zeminle çiziliyor. | `tones.ts:3-8` ile `TransactionItem.tsx:81`, `categories.tsx:179`, `CategoryEditModal.tsx:254` | Yorumu ya da davranışı tek karara bağla (bkz. 4. bölüm). |
| N4 | `Button` `danger` varyantı `tertiary` (gider rengi) kullanıyor, `error` kullanmıyor. | `Button.tsx:49,51` | `danger` → `colors.error`. |
| N5 | 22 renk tokenı hiç kullanılmıyor: surfaceDim, surfaceBright, surfaceVariant, surfaceTint, inverseSurface, inverseOnSurface, onBackground, inversePrimary, primaryFixed, primaryFixedDim, onPrimaryFixed, secondaryContainer, onSecondaryContainer, secondaryFixed, secondaryFixedDim, onSecondaryFixed, onSecondaryFixedVariant, tertiaryFixed, tertiaryFixedDim, onTertiaryFixed, onTertiaryFixedVariant, onError. | `rg colors.<key>` sayımı = 0 | Kullanılmayanları sil ya da `@deprecated` işaretle; M3 "Fixed" ailesini kaldır. |
| N6 | `surface` ile `background` aynı değer (`#f2f3f5`). Kartların "beyaz"ı `surfaceContainerLowest`; `fill="white"` / `surface="white"` prop adları da renk adı taşıyor. | `tokens.ts:9-13`; `ListGroup.tsx:22`, `TextInput.tsx:32`, `BrandTile.tsx:35` | `bgPage`, `bgCard`, `bgSheet`, `bgField` gibi rol adları kullan. |
| N7 | `offWhite`, `hero`, `onHero` iki temada neredeyse aynı. Hero her temada koyu kalıyor (bu bilinçli bir karar), ama `onHeroVariant` iki temada birebir aynı. | `tokens.ts:75-78,151-154` | Hero için ayrı, tema bağımsız bir `inkSurface` paleti tanımla. |
| N8 | Tipografi tokenları az kullanılıyor: `headlineXl`=0, `headlineLg`=0, `titleSm`=2, `caption`=1 kullanım. Buna karşılık literal `fontSize: 15` 48×, `fontSize: 13` 41×. `Text.tsx:17` "Hiçbir komponent doğrudan fontFamily yazmasın" diyor, ama literal `fontFamily` 166 kez geçiyor. | `Text.tsx:16-18`; `rg` sayımı | Ölçeği gerçek kullanıma göre düzenle (16/600 buton etiketi gibi eksik stilleri ekle) ve ESLint kuralıyla literal font değerlerini yasakla. |
| N9 | Widget paleti tokenların elle kopyası. | `widgets/SummaryWidget.tsx:19-32` | `tokens.ts`'den import et. |

---

## 2. Sabit (hardcoded) stiller

### 2.1 Toplamlar (`src`, tema hariç)
- hex/rgba eşleşmesi: **110** (export.ts hariç; bunların yaklaşık 25'i yalnızca yorum satırında, bkz. `quick-add.tsx:76`, `ListGroup.tsx:19-20`). `'white'`/`'black'`/`#fff`/`#000` literal: 17 (çoğu prop değeri ya da `'transparent'`).
- `fontSize: <sayı>` **191**, `fontWeight` **159**, `fontFamily` **166**, `lineHeight` **145**, `letterSpacing` **34**.
- padding/margin/gap literal **496** (`spacing.*` kullanımı 454; oran yaklaşık yarı yarıya).
- `borderRadius: <sayı>` **135** (`radii.*` 94).
- fontSize dağılımı: 15(48) 13(41) 16(30) 14(25) 17(13) 12(9) 22(4) 34/24(3) 11(3) 32/26/19(2) 40/38/30/21/20(1). 16, 19, 21, 26, 30, 32 ve 38 ölçekte yok.

### 2.2 En çok literal stil içeren 25 dosya
(fontSize + fontWeight + fontFamily + lineHeight + letterSpacing + padding/margin/gap + borderRadius + hex/rgba toplamı)

| # | Dosya | Sayı | Not |
|---|---|---|---|
| 1 | `src/components/auth/AuthShell.tsx` | 54 | Kendi input, checkbox ve banner'ını içeriyor; `#F4FAD9` (`:127`) |
| 2 | `src/components/settings/SettingsHero.tsx` | 43 | `ON_INK_POSITIVE` (`:152`) |
| 3 | `src/components/goals/GoalCard.tsx` | 43 | Satır içi typography objeleri (`:365-366`) |
| 4 | `src/components/analytics/TopCategoriesList.tsx` | 42 | |
| 5 | `src/components/goals/GoalsHero.tsx` | 40 | `ON_INK_INCOME` (`:19`) |
| 6 | `src/app/premium.tsx` | 33 | |
| 7 | `src/app/index.tsx` | 31 | Karşılama ekranı (dekoratif büyük rakamlar) |
| 8 | `src/components/screens/InkPinShell.tsx` | 28 | `INK_ERROR` (`:13`) |
| 9 | `src/components/insights/InsightCard.tsx` | 28 | |
| 10 | `src/app/recurring-rules.tsx` | 28 | `ON_INK_*` (`:36-37`) |
| 11 | `src/app/(tabs)/analytics.tsx` | 27 | rgba tint (`:183`) |
| 12 | `src/app/budget-edit.tsx` | 24 | `ON_INK_EXPENSE` (`:36`) |
| 13 | `src/app/(tabs)/dashboard.tsx` | 23 | HeroScreen'in kopyası (bkz. 5. bölüm) |
| 14 | `src/widgets/SummaryWidget.tsx` | 22 | Token kopyası (`:19-32`) |
| 15 | `src/components/settings/ManageGrid.tsx` | 22 | |
| 16 | `src/components/goals/GoalList.tsx` | 21 | |
| 17 | `src/components/analytics/BudgetTile.tsx` | 21 | |
| 18 | `src/components/dashboard/CategoryBreakdown.tsx` | 19 | |
| 19 | `src/components/goals/MonthlySavingsGoalCard.tsx` | 18 | `ON_INK_*` (`:21-22`) |
| 20 | `src/app/transactions.tsx` | 18 | Yerel `FilterChip` |
| 21 | `src/components/ui/ListGroup.tsx` | 17 | Paylaşılan bileşen olmasına rağmen |
| 22 | `src/components/quick-add/CategoryEditModal.tsx` | 17 | `#5B5E66` (`:77`), `#FFFFFF`/`#17181B` (`:404,410`) |
| 23 | `src/components/analytics/BudgetList.tsx` | 17 | |
| 24 | `src/components/settings/PreferencePicker.tsx` | 16 | |
| 25 | `src/components/goals/SavingsInsightsSection.tsx` | 16 | |

Diğer kayda değer sabit renkler:
- `Icon.tsx:19`: varsayılan renk `'#000000'`. Renk verilmezse dark temada görünmez olur. Öneri: varsayılanı `colors.onSurface` yap.
- `Toast.tsx:41`: `'#ff8a80'`.
- `lib/transactions.ts:212,223`: `#494454`, eski paletten kalma kategori rengi.
- `ServiceIconPicker.tsx:19-26` ile `BrandTile.tsx:12-22`: marka renkleri iki yerde ve farklı değerlerle tanımlı (iCloud `#3478F6` / `#3693F3`, Amazon `#FF9900` / `#E88B00`). Öneri: tek `brandColors` haritası.
- Google logosu renkleri (`AuthShell.tsx:314-326`) marka gereği sabit kalmalı; sorun değil.

---

## 3. Paylaşılan bileşenler ve tekrarlar

### 3.1 `src/components/ui` envanteri (kısa)
AmountText (biçimli tutar, tabular, ondalık soluk) · BrandTile (servis karosu) · Button (primary/secondary/outline/danger/ghost/ghostDanger) · CategoryIcon (tonlu daire/kare ikon karosu) · Checkbox · Chip (seçili lime hap) · DonutChart · EmptyState · ErrorBoundary · ErrorText · HeroScreen (koyu hero ve tutamaklı kâğıt sayfa iskeleti) · Icon (Lucide SvgXml) · IconButton (yuvarlak ikon butonu, 44pt hitSlop) · ListGroup + SectionTitle · Logo · OfflineBanner · PinDots · PinKeypad · PlatformDatePicker · Screen (SafeArea, maxWidth 600) · ScreenHeader (geri butonu ve büyük başlık) · SegmentedControl (kayan lime hap, hero/ink tonları) · SheetScreen (modal iskeleti, yapışkan footer) · Spinner · Switch · SyncStatusIndicator · Text (variant + renk anahtarı) · TextInput (54pt kâğıt alan) · Toast.

### 3.2 Tekrar grupları
| Grup | Dosyalar | Önerilen tek bileşen |
|---|---|---|
| **Seçim hapları (pill/chip)** | `ui/Chip.tsx` (8 dosyada kullanılıyor); yerel `Pill` `account-edit.tsx:369`; `ChoicePill` `budget-edit.tsx:323` ve `goal-edit.tsx:457` (birebir aynı); `HeroPill` `goal-edit.tsx:421`; `Pill` `RecurringConfig.tsx:214`; `FilterChip` `transactions.tsx:360` (Chip'in kopyası ve chevron); `HeroCurrencyPills.tsx`; `HeroExpenseTypePills.tsx`. Erişilebilirlik rolleri tutarsız: `radio` (account-edit, goal-edit), `button`+`selected` (Chip, RecurringConfig), `tab` (Hero*). Yükseklikler 26/28/36/38. | `ui/Chip`'i genişlet: `variant: outline \| filled \| hero`, `size: sm \| md`, `trailingIcon`, `role: radio \| checkbox \| button`. Yerel kopyaları sil. |
| **Segmented kontroller** | `ui/SegmentedControl.tsx` (9 kullanım), `quick-add/KindToggle.tsx:60` (`SlidingKindToggle`, ikinci kayan implementasyon), `HeroExpenseTypePills.tsx`, `HeroCurrencyPills.tsx` | `SegmentedControl` (`tone="hero"`, `size="sm"`). KindToggle bunun bir sarmalayıcısı olsun. |
| **Para birimi seçiciler** | Form hap satırı (`currencyChoices().map`) 6 yerde ayrı ayrı yazılmış: `account-edit.tsx:262` (Pill), `budget-edit.tsx:244` (ChoicePill), `goal-edit.tsx:295` (ChoicePill), `debt-edit.tsx:264` (Chip), `subscription-edit.tsx:405` (Chip), `quick-add/CurrencyRow.tsx:48` (Chip). Ayrıca `CurrencyChip.tsx` (PreferencePicker açar), `forms/CurrencyPicker.tsx` (aranabilir modal), `OtherCurrencyPicker.tsx` (sarmalayıcı), görünüm kapsamı için `CurrencyScopeSelector.tsx` (açık zemin), `HeroCurrencyPills.tsx` (koyu zemin), `transactions.tsx:165` (kendi seçenek listesi), `planning.tsx:75` / `net-worth.tsx:114` / `summary.tsx:133` (Chip map). | (a) Form için `CurrencyField` (`CurrencyRow` temel alınarak: haplar, "Diğer" ve `CurrencyPicker`). (b) Görünüm kapsamı için `CurrencyScopeSelector` (`tone` ile hero/açık). |
| **Gruplu satır kapsayıcı** | `forms/PaperGroup.tsx`, `quick-add.tsx:745` (birebir kopya, import edilmiyor), `transfer-edit.tsx:323` `Group` (birebir kopya), `ui/ListGroup.tsx` `fill="paper"` (aynı işlev) | `ListGroup` (`fill="paper"`). PaperGroup ve Group silinsin. |
| **Liste satırları** | `SettingsRow`, `planning/NavRow`, `planning/ValueRow`, `forms/PickerRow`, `accounts/AccountRow`, `OptionalAccountRow`, `quick-add/DateRow`, `InstallmentCountRow`, `SheetDateRow` (`goal-edit.tsx:506` ve `subscription-edit.tsx:639`, birebir aynı), `ToggleRow` (`subscription-edit.tsx:617`) ile `DeadlineToggleRow` (`goal-edit.tsx:484`) (yalnızca ikon farklı), `SettingsToggle`, `RecurringToggle`, `summary.tsx:293 Row`, `GoalContributionHistory.tsx:68 Row`, `categories.tsx:153 CategoryRow`, `accounts.tsx:180 AccountListItem`, `debts.tsx:176 DebtRow`, `account-detail.tsx:285/337` | Tek `ListRow` primitive'i: `leading` (ikon/karo/avatar), `title`, `subtitle`, `trailing` (value / chevron / switch / check), `density`. Alan satırları için `FieldRow` (Date/Picker/Toggle). |
| **Sheet/modal başlığı ve kabuğu** | `ui/SheetScreen.tsx:49-68`; `CategoryEditModal.tsx:231` ve `RecurringRuleEditModal.tsx:181,319` (yorumda "SheetScreen ile aynı" yazıyor); `PreferencePicker.tsx:69`; `CurrencyPicker.tsx:110`; `CustomRangePickerModal.tsx:57`; `PlatformDatePicker.tsx:91`. Yani 7 ayrı tutamak+başlık+kapat implementasyonu var ve tutamak rengi 4 farklı token kullanıyor (`outlineVariant`, `surfaceContainerHighest`, `surfaceContainerHigh`, `surfaceContainer…`). | `BottomSheet` (RN `Modal` için) ve `SheetHeader` bileşenleri; `SheetScreen` header'ı da bunu kullansın. |
| **Butonlar** | `ui/Button`, `quick-add/SubmitButton` (Button primary ile aynı: 56pt, dark'ta lime), `InkPinShell.tsx:178 InkButton` ve `:218 InkTextButton`, `index.tsx:324 HeroButton`, `goal-edit.tsx:421 HeroPill`, `SmartEntryRow.tsx:115 RoundAction`, `AuthShell.tsx:337 GoogleButton`, `AuthLink` | `Button` (`variant` + `tone: default \| ink`, `size`). SubmitButton, Button'ın `size="lg"` sarmalayıcısına dönüşsün. |
| **Metin alanları** | `ui/TextInput`, `AuthShell.tsx:159 AuthTextInput` (aynı spesifikasyon: 54pt, r16, kâğıt dolgu), `NoteInput`, `CurrencyPicker` arama alanı | `ui/TextInput` (göz ikonu ve hint zaten var). AuthTextInput silinsin. |
| **Checkbox** | `ui/Checkbox` (yalnızca `import.tsx`), `AuthShell.tsx:212 ConsentCheckbox` | `ui/Checkbox` ve etiket slotu. |
| **Boş durumlar** | `ui/EmptyState` (7 kullanım), `dashboard.tsx:244 DashboardEmptyState`, `categories.tsx:125 EmptyCustom`, `GoalList.tsx:115 GoalsEmptyState`, `PremiumGate.tsx:28 PremiumLockedPanel` | `EmptyState` (`icon`, `tone`, `title`, `body`, `action`, `pressable`). |
| **İkon seçici ızgaraları** | `account-edit.tsx:343` (CategoryIcon ile), `CategoryEditModal.tsx:273` (satır içi karo), `GoalIconPicker.tsx:53` (satır içi kare), `ServiceIconPicker.tsx:66` (ink çerçeve). Seçim görseli 3 farklı biçimde. | `IconPickerGrid` (nötr karo, seçili = lime dolgu ve onay; tek stil). |
| **Tutar gösterimi** | `ui/AmountText` (20+ dosya). Bunun yanında `formatMoney`/`formatAmount` 21 dosyada doğrudan `Text` içinde kullanılıyor (`summary.tsx` 4, `accounts.tsx` 4, `GoalCard.tsx` 3…); `HeroStatTile`, `NetSavingsCard.tsx:42` ve `index.tsx` kendi büyük rakamlarını çiziyor. | `AmountText` (`size` tokenları ve `tone: positive \| negative \| onHero`). |
| **Sayfa iskeleti** | `HeroScreen` (analytics/goals/settings) ve `dashboard.tsx:99-237` (aynı hero+sheet+grabber+statusStrip yapısı elle yeniden yazılmış) | Dashboard `HeroScreen`'e taşınsın. |
| **Reklam yerleşimi** | `AdBannerDock` (goals/settings) ile `dashboard.tsx:236` ve `analytics.tsx:255` (aynı `bottom: insets.bottom + 80` mantığı kopyalanmış) | `AdBannerDock` kullanılsın (bkz. 5. bölüm). |

---

## 4. İkonlar

### 4.1 Render zinciri
- `ui/Icon.tsx:19-26`: Lucide yolları `SvgXml` ile çiziliyor. Varsayılanlar: `size 24`, `strokeWidth 1.9`, `color '#000000'`.
- `ui/CategoryIcon.tsx:23-53`: zemin `tone ? getTone(tone) : toneForColor(color)`. `toneForColor` her zaman `neutral` döndürüyor (`tones.ts:64-66`), yani DB'deki kategori rengi ekrana yansımıyor. `selected` olduğunda zemin `colors.accent`, ikon `onAccent` oluyor. İkon boyutu `size*0.46`, stroke 2.
- Pastel daire zeminler `tones.ts`'den geliyor: `sky` = `#F4FAD9` (açık lime) / `rgba(201,242,74,.14)`, `green` = `#E3F3E9` (mint) / `rgba(91,214,139,.16)`, `coral` = `#FBE3E0`, `lime` = **dolu `#C9F24A`**.
  - Gider kategorileri açık lime: `TransactionItem.tsx:81`, `categories.tsx:179`, `CategoryEditModal.tsx:254`.
  - Gelir kategorileri mint: aynı satırlar.
  - Hesaplar `ACCOUNT_TYPE_META` üzerinden: cash=`lime` (dolu!), bank=`sky`, savings=`green`, credit_card=`violet` (→ neutral). Kaynak `accountMeta.ts:6-11`; kullanım `accounts.tsx:220`, `summary.tsx:250`, `account-detail.tsx:151`.
  - Seçim değil, "açık" anlamında lime: `settings.tsx:317` (kilit açıksa), `reminders.tsx:86,103,111,119`; dekoratif "+": `categories.tsx:139`, `planning.tsx:142`, `BudgetList.tsx:61,92` (`selected` prop'u "seçili" anlamında değil, vurgu için), `TopCategoriesList.tsx:54`.

### 4.2 Hata: account-edit'te tüm ikonlar seçili görünüyor
- `src/app/account-edit.tsx:354-358`: her ızgara hücresi `<CategoryIcon tone={ACCOUNT_TYPE_META[type].tone} selected={selected} />` ile çiziliyor.
- Tür `cash` iken `tone='lime'` (`accountMeta.ts:7`) geliyor ve `getTone('lime')` zemini `#C9F24A` döndürüyor (`tones.ts:14,57`). Bu, `selected` zemini olan `colors.accent` (`#c9f24a`) ile aynı renk. Sonuç: 12 ikonun hepsi dolu lime görünüyor ve seçili olan ayırt edilemiyor.
- Tür `bank` iken (`sky`) hepsi açık lime, `savings` iken (`green`) hepsi mint oluyor. Seçili hücre lime, ama açık lime üzerinde kontrast farkı zayıf kalıyor.
- Aynı `lime` tonu hesap listesinde de nakit hesaplarını "seçili" gibi gösteriyor: `accounts.tsx:220`.
- Ek a11y sorunu: `accessibilityLabel={icon}` (`account-edit.tsx:349`) ham İngilizce anahtar okutuyor ("piggy-bank"). `CategoryEditModal.tsx:279`'da da aynı durum var.
- **Öneri:** Izgara hücreleri her zaman `tone="neutral"` kullansın. `ACCOUNT_TYPE_META.tone` kaldırılsın ya da `neutral` yapılsın. "Seçili" görseli yalnızca `selected` prop'una ait olsun; lime ton seçim dışında hiçbir yerde kullanılmasın. İkon etiketleri i18n'den gelsin.

### 4.3 Seçili durum çizimi tutarsız
- Lime dolu karo: `CategoryIcon selected`, `CategoryPicker.tsx:83-90`, `CategoryEditModal.tsx:284`, `GoalIconPicker.tsx:67`.
- Ink çerçeve: `ServiceIconPicker.tsx:85-87` (`borderColor: colors.onSurface`).
- Ink çerçeve (export formatı): `export.tsx:423`.
- Açık lime satır zemini ve onay: `PreferencePicker.tsx:46`, `CurrencyPicker.tsx:65` (`getTone('sky').bg`).
- Öneri: seçim için tek kural belirle (örneğin lime dolgu + onay rozeti) ve listelerde açık-lime satır zeminini `accentContainerSoft` tokenına bağla.

### 4.4 Boyut ve stroke dağınıklığı
- `strokeWidth` için 11 farklı değer var: 1.9 (50×), 2 (34), 2.2 (12), 3 (7), 2.6 (7), 2.5 (5), 2.8, 2.4, 1.8, 1.6, 1. Bileşen varsayılanları da farklı: Icon 1.9, CategoryIcon/IconButton/Chip/tab 2.
- `Icon size` 11'den 60'a kadar yaklaşık 25 farklı değer alıyor (11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 24, 26, 28, 30…). Karo boyutları 34/36/40/44/48/52/56.
- Öneri: ikon ölçeği `xs 12 / sm 16 / md 20 / lg 24`, stroke `1.75 (normal) / 2.25 (vurgu)`; karo ölçeği `sm 32 / md 40 / lg 48 / xl 56`.

---

## 5. Yerleşim (layout)

### 5.1 Alt menü (yüzen hap)
- `CustomTabBar.tsx:29-31,86-121`: slot 48, pad 6 ve gap 6; hap yüksekliği 60. `position:absolute; bottom:0` ve `paddingBottom: insets.bottom + 12`. Görsel üst kenarı yaklaşık `insets.bottom + 72`.
- "+" lime (`:106`), aktif gösterge `navActive` (`:94`); etiketler yalnızca a11y'da var (`:70`). Hap `borderRadius: 999` sabit (`:138`, token değil). Marka yönüyle uyumlu.

### 5.2 AdMob banner ve alan ayırma
- `AdBanner.tsx:34-41` `AdBannerDock`: `position:absolute; bottom: insets.bottom + 80`, arka planı yok, `ANCHORED_ADAPTIVE_BANNER`.
- Aynı mantık `dashboard.tsx:236-238` ve `analytics.tsx:255-257` içinde kopyalanmış.
- İçerik alanı sabit bir sayıyla ayrılıyor: `HeroScreen.tsx:41` ve `dashboard.tsx:99` `paddingBottom: max(190, insets.bottom + 170)`. Banner gerçek yüksekliği ölçülmüyor; reklam yüklenmezse, Premium'da ya da consent yoksa (`AdBanner.tsx:79` `null`) aynı 190 pt boşluk kalıyor.
- Banner ve tab bar içeriğin üstünde saydam katmanlar olarak duruyor. Kaydırma sırasında satırlar bu katmanların altından geçiyor; bannerın kendi zemini ya da ayırıcısı yok. Adaptive banner 50 pt'yi aşarsa (cihaz yüksekliğinin yaklaşık %15'ine kadar çıkabiliyor) son satırlar bannerın altında kalabilir. Ekran görüntüsündeki örtüşme kodla tutarlı, ancak cihazda ölçülmedi.
- Stack ekranlarda `AdBannerInline` akış içinde (`transactions.tsx:310`, `subscriptions.tsx:146`); burada örtüşme yok.
- **Öneri:** `useBottomChromeHeight()` hook'u yaz: tab bar + (banner görünürse `onLayout`/`onAdLoaded` ile ölçülen yükseklik) + inset. Tüm tab ekranları bu değeri `contentContainerStyle.paddingBottom` olarak kullansın. Banner dock'a `colors.background` zemin ve üst ayırıcı ekle.

### 5.3 ScrollView alt boşluk kuralları
- Tab ekranları: 190 / `inset+170` (yukarıda).
- `Screen edges={['top']}` kullanan ve kaydırılan stack ekranları yalnızca `paddingBottom: spacing['2xl']` (32) bırakıyor; alt inset eklemiyor: `accounts.tsx:53/243`, `calendar.tsx:131/271`, `debts.tsx:53/238`, `net-worth.tsx:100/307`, `planning.tsx:68/200`, `summary.tsx:95/323`, `account-detail.tsx:109/392`, `installment.tsx:127/261`.
- `android/gradle.properties:47` `edgeToEdgeEnabled=true` olduğu için 3 tuşlu navigasyonda (yaklaşık 48 dp) son satır sistem çubuğunun altında kalabilir.
- **Öneri:** `Screen` bileşenine `scroll` modu ekle ve `paddingBottom = insets.bottom + spacing.xl` değerini merkezi olarak uygula.

### 5.4 Safe area
- `Screen.tsx:38` `SafeAreaView edges` prop'u ekran ekran farklı veriliyor (yukarıdaki liste).
- `HeroScreen`/dashboard `insets.top`'u elle uyguluyor. `SheetScreen.tsx:44`'te iOS'ta `spacing.sm`, Android'de `insets.top + 8` kullanılıyor.
- Tablet için `maxWidth 600` üç ayrı yerde sabit yazılmış: `Screen.tsx:12`, `HeroScreen.tsx:10`, `SheetScreen.tsx:125,133`, ayrıca `dashboard.tsx` `CONTENT_MAX_WIDTH`. Öneri: tek `layout.maxContentWidth` tokenı.

### 5.5 Yapışkan form footer'ı (SubmitButton)
- `SheetScreen.tsx:84-96`: footer, `ScrollView`'un kardeşi olarak akış içinde; absolute değil. Kod düzeyinde son alanı örtmüyor.
- Ancak Android'de `KeyboardAvoidingView behavior` `undefined` (`SheetScreen.tsx:70`). Tek dayanak `AndroidManifest` `adjustResize`, ve edge-to-edge açık. Bu kombinasyonda klavye açıldığında pencerenin gerçekten küçülüp küçülmediği cihazda doğrulanmalı. Küçülmüyorsa footer ve son alanlar klavyenin altında kalır.
- Aynı desen `RecurringRuleEditModal.tsx:164`, `CategoryEditModal.tsx:216`, `CurrencyPicker.tsx:94` ve `AuthShell.tsx:52`'de de var.
- Footer zemini beyaz (`surfaceContainerLowest`), içerik ile footer arasında ayırıcı ya da gölge yok; kaydırılabilir içerik olduğu görsel olarak anlaşılmıyor.
- **Öneri:** `react-native-keyboard-controller` gibi tek bir klavye çözümü değerlendir (yeni bağımlılık olduğu için onay gerekir) ya da Android'de `behavior="height"` ile test et. Footer'a üst hairline ekle.

### 5.6 Klavye
- `keyboardShouldPersistTaps="handled"` SheetScreen, AuthShell, CurrencyPicker, CategoryEditModal, RecurringRuleEditModal, InkPinShell ve installment'ta var.
- `keyboardDismissMode="interactive"` yalnızca SheetScreen'de (`:76`).
- Odaklanan alanı görünür alana kaydıran bir mekanizma yok.

### 5.7 Durum ve navigasyon çubuğu (Android)
- Status bar: `ThemeProvider.tsx:131` `<StatusBar>` ve `useScreenStatusBar.ts` (focus bazlı, sahiplik sayacıyla). Hero ekranları `'light'` uyguluyor (`HeroScreen.tsx:33`). Yapı tutarlı.
- **Navigasyon çubuğu için hiçbir kod yok.** `expo-navigation-bar` bağımlılık değil; `expo-system-ui` kurulu ama `SystemUI.setBackgroundColorAsync` hiç çağrılmıyor. `Appearance.setColorScheme` da kullanılmıyor.
- `app.json` `"userInterfaceStyle": "automatic"`, oysa uygulama teması kullanıcı seçimi. Bu yüzden OS teması ile uygulama teması farklı olduğunda native öğeler (sistem nav bar ikonları, Alert'ler) OS'u izler. `PlatformDatePicker.tsx:96` `themeVariant` ile bunu kendisi düzeltiyor.
- **Öneri:** tema değiştiğinde `SystemUI.setBackgroundColorAsync(colors.background)` ve nav bar buton stilini uygula; `Appearance.setColorScheme(mode)` değerlendir.

### 5.8 Sürüklenemeyen "tutamaklar"
- Projede hiçbir `PanResponder`, `GestureDetector` ya da BottomSheet kütüphanesi yok; dolayısıyla tüm tutamaklar dekoratif.
- Tab ekranları: `HeroScreen.tsx:53` (analytics, goals, settings) ve `dashboard.tsx:187`. Kâğıt sayfa sürüklenebilir bir sheet gibi görünüyor ama değil.
- Modal pickerlar: `PreferencePicker.tsx:69`, `CurrencyPicker.tsx:110`, `CustomRangePickerModal.tsx:57`, `PlatformDatePicker.tsx:91`, `CategoryEditModal.tsx:231`, `RecurringRuleEditModal.tsx:181`. RN `Modal` sürükleyerek kapatmayı desteklemiyor.
- `SheetScreen.tsx:49`: iOS `presentation:'modal'` native olarak kaydırarak kapatmayı destekliyor (tutamak anlamlı), ama Android'de `slide_from_bottom` ile tam ekran açılıyor (`_layout.tsx:451…`); orada tutamak dekoratif.
- **Öneri:** HeroScreen ve dashboard'dan tutamağı kaldır (yuvarlak üst köşe yeterli). Modal pickerlarda ya gerçek bir sürükleme ekle ya da tutamağı kaldır. SheetScreen'de tutamağı yalnızca iOS'ta göster.

---

## 6. Erişilebilirlik

### 6.1 `allowFontScaling={false}` kullanımları (14)
| Konum | İçerik | Değerlendirme |
|---|---|---|
| `index.tsx:157,168,183,260,266` | Karşılama ekranı dekoratif bakiye kompozisyonu (`:162` a11y'dan gizli) | Kabul edilebilir |
| `DashboardHeader.tsx:56` | Avatar baş harfi | Kabul edilebilir |
| `DashboardHeader.tsx:61` | **"MoneyPad" başlığı** | Kaldır; yerine `maxFontSizeMultiplier={1.3}` kullan |
| `SettingsHero.tsx:46,59` | Başlık/avatar harfi | 46 kontrol edilmeli; 59 kabul edilebilir |
| `LockScreen.tsx:274`, `profile-edit.tsx:80` | Avatar harfi | Kabul edilebilir |
| `GoalCard.tsx:148,205`, `GoalsHero.tsx:106` | **Halka içi yüzde** (bilgi taşıyor) | `maxFontSizeMultiplier` ile sınırla, tamamen kapatma |
| `recurring-rules.tsx:252` | **Takvim gün numarası** | `maxFontSizeMultiplier={1.2}` |
| `AuthShell.tsx:467` | OTP hanesi | Kabul edilebilir (sabit kutu) |
| `BrandTile.tsx:68`, `Logo.tsx:36`, `PinKeypad.tsx:93` | Monogram, logo, tuş | Kabul edilebilir |

### 6.2 `maxFontSizeMultiplier` kullanımları
`index.tsx:281` (1.2), `:298` (1.3); `AuthShell.tsx:80` (1.2); `InkPinShell.tsx:98` (1.2), `:120` (1.3); `SettingsHero.tsx:65,72,136` (1.3); `SavingsInsightsSection.tsx:179` (1.15); `AmountInput.tsx:109` (1.15); `AmountText.tsx:65` (1.15 / 1.3); `DonutChart.tsx:101,118` (1.15). `Text` bileşeninin genel bir üst sınırı yok. Öneri: `Text` içinde varsayılan bir `maxFontSizeMultiplier` (örneğin 1.6) tanımla; satır kırılan düzenleri 200% ölçekte test et.

`adjustsFontSizeToFit` ve `minimumFontScale` 0.5–0.8 kullanımları: `AmountInput.tsx:107` (0.5), `SavingsInsightsSection.tsx:177` (0.6), `AmountText.tsx:63` (0.6), `NetSavingsCard.tsx:42` (0.7), `DonutChart.tsx:99` (0.7), `BudgetTile.tsx:110`, `SettingsHero.tsx:134`, `RecurringConfig.tsx:83`. 0.5 ölçek, büyük yazı kullanan kişi için okunmaz olabilir.

### 6.3 accessibilityLabel eksikleri
- 116 Pressable tarandı. Etiketi ve metin çocuğu olmayan, yalnızca ikon içeren tek buton: **`GoalIconPicker.tsx:60`**. Ekran okuyucu yalnızca "button, selected" okuyor. Öneri: hedef ikon adını i18n ile etiketle.
- Etiketi olmayan ama içinde metin bulunanlar: `debt-edit.tsx:448` (yalnızca `accessibilityHint` var; satır metni okunuyor) ve `TransactionItem.tsx:117` (çocuk metinlerden okunuyor). İkisi de kabul edilebilir, ama tutar ve kategori sırası doğrulanmalı.
- Ham anahtar etiketleri: `account-edit.tsx:349` ve `CategoryEditModal.tsx:279` (`accessibilityLabel={icon}`) "piggy-bank" gibi İngilizce anahtar okutuyor ve TR/EN desteğini bozuyor.
- Rol tutarsızlığı: aynı "tek seçim" deseni `radio` (account-edit, goal-edit), `button`+`selected` (Chip, RecurringConfig, CategoryPicker) ve `tab` (HeroExpenseTypePills) olarak işaretlenmiş (bkz. 3.2).
- `IconButton.tsx:9`'da `accessibilityLabel` zorunlu tip; bu iyi bir uygulama.

### 6.4 44 pt altı dokunma alanları (hitSlop dahil)
| Konum | Boyut | Not |
|---|---|---|
| `HeroCurrencyPills.tsx:88` | 26 + hitSlop 8/8 = **42** | hitSlop'u 10'a çıkar ya da yüksekliği 28 yap |
| `ui/Chip.tsx:68` | minHeight **38**, hitSlop yok | `hitSlop={3}` ekle ya da 44 yap |
| `transactions.tsx:409` (`FilterChip`) | **36**, hitSlop yok | Chip'e taşı (+ hitSlop) |
| `RecurringConfig.tsx:272` (Pill) | **36**, hitSlop yok | aynı |
| `RecurringConfig.tsx:279` (dayCell) | **38**, hitSlop yok | aynı |
| `BudgetList.tsx:48` IconButton size 36 | hitSlop ile 44 | Sorun yok |
| `account-edit.tsx:412`, `budget-edit.tsx:435`, `goal-edit.tsx:570` | 36 + hitSlop 4 = 44 | Sorun yok |
| `HeroExpenseTypePills.tsx:53` | 28 + 8/8 = 44 | Sorun yok |
| `Checkbox.tsx:41`, `Switch.tsx:44` | 24/30 + hitSlop 8 | Sorun yok |
| `CustomTabBar` slotları | 48 | Sorun yok |

---

## Önceliklendirilmiş özet (refactor planı için)
1. **Hata:** account-edit ikon ızgarası (`tone` lime ile selected lime çakışıyor). Tek satırlık düzeltme: `tone="neutral"`. `ACCOUNT_TYPE_META.tone` gözden geçirilmeli.
2. **Renk modeli:** `tones.ts` ile `tokens.ts` tek tema altında birleştirilmeli. Eklenecekler: `positive/negative/onHero*`, `actionPrimary`, `disabled`/`pressed`. 22 ölü token silinmeli.
3. **Layout:** banner ve tab bar için ölçülen alt boşluk hook'u; banner dock zemini; stack ekranlarında alt inset; dekoratif tutamakların kaldırılması; Android nav bar teması.
4. **Bileşen konsolidasyonu:** Chip, SegmentedControl, ListRow/FieldRow, BottomSheet+SheetHeader, IconPickerGrid, CurrencyField, EmptyState, Button (SubmitButton/InkButton dahil), TextInput (AuthTextInput dahil). Birebir kopyalar hemen silinebilir: PaperGroup×2, SheetDateRow×2, ChoicePill×2, Toggle satırları.
5. **Tipografi, spacing, radius ölçeği:** gerçek kullanıma göre yeniden tanımlanmalı (radius 18/20/28; spacing 10/14/20; fontSize 16) ve ESLint kuralıyla literal değerler yasaklanmalı.
6. **Erişilebilirlik:** bilgi taşıyan metinlerde `allowFontScaling={false}` kaldırılmalı; ham ikon anahtarı etiketleri i18n'e taşınmalı; 36–38 pt haplara hitSlop eklenmeli; seçim rolleri tekleştirilmeli.

Doğrulanamayanlar (cihazda bakılması gerekenler): adaptive banner gerçek yüksekliği ve örtüşme; edge-to-edge + `adjustResize` altında klavyenin SheetScreen footer'ını örtüp örtmediği; nav bar ikon kontrastı.
