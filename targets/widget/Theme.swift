import SwiftUI

/// The app's two themes (src/ui/theme.ts: twilightColors = "Gece mavisi",
/// daylightColors = "Aydınlık").
struct WidgetPalette {
    let backgroundTop: Color
    let background: Color
    let text: Color
    let textSecondary: Color
    let textTertiary: Color
    let primary: Color
    let gold: Color
    let success: Color
    let track: Color
    let boardFrame: Color
    let boardBackground: Color
    let emptyCell: Color
    let clueText: Color
    let riskTop: Color
    let riskBottom: Color
    let risk: Color
    let onRisk: Color

    static let dark = WidgetPalette(
        backgroundTop: Color(hex: 0x192233),
        background: Color(hex: 0x0F151F),
        text: Color(hex: 0xF5F1FA),
        textSecondary: Color(hex: 0xB2BBCB),
        textTertiary: Color(hex: 0x8B96A9),
        primary: Color(hex: 0xFFB26B),
        gold: Color(hex: 0xF5BE3D),
        success: Color(hex: 0x43C998),
        track: Color.white.opacity(0.10),
        boardFrame: Color(hex: 0x273245),
        boardBackground: Color(hex: 0x090E17),
        emptyCell: Color(hex: 0x172030),
        clueText: Color(hex: 0x1A1024),
        riskTop: Color(hex: 0x4A2A14),
        riskBottom: Color(hex: 0x1C1510),
        risk: Color(hex: 0xFF8A3D),
        onRisk: Color(hex: 0x1A1024))

    static let light = WidgetPalette(
        backgroundTop: Color(hex: 0xFFFFFF),
        background: Color(hex: 0xF4F0F9),
        text: Color(hex: 0x1E1833),
        textSecondary: Color(hex: 0x514770),
        textTertiary: Color(hex: 0x6F6589),
        primary: Color(hex: 0xF28C3C),
        gold: Color(hex: 0xE0A21F),
        success: Color(hex: 0x17A36B),
        track: Color(hex: 0x1E1833).opacity(0.10),
        boardFrame: Color(hex: 0xD2C6E4),
        boardBackground: Color(hex: 0xDCD2EA),
        emptyCell: Color(hex: 0xF9F6FD),
        clueText: Color(hex: 0x1A1024),
        riskTop: Color(hex: 0xFFF1E3),
        riskBottom: Color(hex: 0xFFD9B8),
        risk: Color(hex: 0xEE7424),
        onRisk: Color.white)

    /// src/palette.ts rectPalette: the colors of placed rectangles.
    static let rects: [Color] = ([
        0x4AA8F0, 0x9B7BF0, 0xF59152, 0x43C998, 0xEE8FC6, 0xEDBE3E,
        0x3F7BEA, 0xE8606F, 0x2FC0AE, 0xAED65A, 0xD46CF0, 0xCDB894,
    ] as [UInt32]).map { Color(hex: $0) }

    /// The app's own theme setting wins; "system" follows the phone.
    static func resolve(theme: String, scheme: ColorScheme) -> WidgetPalette {
        switch theme {
        case "dark": return .dark
        case "light": return .light
        default: return scheme == .light ? .light : .dark
        }
    }
}

extension Color {
    init(hex: UInt32) {
        self.init(
            .sRGB,
            red: Double((hex >> 16) & 0xFF) / 255,
            green: Double((hex >> 8) & 0xFF) / 255,
            blue: Double(hex & 0xFF) / 255,
            opacity: 1)
    }
}

/// Fonts bundled with the widget (targets/widget/assets), same as the app.
enum WidgetFont {
    static func display(_ size: CGFloat) -> Font { .custom("Nunito-ExtraBold", size: size) }
    static func numeral(_ size: CGFloat) -> Font { .custom("Fredoka-SemiBold", size: size) }
    static func body(_ size: CGFloat) -> Font { .custom("Figtree-SemiBold", size: size) }
}
