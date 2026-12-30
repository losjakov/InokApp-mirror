import Foundation
import UIKit
import Capacitor

/// cloud_54 (A-306, A-307): an address opened in the phone's own app for it (Google Maps, Waze, YouTube) and in nothing else: `universalLinksOnly` -
/// the system opens it only when an installed app takes this address, else `{ ok: false }` and the page opens the in-app window
/// (src/native/intents.ts `openInApp`): SFSafariViewController never hands a link to an app.
@objc(InokOpenPlugin)
public class InokOpenPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "InokOpenPlugin"
    public let jsName = "InokOpen"
    public let pluginMethods: [CAPPluginMethod] = [CAPPluginMethod(name: "open", returnType: CAPPluginReturnPromise)]

    @objc func open(_ call: CAPPluginCall) {
        guard let url = URL(string: call.getString("url") ?? "") else { call.resolve(["ok": false]); return }
        DispatchQueue.main.async {
            UIApplication.shared.open(url, options: [.universalLinksOnly: true]) { ok in
                CAPLog.print("InokOpen \(url.host ?? ""): \(ok ? "an app takes it" : "no app")")
                call.resolve(["ok": ok])
            }
        }
    }
}
