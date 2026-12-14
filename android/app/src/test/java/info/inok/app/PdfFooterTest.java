package info.inok.app;

import static org.junit.Assert.assertArrayEquals;
import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertTrue;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.util.Arrays;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import org.junit.Test;

/** cloud_50 T8 (A-251 (7)): «N / M · inok.info» on every page of a Chromium PDF (the same Skia writer as the WebView's print adapter). */
public class PdfFooterTest {
    static byte[] sample() throws Exception {
        try (InputStream in = PdfFooterTest.class.getClassLoader().getResourceAsStream("chromium_8pages.pdf")) {
            ByteArrayOutputStream b = new ByteArrayOutputStream(); byte[] buf = new byte[8192]; int n;
            while ((n = in.read(buf)) > 0) b.write(buf, 0, n);
            return b.toByteArray();
        }
    }

    @Test public void everyPageGetsItsNumberAndTheOriginalBytesStay() throws Exception {
        byte[] in = sample();
        byte[] out = PdfFooter.stamp(in, " · inok.info");
        assertTrue(out.length > in.length);
        assertArrayEquals(in, Arrays.copyOf(out, in.length)); // an incremental update: nothing of the original rewritten
        String s = PdfFooter.latin(out);
        for (int p = 1; p <= 8; p++) assertTrue("page " + p, s.contains("(" + p + " / 8 \\267 inok.info) Tj"));
        assertTrue(s.contains("/BaseFont /Helvetica"));
        // the new xref points at each appended object exactly; the trailer chains to the old one
        Matcher x = Pattern.compile("startxref\\s+(\\d+)\\s+%%EOF\\s*$").matcher(s);
        assertTrue(x.find());
        int xref = Integer.parseInt(x.group(1));
        assertTrue(s.startsWith("xref", xref));
        Matcher e = Pattern.compile("(\\d+) 1\\n(\\d{10}) 00000 n ").matcher(s.substring(xref));
        int seen = 0;
        while (e.find()) { assertTrue(s.startsWith(e.group(1) + " 0 obj", Integer.parseInt(e.group(2)))); seen++; }
        assertEquals(2 + 8 + 8, seen); // font + «q» + 8 footers + 8 pages
        assertTrue(s.substring(xref).contains("/Prev "));
        // every page: [q, its own content, its footer] and the font in its resources
        Matcher pg = Pattern.compile("/Contents \\[\\d+ 0 R \\d+ 0 R \\d+ 0 R\\]").matcher(s.substring(in.length));
        int pages = 0; while (pg.find()) pages++;
        assertEquals(8, pages);
    }

    @Test public void aFileItCannotReadComesBackUnchanged() {
        byte[] junk = "%PDF-1.7 not really".getBytes();
        assertArrayEquals(junk, PdfFooter.stamp(junk, " · inok.info"));
    }

    @Test public void theFooterIsCentredAndWinAnsi() {
        assertEquals("(1 / 3 \\267 inok.info)", PdfFooter.literal("1 / 3 · inok.info"));
        assertEquals("(a\\(b\\))", PdfFooter.literal("a(b)"));
        assertTrue(PdfFooter.width("12 / 12 · inok.info") > 60 && PdfFooter.width("12 / 12 · inok.info") < 100);
    }
}
