import SwiftUI
import WidgetKit

// MARK: - Timeline

struct StreakEntry: TimelineEntry {
    let date: Date
    let snapshot: WidgetSnapshot

    var day: WidgetDay { snapshot.day(for: date) }

    /// Evening, a live streak and today's goal still open: the widget turns orange.
    var atRisk: Bool {
        let today = day
        return today.streak > 0 && !today.goalMet
            && Calendar.current.component(.hour, from: date) >= snapshot.riskHour
    }
}

struct StreakProvider: TimelineProvider {
    func placeholder(in context: Context) -> StreakEntry {
        StreakEntry(date: Date(), snapshot: .sample())
    }

    func getSnapshot(in context: Context, completion: @escaping (StreakEntry) -> Void) {
        let snapshot = context.isPreview ? WidgetSnapshot.sample() : (WidgetSnapshot.load() ?? WidgetSnapshot.empty())
        completion(StreakEntry(date: Date(), snapshot: snapshot))
    }

    /// Entries for now, this evening, midnight and tomorrow evening. The app
    /// asks for a fresh timeline every time the streak changes.
    func getTimeline(in context: Context, completion: @escaping (Timeline<StreakEntry>) -> Void) {
        let snapshot = WidgetSnapshot.load() ?? .empty()
        let calendar = Calendar.current
        let now = Date()
        let startOfToday = calendar.startOfDay(for: now)
        var dates = [now]
        for offset in 0...1 {
            guard let dayStart = calendar.date(byAdding: .day, value: offset, to: startOfToday) else { continue }
            if offset > 0 { dates.append(dayStart) }
            if let evening = calendar.date(bySettingHour: snapshot.riskHour, minute: 0, second: 0, of: dayStart),
               evening > now {
                dates.append(evening)
            }
        }
        let refresh = calendar.date(byAdding: .day, value: 2, to: startOfToday) ?? now.addingTimeInterval(86_400)
        dates.append(refresh)
        let entries = dates.sorted().map { StreakEntry(date: $0, snapshot: snapshot) }
        completion(Timeline(entries: entries, policy: .after(refresh)))
    }
}

// MARK: - Widget

struct RectuzzleStreakWidget: Widget {
    let kind = "RectuzzleStreak"

    var body: some WidgetConfiguration {
        StaticConfiguration(kind: kind, provider: StreakProvider()) { entry in
            StreakWidgetView(entry: entry)
        }
        .configurationDisplayName("Rectuzzle")
        .description(prefersTurkish
            ? "Günlük serini ve sıradaki bölümü gör."
            : "See your daily streak and your next level.")
        .supportedFamilies([
            .systemSmall, .systemMedium,
            .accessoryInline, .accessoryRectangular, .accessoryCircular,
        ])
    }
}

@main
struct RectuzzleWidgets: WidgetBundle {
    var body: some Widget {
        RectuzzleStreakWidget()
    }
}

// MARK: - Views

struct StreakWidgetView: View {
    let entry: StreakEntry
    @Environment(\.widgetFamily) private var family
    @Environment(\.colorScheme) private var scheme

    private var palette: WidgetPalette {
        WidgetPalette.resolve(theme: entry.snapshot.theme, scheme: scheme)
    }

    var body: some View {
        switch family {
        case .accessoryInline:
            LockInlineView(entry: entry)
                .containerBackground(for: .widget) { Color.clear }
        case .accessoryRectangular:
            LockRectangularView(entry: entry)
                .containerBackground(for: .widget) { Color.clear }
        case .accessoryCircular:
            LockCircularView(entry: entry)
                .containerBackground(for: .widget) { AccessoryWidgetBackground() }
        case .systemMedium:
            MediumView(entry: entry, palette: palette)
                .containerBackground(for: .widget) { HomeBackground(entry: entry, palette: palette) }
                .widgetURL(levelURL)
        default:
            SmallView(entry: entry, palette: palette)
                .containerBackground(for: .widget) { HomeBackground(entry: entry, palette: palette) }
                .widgetURL(URL(string: "rectuzzle://"))
        }
    }

    /// Opens the next Classic level straight away.
    private var levelURL: URL? {
        guard let level = entry.snapshot.nextLevel else { return URL(string: "rectuzzle://") }
        return URL(string: "rectuzzle://level/\(level.number)")
    }
}

struct HomeBackground: View {
    let entry: StreakEntry
    let palette: WidgetPalette

    var body: some View {
        if entry.atRisk {
            LinearGradient(colors: [palette.riskTop, palette.riskBottom], startPoint: .top, endPoint: .bottom)
        } else {
            LinearGradient(colors: [palette.backgroundTop, palette.background], startPoint: .top, endPoint: .bottom)
        }
    }
}

