import Foundation
import UIKit
import WebKit
import Capacitor

/// cloud_49 T23 (A-232 (3)): «Мої цитати» -> PDF ON the phone: the page the app composed (src/native/quotesPdf.ts, the fonts inside it) in an
/// off-screen WKWebView -> its print formatter -> UIPrintPageRenderer (A4, the footer «page / pages · inok.info» on every page) ->
/// UIGraphicsPDFRenderer -> Library/Caches/shared/<name>; the JS hands the file to the system sheet.
@objc(InokPdfPlugin)
public class InokPdfPlugin: CAPPlugin, CAPBridgedPlugin, WKNavigationDelegate {
    public let identifier = "InokPdfPlugin"
    public let jsName = "InokPdf"
    public let pluginMethods: [CAPPluginMethod] = [CAPPluginMethod(name: "make", returnType: CAPPluginReturnPromise)]
    private var web: WKWebView?
    private var pending: CAPPluginCall?
    private var name = "quotes.pdf"
    private var footer = ""

    @objc func make(_ call: CAPPluginCall) {
        let html = call.getString("html") ?? ""
        DispatchQueue.main.async {
            self.pending = call
            self.name = String((call.getString("name") ?? "quotes.pdf").filter { $0.isLetter || $0.isNumber || "._-".contains($0) })
            self.footer = call.getString("footer") ?? ""
            let w = WKWebView(frame: CGRect(x: 0, y: 0, width: 595, height: 842))
            w.navigationDelegate = self
            self.web = w
            w.loadHTMLString(html, baseURL: nil)
        }
    }

    public func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.4) { self.render(webView) }
    }
    public func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) { finish(nil) }

    private func render(_ w: WKWebView) {
        let page = CGRect(x: 0, y: 0, width: 595.2, height: 841.8)
        let r = InokFooterRenderer()
        r.footer = footer
        r.footerHeight = 28
        r.addPrintFormatter(w.viewPrintFormatter(), startingAtPageAt: 0)
        r.setValue(page, forKey: "paperRect")
        r.setValue(page.insetBy(dx: 45, dy: 50), forKey: "printableRect")
        r.prepare(forDrawingPages: NSRange(location: 0, length: r.numberOfPages))
        let data = UIGraphicsPDFRenderer(bounds: page).pdfData { ctx in
            for i in 0..<r.numberOfPages { ctx.beginPage(); r.drawPage(at: i, in: ctx.pdfContextBounds) }
        }
        let dir = FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask)[0].appendingPathComponent("shared")
        try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        let url = dir.appendingPathComponent(name)
        finish((try? data.write(to: url)) != nil && data.count > 0 ? url : nil)
    }

    private func finish(_ url: URL?) {
        guard let call = pending else { return }
        pending = nil; web = nil
        if let u = url { call.resolve(["uri": u.absoluteString]) } else { call.reject("pdf failed") }
    }
}

/// the footer «{page} / {pages} · inok.info» (the strings file's line; the words after the numbers come from the page)
final class InokFooterRenderer: UIPrintPageRenderer {
    var footer = ""
    override func drawFooterForPage(at pageIndex: Int, in footerRect: CGRect) {
        let s = "\(pageIndex + 1) / \(numberOfPages)\(footer)" as NSString
        let a: [NSAttributedString.Key: Any] = [.font: UIFont.systemFont(ofSize: 9), .foregroundColor: UIColor.darkGray]
        let size = s.size(withAttributes: a)
        s.draw(at: CGPoint(x: footerRect.midX - size.width / 2, y: footerRect.midY - size.height / 2), withAttributes: a)
    }
}
