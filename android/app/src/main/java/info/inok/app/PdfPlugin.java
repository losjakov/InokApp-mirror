package info.inok.app;

import android.annotation.SuppressLint;
import android.print.PdfWriter;
import android.print.PrintAttributes;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;

/**
 * cloud_49 T23 (A-232 (3)): «Мої цитати» -> PDF ON the phone - the page the app composed (src/native/quotesPdf.ts, the fonts inside it) loaded
 * into an off-screen WebView (no script, no network: data only) and its print adapter written to cache/shared/<name> (A4); the JS hands the
 * file to the system sheet (fileShare's cache rule, R-72). cloud_50 T8 (A-251 (7)): the print adapter draws no footer, so the written file
 * gets «{page} / {pages} · inok.info» by PdfFooter (an incremental update - the text stays text), the iPhone's footer (A-138).
 */
@CapacitorPlugin(name = "InokPdf")
public class PdfPlugin extends Plugin {
    private WebView busy; // kept alive until written

    @SuppressLint("SetJavaScriptEnabled")
    @PluginMethod public void make(PluginCall call) {
        String html = call.getString("html", "");
        String name = call.getString("name", "quotes.pdf").replaceAll("[^A-Za-z0-9_.-]", "");
        String footer = call.getString("footer", "");
        getActivity().runOnUiThread(() -> {
            WebView wv = new WebView(getContext());
            busy = wv;
            wv.getSettings().setJavaScriptEnabled(false);
            wv.getSettings().setAllowFileAccess(false);
            wv.setWebViewClient(new WebViewClient() {
                private boolean done;
                @Override public void onPageFinished(WebView v, String url) {
                    if (done) return;
                    done = true;
                    v.postDelayed(() -> {
                        File dir = new File(getContext().getCacheDir(), "shared");
                        if (!dir.isDirectory() && !dir.mkdirs()) { call.reject("no folder"); busy = null; return; }
                        File out = new File(dir, name);
                        PrintAttributes attrs = new PrintAttributes.Builder().setMediaSize(PrintAttributes.MediaSize.ISO_A4)
                            .setResolution(new PrintAttributes.Resolution("pdf", "pdf", 600, 600)).setMinMargins(PrintAttributes.Margins.NO_MARGINS).build();
                        PdfWriter.write(v.createPrintDocumentAdapter(name), attrs, out, ok -> {
                            busy = null;
                            if (!ok) { call.reject("pdf failed"); return; }
                            try {
                                byte[] raw = java.nio.file.Files.readAllBytes(out.toPath());
                                java.nio.file.Files.write(out.toPath(), PdfFooter.stamp(raw, footer));
                            } catch (java.io.IOException e) { android.util.Log.w("InokPdf", "footer: " + e.getMessage()); } // the PDF without numbers, never none
                            JSObject o = new JSObject(); o.put("uri", "file://" + out.getAbsolutePath()); call.resolve(o);
                        });
                    }, 400);
                }
            });
            wv.loadDataWithBaseURL(null, html, "text/html", "utf-8", null);
        });
    }
}
