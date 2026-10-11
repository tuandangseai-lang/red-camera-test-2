import SwiftUI

@main
struct RedCameraTestApp: App {
    init() {
        SEOwnerRecovery.applyIfPresent()
#if targetEnvironment(simulator)
        SEInterfaceCheck.prepareDefaults()
#endif
    }

    var body: some Scene {
        WindowGroup {
            ContentView()
        }
    }
}
