import Foundation

/// Shared with the app: src/widget/widgetStorage.ts writes this key.
let rectuzzleAppGroup = "group.com.pekcan.rectuzzle"
let rectuzzleSnapshotKey = "rectuzzle.widget.snapshot.v1"

/// Streak numbers for one day (src/widget/widgetSnapshot.ts `WidgetDay`).
struct WidgetDay: Codable {
    /// Missing on `idleDay`, which stands for any later day.
    let day: String?
    let streak: Int
    let todayStars: Int
    let goal: Int
    let goalMet: Bool
    /// Most stars ever collected in one day (missing in snapshots from before 1.1).
    let bestDayStars: Int?
    /// Today beat an earlier day's record.
    let newRecord: Bool?

    var fraction: Double {
        guard goal > 0 else { return 0 }
        return goalMet ? 1 : min(1, Double(todayStars) / Double(goal))
    }

    var shownStars: Int { goalMet ? max(goal, todayStars) : min(todayStars, goal) }

    /// "6/20 ★" before the goal; only "25 ★" after it, so the goal never reads like a cap.
    var starsText: String { goalMet ? "\(shownStars) ★" : "\(shownStars)/\(goal) ★" }
}

struct WidgetLevel: Codable {
    let number: Int
    let width: Int
    let height: Int
    /// [row, col, value]
    let clues: [[Int]]
}

struct WidgetLabels: Codable {
    let today: String
    let goalDone: String
    let atRisk: String
    let startStreak: String
    let upNext: String
    let allDone: String
    /// Contains "{number}".
    let level: String
    /// Contains "{count}".
    let days: String
    /// Contains "{count}". Missing in snapshots from before 1.1.
    let record: String?
    let newRecord: String?

    func levelTitle(_ number: Int) -> String {
        level.replacingOccurrences(of: "{number}", with: String(number))
    }

    func dayCount(_ count: Int) -> String {
        days.replacingOccurrences(of: "{count}", with: String(count))
    }

    func recordLine(_ count: Int) -> String {
        (record ?? WidgetLabels.device.record ?? "{count} ★").replacingOccurrences(of: "{count}", with: String(count))
    }

    var newRecordLine: String { newRecord ?? WidgetLabels.device.newRecord ?? "★" }
}

struct WidgetSnapshot: Codable {
    let version: Int
    /// "dark", "light" or "system".
    let theme: String
    let riskHour: Int
    let days: [WidgetDay]
    let idleDay: WidgetDay
    let nextLevel: WidgetLevel?
    let labels: WidgetLabels

    static func load() -> WidgetSnapshot? {
        guard let defaults = UserDefaults(suiteName: rectuzzleAppGroup) else { return nil }
        let data: Data?
        if let text = defaults.string(forKey: rectuzzleSnapshotKey) {
            data = text.data(using: .utf8)
        } else {
            data = defaults.data(forKey: rectuzzleSnapshotKey)
        }
        guard let data,
              let snapshot = try? JSONDecoder().decode(WidgetSnapshot.self, from: data),
              snapshot.version == 1
        else { return nil }
        return snapshot
    }

    /// The streak as it stands on `date`: today, tomorrow, or later (streak gone).
    func day(for date: Date) -> WidgetDay {
        let key = dayKey(for: date)
        return days.first { $0.day == key } ?? idleDay
    }
}

/// "YYYY-MM-DD" in the phone's local calendar, like dayKeyFor() in the app.
func dayKey(for date: Date) -> String {
    let parts = Calendar.current.dateComponents([.year, .month, .day], from: date)
    return String(format: "%04d-%02d-%02d", parts.year ?? 0, parts.month ?? 0, parts.day ?? 0)
}

var prefersTurkish: Bool {
    (Locale.preferredLanguages.first ?? "").lowercased().hasPrefix("tr")
}

extension WidgetLabels {
    static var device: WidgetLabels {
        prefersTurkish
            ? WidgetLabels(
                today: "Bugün", goalDone: "Hedef tamam", atRisk: "Seri tehlikede!",
                startStreak: "Seriye başla", upNext: "Sıradaki", allDone: "Tüm bölümler bitti",
                level: "Bölüm {number}", days: "{count} gün",
                record: "Rekor {count} ★", newRecord: "Yeni rekor!")
            : WidgetLabels(
                today: "Today", goalDone: "Goal done", atRisk: "Streak at risk!",
                startStreak: "Start a streak", upNext: "Up next", allDone: "All levels solved",
                level: "Level {number}", days: "{count} days",
                record: "Record {count} ★", newRecord: "New record!")
    }
}

extension WidgetSnapshot {
    /// Shown in the widget gallery and before the app has written anything.
    static func sample(at date: Date = Date()) -> WidgetSnapshot {
        WidgetSnapshot(
            version: 1,
            theme: "system",
            riskHour: 18,
            days: [WidgetDay(day: dayKey(for: date), streak: 12, todayStars: 6, goal: 20, goalMet: false,
                             bestDayStars: 34, newRecord: false)],
            idleDay: WidgetDay(day: nil, streak: 12, todayStars: 6, goal: 20, goalMet: false,
                               bestDayStars: 34, newRecord: false),
            nextLevel: WidgetLevel(
                number: 128, width: 7, height: 7,
                clues: [[0, 0, 4], [0, 4, 6], [1, 2, 3], [2, 6, 7], [3, 1, 8], [4, 4, 4],
                        [5, 0, 3], [5, 3, 6], [6, 6, 4], [6, 2, 4]]),
            labels: .device)
    }

    /// Before the first launch: no streak yet, level 1 next.
    static func empty() -> WidgetSnapshot {
        WidgetSnapshot(
            version: 1, theme: "system", riskHour: 18, days: [],
            idleDay: WidgetDay(day: nil, streak: 0, todayStars: 0, goal: 10, goalMet: false,
                               bestDayStars: 0, newRecord: false),
            nextLevel: nil, labels: .device)
    }
}
