import Foundation
import UIKit
import WebKit
import Capacitor

/// cloud_49 T19 (A-232 (2), A-233 (6)): «В цитати» in the SYSTEM's selection menu, after «Копіювати» (the system's items kept).
/// iOS 16+: `buildMenu(with:)` overridden on the bridge's OWN web view (`InokWebView`; from iOS 18.2 the web view consumes it unless overridden
/// there); iOS 15: a `UIMenuController` item whose action the web view answers. The page says whether its selection can be quoted and the
/// words (`allow`); a tap dispatches the window event `inok-quote-selection` (src/native/quoteMenu.ts).
@objc(InokQuotePlugin)
public class InokQuotePlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "InokQuotePlugin"
    public let jsName = "InokQuote"
    public let pluginMethods: [CAPPluginMethod] = [CAPPluginMethod(name: "allow", returnType: CAPPluginReturnPromise)]
    static var allowed = false
    static var title = ""

    @objc func allow(_ call: CAPPluginCall) {
        let on = call.getBool("on") ?? false
        let title = call.getString("title") ?? ""
        DispatchQueue.main.async {
            InokQuotePlugin.allowed = on
            InokQuotePlugin.title = title
            if #available(iOS 16.0, *) { } else { InokQuotePlugin.legacyMenu() }
            call.resolve()
        }
    }

    /// iOS 15: the item lives in the shared menu controller; the web view's `canPerformAction` shows it only while allowed
    static func legacyMenu() {
        let sel = #selector(InokWebView.inokQuote(_:))
        var items = (UIMenuController.shared.menuItems ?? []).filter { $0.action != sel }
        if allowed && !title.isEmpty { items.append(UIMenuItem(title: title, action: sel)) }
        UIMenuController.shared.menuItems = items
    }
}

/// the bridge's web view (InokBridgeViewController.webView(with:configuration:)) - only the selection menu differs from WKWebView
final class InokWebView: WKWebView {
    override func buildMenu(with builder: UIMenuBuilder) {
        super.buildMenu(with: builder)
        guard #available(iOS 16.0, *), InokQuotePlugin.allowed, !InokQuotePlugin.title.isEmpty else { return }
        let item = UIAction(title: InokQuotePlugin.title) { [weak self] _ in self?.dispatchQuote() }
        builder.insertSibling(UIMenu(title: "", options: .displayInline, children: [item]), afterMenu: .standardEdit)
    }
    @objc func inokQuote(_ sender: Any?) { dispatchQuote() }
    override func canPerformAction(_ action: Selector, withSender sender: Any?) -> Bool {
        if action == #selector(inokQuote(_:)) { return InokQuotePlugin.allowed }
        return super.canPerformAction(action, withSender: sender)
    }
    private func dispatchQuote() { evaluateJavaScript("window.dispatchEvent(new Event('inok-quote-selection'))", completionHandler: nil) }
}
