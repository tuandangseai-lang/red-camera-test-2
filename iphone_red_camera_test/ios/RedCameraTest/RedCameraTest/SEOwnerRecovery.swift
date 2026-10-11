import Foundation

/// Optional, local-only owner configuration. Public builds contain no payload.
/// The recovery resource is added to the unsigned IPA locally, never in CI/Git.
struct SEOwnerRecoveryPayload: Codable {
    struct Printer: Codable {
        var profileID: String
        var kind: BambuPrinterKind
        var ip: String
        var serial: String
        var customName: String?
        var accessCode: String

        var profile: BambuPrinterProfile {
            BambuPrinterProfile(profileID: profileID, kind: kind, ip: ip,
                                serial: serial, customName: customName)
        }
    }

    var schemaVersion: Int
    var backupDate: String
    var wifiSSID: String
    var wifiPassword: String
    var selectedSerial: String
    var profiles: [Printer]

    var isValid: Bool {
        guard schemaVersion == 1, !wifiSSID.isEmpty, wifiSSID.utf8.count <= 32,
              !wifiPassword.isEmpty, wifiPassword.utf8.count <= 64,
              (1...3).contains(profiles.count),
              Set(profiles.map(\.profileID)).count == profiles.count,
              Set(profiles.map(\.serial)).count == profiles.count,
              profiles.contains(where: { $0.serial == selectedSerial }) else { return false }
        return profiles.allSatisfy { printer in
            let octets = printer.ip.split(separator: ".", omittingEmptySubsequences: false)
            let validIP = octets.count == 4 && octets.allSatisfy { octet in
                !octet.isEmpty && octet.allSatisfy { $0.isASCII && $0.isNumber } &&
                    UInt8(octet) != nil
            }
            let validID = !printer.profileID.isEmpty && printer.profileID.count <= 64 &&
                printer.profileID.allSatisfy { $0.isASCII && ($0.isLetter || $0.isNumber || $0 == "-") }
            let validCode = printer.accessCode.count == 8 &&
                printer.accessCode.allSatisfy { $0.isASCII && ($0.isLetter || $0.isNumber) }
            return validIP && validID && validCode && printer.serial.count <= 64 &&
                printer.kind != .unknown && BambuPrinterKind.detect(serial: printer.serial) == printer.kind
        }
    }
}

enum SEOwnerRecovery {
    enum Result: Equatable { case absent, invalid, existingConfiguration, credentialFailure, restored }
    static let marker = "SE.OwnerRecovery.applied.v1"

    @discardableResult
    static func applyIfPresent() -> Result {
        guard let url = Bundle.main.url(forResource: "SEOwnerRecovery", withExtension: "json"),
              let data = try? Data(contentsOf: url) else { return .absent }
        return apply(data: data, defaults: .standard) { payload in
            H2DWiFiPasswordStore.save(payload.wifiPassword)
            for printer in payload.profiles {
                H2DAccessCodeStore.save(printer.accessCode, for: printer.kind)
                H2DAccessCodeStore.save(printer.accessCode, forProfileID: printer.profileID)
            }
            guard H2DWiFiPasswordStore.load() == payload.wifiPassword else { return false }
            return payload.profiles.allSatisfy {
                H2DAccessCodeStore.load(for: $0.profile) == $0.accessCode.lowercased()
            }
        }
    }

    /// No printer commands, BLE actions, network requests, or credential logging.
    /// Existing user configuration wins; the payload is used only after a fresh install.
    @discardableResult
    static func apply(data: Data, defaults: UserDefaults,
                      writeCredentials: (SEOwnerRecoveryPayload) -> Bool) -> Result {
        guard !defaults.bool(forKey: marker),
              defaults.data(forKey: "SE.Bambu.printerProfiles.v2") == nil,
              defaults.data(forKey: "SE.Bambu.printerProfiles.v1") == nil,
              (defaults.string(forKey: "SE.H2D.printerSerial") ?? "").isEmpty else {
            return .existingConfiguration
        }
        guard data.count <= 65536,
              let payload = try? JSONDecoder().decode(SEOwnerRecoveryPayload.self, from: data),
              payload.isValid,
              let selected = payload.profiles.first(where: { $0.serial == payload.selectedSerial }),
              let profileData = try? JSONEncoder().encode(payload.profiles.map(\.profile)) else {
            return .invalid
        }
        guard writeCredentials(payload) else { return .credentialFailure }
        defaults.set(profileData, forKey: "SE.Bambu.printerProfiles.v2")
        defaults.set(payload.wifiSSID, forKey: "SE.H2D.wifiSSID")
        defaults.set(selected.ip, forKey: "SE.H2D.printerIP")
        defaults.set(selected.serial, forKey: "SE.H2D.printerSerial")
        defaults.set(true, forKey: "SE.H2D.configurationSaved")
        defaults.set(payload.backupDate, forKey: "SE.OwnerRecovery.backupDate")
        defaults.set(true, forKey: marker)
        return .restored
    }
}
