package info.inok.app;

import java.io.ByteArrayOutputStream;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * cloud_50 T8 (A-251 (7), Q10): the footer «{page} / {pages} · inok.info» on every page of the Android PDF - the iPhone's footer (A-138
 * parity). Android's print adapter draws no footer, so the written PDF gets one by a PDF INCREMENTAL UPDATE (ISO 32000-1 §7.5.6): the
 * original bytes stay untouched; appended are a Helvetica font, a «q» stream before and a footer stream after each page's own content,
 * the pages rewritten to [q, old, footer] with the font added to their resources, a new xref section and trailer (/Prev). The page's text
 * stays text (a PdfRenderer re-draw would turn it into pictures). Pure Java (no android.*): the JVM test runs it on a Chromium PDF.
 * A file it cannot read (an xref stream, no pages) is returned unchanged - the PDF without numbers, never no PDF.
 */
public final class PdfFooter {
    private PdfFooter() {}

    /** Helvetica's widths (/1000 em) of the characters a footer has; others ~ 556 */
    private static final Map<Character, Integer> W = new HashMap<>();
    static {
        for (char c = '0'; c <= '9'; c++) W.put(c, 556);
        W.put(' ', 278); W.put('/', 278); W.put('·', 278); W.put('.', 278); W.put('i', 222); W.put('n', 556); W.put('o', 556); W.put('k', 500); W.put('f', 278);
    }
    static final float SIZE = 9f, FROM_BOTTOM = 24f;

    static String latin(byte[] b) { return new String(b, StandardCharsets.ISO_8859_1); }

    /** the text of object `n`'s dictionary (up to «stream» / «endobj») from the xref offsets */
    private static String dictOf(String pdf, Map<Integer, Integer> at, int n) {
        Integer o = at.get(n);
        if (o == null) return null;
        int s = pdf.indexOf("obj", o) + 3, e = pdf.indexOf("endobj", s), st = pdf.indexOf("stream", s);
        if (st >= 0 && st < e) e = st;
        return pdf.substring(s, e).trim();
    }
    /** [start, end) of the value of `/key` at the TOP level of a dictionary «<< … >>» (nested dicts / arrays skipped), or null */
    static int[] valueSpan(String d, String key) {
        int depth = 0, i = 0, n = d.length();
        while (i < n) {
            char c = d.charAt(i);
            if (c == '<' && i + 1 < n && d.charAt(i + 1) == '<') { depth++; i += 2; continue; }
            if (c == '>' && i + 1 < n && d.charAt(i + 1) == '>') { depth--; i += 2; continue; }
            if (c == '[' ) { depth++; i++; continue; }
            if (c == ']') { depth--; i++; continue; }
            if (c == '(') { int k = 1; i++; while (i < n && k > 0) { char x = d.charAt(i); if (x == '\\') i++; else if (x == '(') k++; else if (x == ')') k--; i++; } continue; }
            if (c == '/' && depth == 1) {
                int e = i + 1; while (e < n && "/<>[]() \t\r\n%".indexOf(d.charAt(e)) < 0) e++;
                String name = d.substring(i + 1, e);
                if (name.equals(key)) {
                    int v = e; while (v < n && Character.isWhitespace(d.charAt(v))) v++;
                    return new int[] { v, endOfValue(d, v) };
                }
                i = e; continue;
            }
            i++;
        }
        return null;
    }
    /** the end of one PDF value starting at `v`: a dict, an array, a reference «n g R», a name, a number, a string */
    private static int endOfValue(String d, int v) {
        int n = d.length();
        char c = d.charAt(v);
        if (c == '<' || c == '[') {
            int depth = 0, i = v;
            while (i < n) {
                char x = d.charAt(i);
                if (x == '<' && i + 1 < n && d.charAt(i + 1) == '<') { depth++; i += 2; }
                else if (x == '>' && i + 1 < n && d.charAt(i + 1) == '>') { depth--; i += 2; if (depth == 0 && c == '<') return i; }
                else if (x == '[') { depth++; i++; }
                else if (x == ']') { depth--; i++; if (depth == 0 && c == '[') return i; }
                else i++;
            }
            return n;
        }
        // cloud_50 R2 (emulator 49399279578, API 31 + 34: «footer not added: … Integer.intValue() on a null object reference»): `\\G` with
        // find(v) anchors at v on the JVM but NOT in Android's ICU regex -> «/Root 17 0 R» read as «17» -> ref() null -> unboxed. A region
        // + lookingAt() is the same on both
        Matcher r = Pattern.compile("\\d+\\s+\\d+\\s+R").matcher(d);
        r.region(v, n);
        if (r.lookingAt()) return r.end();
        int i = v + 1; while (i < n && "/<>[]() \t\r\n%".indexOf(d.charAt(i)) < 0) i++;
        return i;
    }
    private static String value(String d, String key) { int[] s = valueSpan(d, key); return s == null ? null : d.substring(s[0], s[1]).trim(); }
    private static Integer ref(String v) { if (v == null) return null; Matcher m = Pattern.compile("^(\\d+)\\s+\\d+\\s+R$").matcher(v.trim()); return m.find() ? Integer.valueOf(m.group(1)) : null; }
    private static String replace(String d, int[] s, String with) { return d.substring(0, s[0]) + with + d.substring(s[1]); }
    /** a dict with `entry` («/Name value») added right after its opening «<<» */
    private static String addEntry(String dict, String entry) { int o = dict.indexOf("<<"); return dict.substring(0, o + 2) + entry + " " + dict.substring(o + 2); }

