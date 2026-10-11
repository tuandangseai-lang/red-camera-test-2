import Foundation

// Keychain substitutes for this host-only test. Never connects to a printer.
enum H2DWiFiPasswordStore {
    static var value = ""
    static func save(_ text: String) { value = text }
    static func load() -> String { value }
}
enum H2DAccessCodeStore {
    static var values: [String: String] = [:]
    static func save(_ text: String, for kind: BambuPrinterKind) { values[kind.rawValue] = text.lowercased() }
    static func save(_ text: String, forProfileID id: String) { values[id] = text.lowercased() }
    static func load(for profile: BambuPrinterProfile) -> String { values[profile.id] ?? "" }
}

var checks = 0
func check(_ value: @autoclosure () -> Bool) {
    checks += 1
    guard value() else { fatalError("Owner recovery regression failed at check \(checks)") }
}
func fixture() -> SEOwnerRecoveryPayload {
    SEOwnerRecoveryPayload(schemaVersion: 1, backupDate: "2026-10-01",
        wifiSSID: "Example-network", wifiPassword: "Example-password",
        selectedSerial: "094EXAMPLEH2D",
        profiles: [
            .init(profileID: "example-a1", kind: .a1, ip: "192.0.2.1", serial: "039EXAMPLEA1", customName: "A1", accessCode: "12345678"),
            .init(profileID: "example-p2s", kind: .p2s, ip: "192.0.2.2", serial: "22EEXAMPLEP2S", customName: "P2S", accessCode: "23456789"),
            .init(profileID: "example-h2d", kind: .h2d, ip: "192.0.2.3", serial: "094EXAMPLEH2D", customName: "H2D", accessCode: "34567890")])
}
func encoded(_ payload: SEOwnerRecoveryPayload) -> Data { try! JSONEncoder().encode(payload) }
func freshDefaults() -> UserDefaults {
    // Unique isolated test domain; no actual application preferences accessed.
    UserDefaults(suiteName: "SE.OwnerRecoveryRegression.\(UUID().uuidString)")!
}
let good = fixture()
check(good.isValid)
let defaults = freshDefaults()
var credentialWrites = 0
check(SEOwnerRecovery.apply(data: encoded(good), defaults: defaults, writeCredentials: { payload in
    credentialWrites += 1
    check(payload.profiles.count == 3)
    return true
}) == .restored)
check(credentialWrites == 1)
check(defaults.bool(forKey: SEOwnerRecovery.marker))
check(defaults.string(forKey: "SE.H2D.wifiSSID") == good.wifiSSID)
check(defaults.string(forKey: "SE.H2D.printerIP") == "192.0.2.3")
check(defaults.string(forKey: "SE.H2D.printerSerial") == good.selectedSerial)
check(defaults.bool(forKey: "SE.H2D.configurationSaved"))
let restored = try! JSONDecoder().decode([BambuPrinterProfile].self, from: defaults.data(forKey: "SE.Bambu.printerProfiles.v2")!)
check(restored.map(\.kind) == [.a1, .p2s, .h2d])
check(restored.map(\.profileID) == good.profiles.map(\.profileID))
check(!String(data: defaults.data(forKey: "SE.Bambu.printerProfiles.v2")!, encoding: .utf8)!.contains("accessCode"))
check(SEOwnerRecovery.apply(data: encoded(good), defaults: defaults, writeCredentials: { _ in
    credentialWrites += 1; return true
}) == .existingConfiguration)
check(credentialWrites == 1)

for key in ["SE.Bambu.printerProfiles.v2", "SE.Bambu.printerProfiles.v1", "SE.H2D.printerSerial"] {
    let existing = freshDefaults()
    if key.hasSuffix("printerSerial") { existing.set("039KEEP", forKey: key) }
    else { existing.set(Data("[]".utf8), forKey: key) }
    check(SEOwnerRecovery.apply(data: encoded(good), defaults: existing, writeCredentials: { _ in
        fatalError("Existing configuration must never be overwritten")
    }) == .existingConfiguration)
}
let failure = freshDefaults()
check(SEOwnerRecovery.apply(data: encoded(good), defaults: failure, writeCredentials: { _ in false }) == .credentialFailure)
check(failure.data(forKey: "SE.Bambu.printerProfiles.v2") == nil)
check(!failure.bool(forKey: SEOwnerRecovery.marker))

var invalidCases: [SEOwnerRecoveryPayload] = []
var changed = good; changed.schemaVersion = 2; invalidCases.append(changed)
changed = good; changed.wifiSSID = ""; invalidCases.append(changed)
changed = good; changed.wifiSSID = String(repeating: "é", count: 17); invalidCases.append(changed)
changed = good; changed.wifiPassword = ""; invalidCases.append(changed)
changed = good; changed.wifiPassword = String(repeating: "x", count: 65); invalidCases.append(changed)
changed = good; changed.selectedSerial = "UNKNOWN"; invalidCases.append(changed)
changed = good; changed.profiles = []; invalidCases.append(changed)
changed = good; changed.profiles.append(changed.profiles[0]); invalidCases.append(changed)
changed = good; changed.profiles[0].kind = .h2d; invalidCases.append(changed)
changed = good; changed.profiles[0].accessCode = ""; invalidCases.append(changed)
changed = good; changed.profiles[0].accessCode = "!2345678"; invalidCases.append(changed)
changed = good; changed.profiles[0].ip = "256.0.0.1"; invalidCases.append(changed)
changed = good; changed.profiles[0].ip = "printer.local"; invalidCases.append(changed)
changed = good; changed.profiles[0].profileID = ""; invalidCases.append(changed)
changed = good; changed.profiles[0].profileID = changed.profiles[1].profileID; invalidCases.append(changed)
for invalid in invalidCases {
    check(!invalid.isValid)
    check(SEOwnerRecovery.apply(data: encoded(invalid), defaults: freshDefaults(), writeCredentials: { _ in
        fatalError("Invalid payload must not write credentials")
    }) == .invalid)
}
for data in [Data(), Data("not-json".utf8), Data(repeating: 0, count: 65537)] {
    check(SEOwnerRecovery.apply(data: data, defaults: freshDefaults(), writeCredentials: { _ in
        fatalError("Invalid data must not write credentials")
    }) == .invalid)
}
check(SEOwnerRecovery.applyIfPresent() == .absent)
print("Owner recovery regression: \(checks) checks PASS; no hardware/private data")
