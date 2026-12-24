import AppIntents

/// Siri, Spotlight and the Action button (Settings > Action button > Shortcut > Union).
struct UnionShortcuts: AppShortcutsProvider {
    static var appShortcuts: [AppShortcut] {
        AppShortcut(intent: OpenUnion(.voiceNote), phrases: ["Record a voice note in \(.applicationName)", "\(.applicationName) voice note"],
                    shortTitle: "Voice note", systemImageName: "mic.fill")
        AppShortcut(intent: OpenUnion(.newNote), phrases: ["New note in \(.applicationName)"], shortTitle: "New note", systemImageName: "square.and.pencil")
        AppShortcut(intent: OpenUnion(.dailyNote), phrases: ["Open my daily note in \(.applicationName)"], shortTitle: "Daily note", systemImageName: "calendar")
        AppShortcut(intent: OpenUnion(.search), phrases: ["Search \(.applicationName)"], shortTitle: "Search", systemImageName: "magnifyingglass")
        AppShortcut(intent: OpenUnion(.openNote), phrases: ["Open a note in \(.applicationName)"], shortTitle: "Open a note", systemImageName: "doc.text")
    }
}
