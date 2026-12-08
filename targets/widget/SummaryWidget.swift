import SwiftUI
import WidgetKit

// Uygulamanın App Group'a yazdığı hazır özet (src/lib/widgetData.ts ile aynı biçim).
// Widget ağ isteği yapmaz, finans verisine erişmez; yalnızca bu metinleri çizer.
// Uygulama kilidi açıksa özet hiç tutar içermez; çıkışta "giriş yap" özetiyle değiştirilir.
private let appGroup = "group.com.ordino.fynpad"
private let storageKey = "moneypad.widget.v1"
private let quickAddURL = URL(string: "fynpad://quick-add")!

struct WidgetSnapshot: Decodable {
  let v: Int
  let state: String
  let title: String
  let body: String?
  let amount: String?
  let negative: Bool?
  let detail: String?
}

private func readSnapshot() -> WidgetSnapshot? {
  guard
    let raw = UserDefaults(suiteName: appGroup)?.string(forKey: storageKey),
    let data = raw.data(using: .utf8),
    let snap = try? JSONDecoder().decode(WidgetSnapshot.self, from: data),
    snap.v == 1
  else { return nil }
  if snap.state == "ready" && snap.amount == nil { return nil }
  return snap
}

struct SummaryEntry: TimelineEntry {
  let date: Date
  let snapshot: WidgetSnapshot?
}

struct SummaryProvider: TimelineProvider {
  func placeholder(in context: Context) -> SummaryEntry {
    SummaryEntry(date: Date(), snapshot: nil)
  }

  func getSnapshot(in context: Context, completion: @escaping (SummaryEntry) -> Void) {
    // Widget galerisindeki önizlemede gerçek tutar gösterilmez.
    completion(SummaryEntry(date: Date(), snapshot: context.isPreview ? nil : readSnapshot()))
  }

  func getTimeline(in context: Context, completion: @escaping (Timeline<SummaryEntry>) -> Void) {
    // Uygulama veri değişince yeniden yükletir; ek olarak 30 dk'da bir yenilenir.
    let entry = SummaryEntry(date: Date(), snapshot: readSnapshot())
    completion(Timeline(entries: [entry], policy: .after(Date().addingTimeInterval(30 * 60))))
  }
}

private struct Palette {
  let bg: Color, text: Color, dim: Color, negative: Color, addBg: Color, addText: Color

  static func of(_ scheme: ColorScheme) -> Palette {
    scheme == .dark
      ? Palette(bg: Color(hex: 0x16171A), text: Color(hex: 0xF2F3F5), dim: Color(hex: 0x9A9DA5),
                negative: Color(hex: 0xFF8A80), addBg: Color(hex: 0xC9F24A), addText: Color(hex: 0x17181B))
      : Palette(bg: Color(hex: 0xF2F3F5), text: Color(hex: 0x17181B), dim: Color(hex: 0x686B73),
                negative: Color(hex: 0xC4302B), addBg: Color(hex: 0x17181B), addText: .white)
  }
}

private extension Color {
  init(hex: UInt32) {
    self.init(
      red: Double((hex >> 16) & 0xFF) / 255,
      green: Double((hex >> 8) & 0xFF) / 255,
      blue: Double(hex & 0xFF) / 255)
  }
}

struct SummaryView: View {
  let entry: SummaryEntry
  @Environment(\.colorScheme) private var scheme
  @Environment(\.widgetFamily) private var family

  var body: some View {
    let p = Palette.of(scheme)
    let s = entry.snapshot
    let ready = s?.state == "ready"

    HStack(alignment: .center, spacing: 12) {
      VStack(alignment: .leading, spacing: 3) {
        Text(s?.title ?? "MoneyPad")
          .font(.system(size: 13))
          .foregroundColor(p.dim)
          .lineLimit(1)
        if ready, let s = s {
          Text(s.amount ?? "")
            .font(.system(size: family == .systemSmall ? 22 : 26, weight: .semibold))
            .foregroundColor(s.negative == true ? p.negative : p.text)
            .lineLimit(1)
            .minimumScaleFactor(0.6)
            // Cihaz kilitliyken (bekleme ekranı vb.) tutar sistemce gizlenir.
            .privacySensitive()
          if let detail = s.detail, !detail.isEmpty {
            Text(detail)
              .font(.system(size: 12))
              .foregroundColor(p.dim)
              .lineLimit(1)
              .privacySensitive()
          }
        } else {
          Text(s?.body ?? "")
            .font(.system(size: 14))
            .foregroundColor(p.text)
            .lineLimit(2)
        }
      }
      Spacer(minLength: 0)
      if ready && family != .systemSmall {
        Link(destination: quickAddURL) {
          Text("+")
            .font(.system(size: 24, weight: .medium))
            .foregroundColor(p.addText)
            .frame(width: 44, height: 44)
            .background(Circle().fill(p.addBg))
        }
      }
    }
    .padding(family == .systemSmall ? 0 : 4)
    .widgetBackground(p.bg)
  }
}

private extension View {
  @ViewBuilder
  func widgetBackground(_ color: Color) -> some View {
    if #available(iOS 17.0, *) {
      containerBackground(color, for: .widget)
    } else {
      padding().background(color)
    }
  }
}

struct MoneyPadSummaryWidget: Widget {
  // Android'deki widget adıyla aynı: uygulama bu adla yeniden yükletir.
  let kind = "MoneyPadSummary"

  var body: some WidgetConfiguration {
    StaticConfiguration(kind: kind, provider: SummaryProvider()) { entry in
      SummaryView(entry: entry)
    }
    .configurationDisplayName("MoneyPad")
    .description("Bugün harcayabileceğin tutar ve hızlı ekleme")
    // Yalnızca ana ekran: kilit ekranı (accessory) aileleri bilerek desteklenmez.
    .supportedFamilies([.systemSmall, .systemMedium])
  }
}
