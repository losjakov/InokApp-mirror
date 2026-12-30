package info.inok.app;

import java.util.ArrayList;
import java.util.List;

/**
 * A-262 (5) (cloud_51): `TextToSpeech.speak()` refuses a text longer than `getMaxSpeechInputLength()` (4 000) - it returns ERROR and no
 * callback ever comes, so the reading would stand still. ONLY such a step is cut: into pieces as LARGE as the limit allows, each ending at a
 * sentence's end (the owner's word: never a sentence = a paragraph); a sentence longer than the limit at its last space; a word longer than
 * the limit (never seen) hard at the limit. The pieces are one step for the page (one highlight, one «абзац N»). Pure Java: JUnit in the sandbox.
 */
final class SpeechCut {
    private SpeechCut() { }

    static List<String> pieces(String text, int max) {
        List<String> out = new ArrayList<>();
        if (text == null) return out;
        if (max <= 0 || text.length() <= max) { out.add(text); return out; }
        int from = 0, n = text.length();
        while (n - from > max) {
            int end = from + max, cut = -1;
            for (int i = end - 1; i > from; i--) if (sentenceEnd(text, i)) { cut = i + 1; break; }
            if (cut < 0) for (int i = end - 1; i > from; i--) if (Character.isWhitespace(text.charAt(i))) { cut = i; break; }
            if (cut <= from) cut = end;
            String piece = text.substring(from, cut).trim();
            if (!piece.isEmpty()) out.add(piece);
            from = cut;
            while (from < n && Character.isWhitespace(text.charAt(from))) from++;
        }
        String last = text.substring(from).trim();
        if (!last.isEmpty()) out.add(last);
        return out;
    }

    /** where each piece of `pieces(text, max)` stands in the text (the pieces follow one another, only spaces between them) */
    static int[] places(String text, List<String> pieces) {
        int[] at = new int[pieces.size()];
        int from = 0;
        for (int i = 0; i < at.length; i++) {
            int k = text.indexOf(pieces.get(i), from);
            at[i] = Math.max(k, 0);
            from = at[i] + pieces.get(i).length();
        }
        return at;
    }

    /**
     * A-309 (cloud_54): where the sentence that holds the character `at` begins - the voice goes on from there after a pause. In doubt the EARLIER
     * start: no end is a full stop after a word of 1 - 3 letters or digits («св. Миколай», «ст. 5»), nor any mark before a small letter or a digit.
     */
    static int sentenceStart(String text, int at) {
        if (text == null || at <= 0) return 0;
        for (int i = Math.min(at, text.length()) - 1; i > 0; i--) {
            if (!sentenceEnd(text, i) || !surelyEnds(text, i)) continue;
            int from = i + 1;
            while (from < text.length() && Character.isWhitespace(text.charAt(from))) from++;
            if (from <= at && from < text.length()) return from;
        }
        return 0;
    }
    private static boolean surelyEnds(String s, int i) {
        int next = i + 1;
        while (next < s.length() && !Character.isLetterOrDigit(s.charAt(next))) next++;
        if (next < s.length() && !Character.isUpperCase(s.charAt(next))) return false;
        int j = i;
        while (j >= 0 && "»”\")]’".indexOf(s.charAt(j)) >= 0) j--;
        if (j < 0 || s.charAt(j) != '.') return true;
        int e = j - 1; // the word before the full stop («...до Мене».)
        while (e >= 0 && "»”\")]’".indexOf(s.charAt(e)) >= 0) e--;
        int w = e;
        while (w >= 0 && Character.isLetterOrDigit(s.charAt(w))) w--;
        return e - w > 3;
    }

    /** `i` = the last character of a sentence: . ! ? … (closing quotes / brackets after them belong to it) followed by a space */
    private static boolean sentenceEnd(String s, int i) {
        if (i + 1 < s.length() && !Character.isWhitespace(s.charAt(i + 1))) return false;
        int j = i;
        while (j >= 0 && "»”\")]’".indexOf(s.charAt(j)) >= 0) j--;
        return j >= 0 && ".!?…".indexOf(s.charAt(j)) >= 0;
    }
}