/// 🔥 12 and the line under it. Shared by the small and medium widgets.
struct StreakHeader: View {
    let entry: StreakEntry
    let palette: WidgetPalette

    var body: some View {
        let day = entry.day
        let labels = entry.snapshot.labels
        VStack(alignment: .leading, spacing: 2) {
            HStack(alignment: .center, spacing: 4) {
                Text("🔥")
                    .font(.system(size: 30))
                    .opacity(day.streak > 0 ? 1 : 0.45)
                Text("\(day.streak)")
                    .font(WidgetFont.numeral(40))
                    .foregroundStyle(palette.text)
                    .minimumScaleFactor(0.6)
                    .lineLimit(1)
                Spacer(minLength: 0)
                if day.goalMet {
                    Image(systemName: "checkmark.circle.fill")
                        .font(.system(size: 24, weight: .bold))
                        .foregroundStyle(palette.success)
                }
            }
            if entry.atRisk {
                Text(labels.atRisk)
                    .font(WidgetFont.display(12))
                    .foregroundStyle(palette.onRisk)
                    .padding(.horizontal, 8)
                    .padding(.vertical, 3)
                    .background(Capsule().fill(palette.risk))
                    .lineLimit(1)
                    .minimumScaleFactor(0.7)
            } else {
                Text(day.streak > 0 ? labels.dayCount(day.streak) : labels.startStreak)
                    .font(WidgetFont.display(14))
                    .foregroundStyle(palette.textSecondary)
                    .lineLimit(1)
                    .minimumScaleFactor(0.7)
            }
        }
    }
}

/// "Bugün 6/10 ★" and the bar under it.
struct StarProgress: View {
    let entry: StreakEntry
    let palette: WidgetPalette

    var body: some View {
        let day = entry.day
        let labels = entry.snapshot.labels
        let fill = day.goalMet ? palette.success : (entry.atRisk ? palette.risk : palette.gold)
        VStack(alignment: .leading, spacing: 6) {
            HStack(alignment: .firstTextBaseline, spacing: 4) {
                // The green check above and the green count say the goal is done.
                Text(labels.today)
                    .font(WidgetFont.body(13))
                    .foregroundStyle(palette.textSecondary)
                    .lineLimit(1)
                    .minimumScaleFactor(0.7)
                Spacer(minLength: 2)
                Text(day.starsText)
                    .font(WidgetFont.numeral(15))
                    .foregroundStyle(day.goalMet ? palette.success : palette.text)
                    .lineLimit(1)
            }
            GeometryReader { geo in
                ZStack(alignment: .leading) {
                    Capsule().fill(palette.track)
                    if day.fraction > 0 {
                        Capsule()
                            .fill(fill)
                            .frame(width: max(8, geo.size.width * day.fraction))
                    }
                }
            }
            .frame(height: 8)
            if day.goalMet, let best = day.bestDayStars, best > 0 {
                // After the goal: a reason to keep going.
                Text(day.newRecord == true ? labels.newRecordLine : labels.recordLine(best))
                    .font(WidgetFont.body(11))
                    .foregroundStyle(day.newRecord == true ? palette.gold : palette.textTertiary)
                    .lineLimit(1)
                    .minimumScaleFactor(0.7)
            }
        }
    }
}

struct SmallView: View {
    let entry: StreakEntry
    let palette: WidgetPalette

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            StreakHeader(entry: entry, palette: palette)
            Spacer(minLength: 4)
            StarProgress(entry: entry, palette: palette)
        }
    }
}

struct MediumView: View {
    let entry: StreakEntry
    let palette: WidgetPalette

    var body: some View {
        let labels = entry.snapshot.labels
        HStack(alignment: .center, spacing: 16) {
            VStack(alignment: .leading, spacing: 0) {
                StreakHeader(entry: entry, palette: palette)
                Spacer(minLength: 4)
                StarProgress(entry: entry, palette: palette)
            }
            .frame(maxWidth: .infinity, alignment: .leading)

            VStack(alignment: .leading, spacing: 6) {
                if let level = entry.snapshot.nextLevel {
                    HStack(spacing: 4) {
                        Text(labels.upNext)
                            .font(WidgetFont.body(11))
                            .foregroundStyle(palette.textTertiary)
                        Text(labels.levelTitle(level.number))
                            .font(WidgetFont.display(13))
                            .foregroundStyle(palette.text)
                    }
                    .lineLimit(1)
                    .minimumScaleFactor(0.7)
                    BoardPreview(level: level, palette: palette)
                } else {
                    Spacer(minLength: 0)
                    Image(systemName: "checkmark.seal.fill")
                        .font(.system(size: 34))
                        .foregroundStyle(palette.gold)
                    Text(labels.allDone)
                        .font(WidgetFont.display(13))
                        .foregroundStyle(palette.text)
                        .multilineTextAlignment(.leading)
                    Spacer(minLength: 0)
                }
            }
            .frame(width: 112)
        }
    }
}

