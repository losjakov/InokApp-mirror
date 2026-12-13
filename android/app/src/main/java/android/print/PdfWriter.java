package android.print;

import android.os.CancellationSignal;
import android.os.ParcelFileDescriptor;
import java.io.File;

/**
 * cloud_49 T23 (A-232 (3)): a WebView's print adapter written straight to a PDF file (no print dialog). The result callbacks' constructors are
 * not public outside `android.print`, hence this one class in that package (the usual way; the qa / release R8 keeps it as it is referenced).
 */
public final class PdfWriter {
    public interface Done { void done(boolean ok); }
    private PdfWriter() { }

    public static void write(PrintDocumentAdapter a, PrintAttributes attrs, File out, Done d) {
        a.onLayout(null, attrs, null, new PrintDocumentAdapter.LayoutResultCallback() {
            @Override public void onLayoutFinished(PrintDocumentInfo info, boolean changed) {
                ParcelFileDescriptor fd;
                try { fd = ParcelFileDescriptor.open(out, ParcelFileDescriptor.MODE_CREATE | ParcelFileDescriptor.MODE_TRUNCATE | ParcelFileDescriptor.MODE_READ_WRITE); }
                catch (Exception e) { d.done(false); return; }
                final ParcelFileDescriptor f = fd;
                a.onWrite(new PageRange[] { PageRange.ALL_PAGES }, f, new CancellationSignal(), new PrintDocumentAdapter.WriteResultCallback() {
                    @Override public void onWriteFinished(PageRange[] pages) { close(f); d.done(out.length() > 0); }
                    @Override public void onWriteFailed(CharSequence error) { close(f); d.done(false); }
                    @Override public void onWriteCancelled() { close(f); d.done(false); }
                });
            }
            @Override public void onLayoutFailed(CharSequence error) { d.done(false); }
            @Override public void onLayoutCancelled() { d.done(false); }
        }, null);
    }
    private static void close(ParcelFileDescriptor f) { try { f.close(); } catch (Exception ignored) { } }
}
