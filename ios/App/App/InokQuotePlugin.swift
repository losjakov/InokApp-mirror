import Foundation
import UIKit
import WebKit
import Capacitor

#if canImport(Translation)
import SwiftUI
import Translation
#endif

/// A-246 (cloud_50): the reading texts have the app's OWN selection bar; while a selection is inside one (`allow` on) the system's selection
/// menu is emptied there and only there - iOS 16+: `buildMenu(with:)` on the bridge's OWN web view (`InokWebView`) replaces the root menu's
/// children with none; iOS 15: `canPerformAction` false for every action. The old «В цитати» item is gone (one way only).
/// Перекласти: iOS 17.4+ Apple's Translation sheet (`translationPresentation`; the framework is WEAK-linked: OTHER_LDFLAGS -weak_framework
/// Translation, so iOS 15-17.3 start - `translators` answers 0 there and the item is hidden). A-248 (5): `reader` = VoiceOver's state.
@objc(InokQuotePlugin)
public class InokQuotePlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "InokQuotePlugin"
    public let jsName = "InokQuote"
    public let pluginMethods: [CAPPluginMethod] = [CAPPluginMethod(name: "allow", returnType: CAPPluginReturnPromise),
                                                  CAPPluginMethod(name: "reader", returnType: CAPPluginReturnPromise),
                                                  CAPPluginMethod(name: "translators", returnType: CAPPluginReturnPromise),
                                                  CAPPluginMethod(name: "translate", returnType: CAPPluginReturnPromise)]
    static var allowed = false

    /// A-248 (5): VoiceOver on -> a toast with a button stays until closed (iOS has no recommended timeout: 5.5 s)
    @objc func reader(_ call: CAPPluginCall) {
        DispatchQueue.main.async { call.resolve(["on": UIAccessibility.isVoiceOverRunning, "ms": 5500]) }
    }

    @objc func allow(_ call: CAPPluginCall) {
        let on = call.getBool("on") ?? false
        DispatchQueue.main.async { [weak self] in
            InokQuotePlugin.allowed = on
            if on { InokQuotePlugin.hideMenus(self?.bridge?.webView) } // a menu the system showed before the page said «ours»
            call.resolve()
        }
    }
    static func hideMenus(_ web: WKWebView?) {
        if #available(iOS 16.0, *) {
            // cloud_50 R1: the visible menu is REBUILT (buildMenu above = empty), never dismissed - SUSPECT (not yet measured) of T3 «no bar»
            // on every iOS walk of run 7: a dismissal may close the selection with its menu; the walk's facts (sel_facts.js) decide
            web?.scrollView.subviews.forEach { v in v.interactions.compactMap { $0 as? UIEditMenuInteraction }.forEach { $0.reloadVisibleMenu() } }
        } else { UIMenuController.shared.hideMenu() }
    }

    @objc func translators(_ call: CAPPluginCall) {
        if #available(iOS 17.4, *) { call.resolve(["n": InokQuotePlugin.hasTranslation ? 1 : 0]) } else { call.resolve(["n": 0]) }
    }
    static var hasTranslation: Bool {
        #if canImport(Translation)
        return true
        #else
        return false
        #endif
    }

    @objc func translate(_ call: CAPPluginCall) {
        let text = call.getString("text") ?? ""
        #if canImport(Translation)
        if #available(iOS 17.4, *) {
            DispatchQueue.main.async { [weak self] in
                guard let vc = self?.bridge?.viewController else { call.reject("none"); return }
                var host: UIViewController?
                let view = InokTranslateView(text: text) { host?.dismiss(animated: false) }
                let h = UIHostingController(rootView: view)
                h.modalPresentationStyle = .overFullScreen
                h.view.backgroundColor = .clear
                host = h
                vc.present(h, animated: false)
                call.resolve()
            }
            return
        }
        #endif
        call.reject("none")
    }
}

#if canImport(Translation)
/// a clear host whose only content is Apple's translation sheet over the app; closing the sheet closes the host
@available(iOS 17.4, *)
struct InokTranslateView: View {
    let text: String
    let done: () -> Void
    @State private var shown = true
    var body: some View {
        Color.clear
            .translationPresentation(isPresented: $shown, text: text)
            .onChange(of: shown) { _, now in if !now { done() } }
    }
}
#endif

/// the bridge's web view (InokBridgeViewController.webView(with:configuration:)) - only the selection menu differs from WKWebView
final class InokWebView: WKWebView {
    override func buildMenu(with builder: UIMenuBuilder) {
        super.buildMenu(with: builder)
        if #available(iOS 16.0, *), InokQuotePlugin.allowed { builder.replaceChildren(ofMenu: .root) { _ in [] } }
    }
    override func canPerformAction(_ action: Selector, withSender sender: Any?) -> Bool {
        // iOS 15 ONLY (cloud_50 R1): on iOS 16+ the menu is emptied by buildMenu above; a «false for every action» there also answered
        // WebKit's own select: / selectAll: questions while our selection lived - a second long press could not start a new selection
        if #unavailable(iOS 16.0), InokQuotePlugin.allowed { return false }
        return super.canPerformAction(action, withSender: sender)
    }
}