/// The next level's empty board with its clues, as it looks when it opens.
struct BoardPreview: View {
    let level: WidgetLevel
    let palette: WidgetPalette

    var body: some View {
        GeometryReader { geo in
            let inset: CGFloat = 4
            let cols = max(1, level.width)
            let rows = max(1, level.height)
            let side = min((geo.size.width - inset * 2) / CGFloat(cols), (geo.size.height - inset * 2) / CGFloat(rows))
            let gap: CGFloat = side >= 12 ? 1.5 : 1
            let boardWidth = side * CGFloat(cols) + inset * 2
            let boardHeight = side * CGFloat(rows) + inset * 2
            ZStack(alignment: .topLeading) {
                RoundedRectangle(cornerRadius: 9, style: .continuous)
                    .fill(palette.boardBackground)
                    .overlay(
                        RoundedRectangle(cornerRadius: 9, style: .continuous)
                            .stroke(palette.boardFrame, lineWidth: 1))
                ForEach(0..<(rows * cols), id: \.self) { index in
                    RoundedRectangle(cornerRadius: side * 0.22, style: .continuous)
                        .fill(palette.emptyCell)
                        .frame(width: side - gap, height: side - gap)
                        .offset(x: inset + CGFloat(index % cols) * side + gap / 2,
                                y: inset + CGFloat(index / cols) * side + gap / 2)
                }
                ForEach(Array(level.clues.enumerated()), id: \.offset) { item in
                    let clue = item.element
                    if clue.count == 3 {
                        ZStack {
                            RoundedRectangle(cornerRadius: side * 0.22, style: .continuous)
                                .fill(WidgetPalette.rects[item.offset % WidgetPalette.rects.count])
                            Text("\(clue[2])")
                                .font(WidgetFont.numeral(side * 0.62))
                                .foregroundStyle(palette.clueText)
                                .minimumScaleFactor(0.5)
                        }
                        .frame(width: side - gap, height: side - gap)
                        .offset(x: inset + CGFloat(clue[1]) * side + gap / 2,
                                y: inset + CGFloat(clue[0]) * side + gap / 2)
                    }
                }
            }
            .frame(width: boardWidth, height: boardHeight)
            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
        }
    }
}

// MARK: - Lock Screen

struct LockInlineView: View {
    let entry: StreakEntry

    var body: some View {
        let day = entry.day
        let stars = day.goalMet ? "✓ \(day.starsText)" : day.starsText
        // One short line: the warning is the icon, not extra words.
        Label("\(day.streak) · \(stars)",
              systemImage: entry.atRisk ? "exclamationmark.triangle.fill" : "flame.fill")
    }
}

/// The Lock Screen box beside the clock (about 160×72 pt): every line stays
/// short and shrinks a little rather than being cut off.
struct LockRectangularView: View {
    let entry: StreakEntry

    var body: some View {
        let day = entry.day
        let labels = entry.snapshot.labels
        VStack(alignment: .leading, spacing: 2) {
            HStack(spacing: 4) {
                Image(systemName: entry.atRisk ? "exclamationmark.triangle.fill" : "flame.fill")
                Text(day.streak > 0 ? labels.dayCount(day.streak) : labels.startStreak)
            }
            .font(.system(size: 15, weight: .bold, design: .rounded))
            .lineLimit(1)
            .minimumScaleFactor(0.6)
            .widgetAccentable()
            Text(entry.atRisk ? labels.atRisk
                 : day.goalMet ? "✓ \(day.starsText)"
                 : "\(labels.today) \(day.starsText)")
                .font(.system(size: 13, weight: .medium, design: .rounded))
                .lineLimit(1)
                .minimumScaleFactor(0.6)
            ProgressView(value: day.fraction)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }
}

struct LockCircularView: View {
    let entry: StreakEntry

    var body: some View {
        let day = entry.day
        Gauge(value: day.fraction) {
            Image(systemName: "flame.fill")
        } currentValueLabel: {
            Text("\(day.streak)")
        }
        .gaugeStyle(.accessoryCircular)
    }
}

// MARK: - Previews (Xcode canvas)

#Preview("Small", as: .systemSmall) {
    RectuzzleStreakWidget()
} timeline: {
    StreakEntry(date: .now, snapshot: .sample())
}

#Preview("Medium", as: .systemMedium) {
    RectuzzleStreakWidget()
} timeline: {
    StreakEntry(date: .now, snapshot: .sample())
}
