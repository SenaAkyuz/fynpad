# Proje seviyesi tasarım skill'leri

Amaç: mevcut MoneyPad tasarımının kalitesini yükseltmek (yeni bir tasarım üretmek değil). Kaynak ve
kapsam kuralı için kökteki `DESIGN.md` esastır; skill önerileri onunla çelişirse `DESIGN.md` kazanır.

| Skill | Kaynak (commit) | Lisans | Ne için |
|---|---|---|---|
| impeccable | github.com/pbakaus/impeccable @ 446a8aa | Apache-2.0 | critique, audit, polish, distill, clarify, typeset, layout, quieter |
| emil-design-eng | github.com/emilkowalski/skills @ fba220c | MIT | dokunma/basma durumları, geçişler, ayrıntı işçiliği |
| animate-expo | aynı | MIT | Reanimated + Gesture Handler + expo-haptics ile mikro etkileşim |
| gestures | aynı | MIT | sheet, sürükle-bırak, kaydırarak kapatma |
| review-animations | aynı | MIT | yalnız elle çağrılır; hareket kodu incelemesi |

Güvenlik değerlendirmesi (9 Ara 2026):
- Yalnızca markdown talimatlar kopyalandı. impeccable'ın `scripts/` klasörü (ilk çalıştırmada indirilen
  ikili dosya ve tarayıcı betikleri), Claude hook'ları (`settings.json`) ve alt ajanları bilerek
  kurulmadı. SKILL.md'deki "Launcher unavailable" yolu geçerlidir: PRODUCT/DESIGN dosyaları
  doğrudan okunur.
- emilkowalski/skills içinden web'e özgü skill'ler (mobile-native, apple-design, animate vb.)
  React Native ile çakıştığı için alınmadı.
- expo/skills zaten Expo eklentisi olarak yüklü (expo-design-system, expo-native-ui,
  expo-animation, expo-ui …); aynı adlarla çakışmasın diye projeye ayrıca kopyalanmadı.
- Hiçbiri yeni runtime bağımlılığı eklemez; Reanimated, Gesture Handler ve expo-haptics zaten projede.