    /** the footer's characters as a PDF literal string in WinAnsi (· = 0xB7) */
    static String literal(String s) {
        StringBuilder b = new StringBuilder("(");
        for (char c : s.toCharArray()) {
            if (c == '(' || c == ')' || c == '\\') b.append('\\').append(c);
            else if (c == '·') b.append("\\267");
            else if (c < 128) b.append(c);
            else b.append('?');
        }
        return b.append(')').toString();
    }
    static float width(String s) { float w = 0; for (char c : s.toCharArray()) w += W.getOrDefault(c, 556); return w * SIZE / 1000f; }

    /** the PDF with «{page} / {pages}{tail}» centred at the bottom of every page; unchanged when it cannot be read */
    public static byte[] stamp(byte[] in, String tail) {
        try { return stampOrThrow(in, tail); } catch (RuntimeException e) { return in; }
    }
    static byte[] stampOrThrow(byte[] in, String tail) {
        String pdf = latin(in);
        int sx = pdf.lastIndexOf("startxref");
        Matcher mx = Pattern.compile("startxref\\s+(\\d+)").matcher(pdf);
        if (sx < 0 || !mx.find(sx)) throw new IllegalStateException("no startxref");
        int prev = Integer.parseInt(mx.group(1));
        // the classic xref sections (following /Prev): the newest offset of every object wins
        Map<Integer, Integer> at = new HashMap<>();
        String trailer = null;
        for (int x = prev; x >= 0; ) {
            if (!pdf.startsWith("xref", x)) throw new IllegalStateException("xref stream");
            int t = pdf.indexOf("trailer", x);
            String[] lines = pdf.substring(x + 4, t).trim().split("\\r?\\n|\\r");
            for (int i = 0; i < lines.length; ) {
                String[] h = lines[i].trim().split("\\s+");
                int first = Integer.parseInt(h[0]), count = Integer.parseInt(h[1]);
                for (int k = 0; k < count; k++) {
                    String[] e = lines[i + 1 + k].trim().split("\\s+");
                    if (e[2].equals("n") && !at.containsKey(first + k)) at.put(first + k, Integer.parseInt(e[0]));
                }
                i += 1 + count;
            }
            String tr = pdf.substring(pdf.indexOf("<<", t), endOfValue(pdf, pdf.indexOf("<<", t)));
            if (trailer == null) trailer = tr;
            Integer p = null; String pv = value(tr, "Prev"); if (pv != null) p = Integer.valueOf(pv.trim());
            x = p == null ? -1 : p;
        }
        int size = Integer.parseInt(value(trailer, "Size"));
        Integer root = ref(value(trailer, "Root"));
        if (root == null) throw new IllegalStateException("no /Root reference: " + value(trailer, "Root"));
        Integer pagesRoot = ref(value(dictOf(pdf, at, root), "Pages"));
        if (pagesRoot == null) throw new IllegalStateException("no /Pages reference");
        List<Integer> pages = new ArrayList<>();
        kids(pdf, at, pagesRoot, pages, 0);
        if (pages.isEmpty()) throw new IllegalStateException("no pages");

        int next = size;
        int font = next++, pre = next++;
        StringBuilder out = new StringBuilder("\n");
        Map<Integer, Integer> offs = new HashMap<>();
        int base = in.length;
        java.util.function.BiConsumer<Integer, String> obj = (n, body) -> { offs.put(n, base + out.length()); out.append(n).append(" 0 obj\n").append(body).append("\nendobj\n"); };
        obj.accept(font, "<</Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding>>");
        obj.accept(pre, stream("q\n"));
        int total = pages.size();
        for (int i = 0; i < total; i++) {
            int pg = pages.get(i);
            String d = dictOf(pdf, at, pg);
            float[] box = mediaBox(pdf, at, pg);
            String text = (i + 1) + " / " + total + tail;
            float x = (box[0] + box[2]) / 2f - width(text) / 2f, y = box[1] + FROM_BOTTOM;
            int foot = next++;
            obj.accept(foot, stream(String.format(java.util.Locale.ROOT, "Q\nq BT /FInok %.1f Tf 0.333 0.333 0.333 rg 1 0 0 1 %.2f %.2f Tm %s Tj ET Q\n", SIZE, x, y, literal(text))));
            // the contents: [q, old…, footer]
            int[] cs = valueSpan(d, "Contents");
            String old = cs == null ? "" : d.substring(cs[0], cs[1]).trim();
            if (old.startsWith("[")) old = old.substring(1, old.length() - 1).trim();
            String contents = "[" + pre + " 0 R " + old + " " + foot + " 0 R]";
            d = cs == null ? addEntry(d, "/Contents " + contents) : replace(d, cs, contents);
            // the resources (own or inherited, inline or a reference) written inline with the font added
            String res = resources(pdf, at, pg);
            String fontV = value(res, "Font");
            Integer fontRef = ref(fontV);
            String fonts = fontV == null ? "<<>>" : fontRef != null ? dictOf(pdf, at, fontRef) : fontV;
            fonts = addEntry(fonts, "/FInok " + font + " 0 R");
            int[] fs = valueSpan(res, "Font");
            res = fs == null ? addEntry(res, "/Font " + fonts) : replace(res, fs, fonts);
            int[] rs = valueSpan(d, "Resources");
            d = rs == null ? addEntry(d, "/Resources " + res) : replace(d, rs, res);
            obj.accept(pg, d);
        }
        int xref = base + out.length();
        out.append("xref\n");
        List<Integer> nums = new ArrayList<>(offs.keySet());
        java.util.Collections.sort(nums);
        for (int n : nums) out.append(n).append(" 1\n").append(String.format(java.util.Locale.ROOT, "%010d 00000 n \n", offs.get(n)));
        String tr = "<</Size " + next + " /Root " + root + " 0 R";
        String info = value(trailer, "Info"); if (info != null) tr += " /Info " + info;
        String id = value(trailer, "ID"); if (id != null) tr += " /ID " + id;
        out.append("trailer\n").append(tr).append(" /Prev ").append(prev).append(">>\nstartxref\n").append(xref).append("\n%%EOF\n");
        ByteArrayOutputStream b = new ByteArrayOutputStream(in.length + out.length());
        b.write(in, 0, in.length);
        byte[] add = out.toString().getBytes(StandardCharsets.ISO_8859_1);
        b.write(add, 0, add.length);
        return b.toByteArray();
    }
    private static String stream(String s) { return "<</Length " + s.getBytes(StandardCharsets.ISO_8859_1).length + ">>\nstream\n" + s + "\nendstream"; }
    private static void kids(String pdf, Map<Integer, Integer> at, int n, List<Integer> out, int depth) {
        if (depth > 32) return;
        String d = dictOf(pdf, at, n);
        String type = value(d, "Type");
        if ("/Page".equals(type)) { out.add(n); return; }
        String k = value(d, "Kids");
        if (k == null) return;
        Matcher m = Pattern.compile("(\\d+)\\s+\\d+\\s+R").matcher(k);
        while (m.find()) kids(pdf, at, Integer.parseInt(m.group(1)), out, depth + 1);
    }
    /** a page attribute, inherited through /Parent when the page has none (ISO 32000-1 §7.7.3.4) */
    private static String inherited(String pdf, Map<Integer, Integer> at, int n, String key) {
        for (int i = 0, cur = n; i < 32; i++) {
            String d = dictOf(pdf, at, cur);
            String v = value(d, key);
            if (v != null) { Integer r = ref(v); return r != null ? dictOrValue(pdf, at, r) : v; }
            Integer p = ref(value(d, "Parent"));
            if (p == null) return null;
            cur = p;
        }
        return null;
    }
    private static String dictOrValue(String pdf, Map<Integer, Integer> at, int r) { return dictOf(pdf, at, r); }
    private static String resources(String pdf, Map<Integer, Integer> at, int n) { String r = inherited(pdf, at, n, "Resources"); return r == null ? "<<>>" : r; }
    private static float[] mediaBox(String pdf, Map<Integer, Integer> at, int n) {
        String v = inherited(pdf, at, n, "MediaBox");
        if (v == null) return new float[] { 0, 0, 595.28f, 841.89f };
        String[] p = v.replace("[", " ").replace("]", " ").trim().split("\\s+");
        return new float[] { Float.parseFloat(p[0]), Float.parseFloat(p[1]), Float.parseFloat(p[2]), Float.parseFloat(p[3]) };
    }
}
