package info.inok.app;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertTrue;

import java.util.List;
import org.junit.Test;

/** A-262 (5): a step longer than the engine's limit is cut at sentences' ends, as large as allowed; nothing lost, nothing longer */
public class SpeechCutTest {
    private static String sentences(int n) {
        StringBuilder b = new StringBuilder();
        for (int i = 0; i < n; i++) b.append("Речення номер ").append(i).append(" має кілька слів, щоб було довше. ");
        return b.toString().trim();
    }

    @Test public void aShortStepIsWhole() {
        assertEquals(1, SpeechCut.pieces("Коротко.", 4000).size());
        assertEquals(1, SpeechCut.pieces(sentences(70), 4000).size()); // 2 302 = the longest step of today: never cut
    }

    @Test public void aLongStepIsCutAtSentenceEndsNothingLost() {
        String t = sentences(200); // ~10 000 characters
        List<String> p = SpeechCut.pieces(t, 4000);
        assertTrue(p.size() >= 3);
        StringBuilder all = new StringBuilder();
        for (String x : p) {
            assertTrue(x.length() <= 4000);
            assertTrue("ends a sentence: " + x.substring(Math.max(0, x.length() - 10)), x.endsWith("."));
            if (all.length() > 0) all.append(' ');
            all.append(x);
        }
        assertEquals(t, all.toString());
        assertTrue("as large as allowed", p.get(0).length() > 3900);
    }

    @Test public void aSentenceLongerThanTheLimitBreaksAtASpace() {
        StringBuilder b = new StringBuilder();
        for (int i = 0; i < 1200; i++) b.append("слово ");
        List<String> p = SpeechCut.pieces(b.toString().trim(), 4000);
        for (String x : p) { assertTrue(x.length() <= 4000); assertTrue(!x.endsWith(" ")); }
        assertEquals(b.toString().trim().split(" ").length, String.join(" ", p).split(" ").length);
    }

    @Test public void closingQuotesStayWithTheirSentence() {
        String t = "Він сказав: «Ідіть.» " + sentences(150);
        List<String> p = SpeechCut.pieces(t, 4000);
        assertTrue(p.get(0).startsWith("Він сказав: «Ідіть.»"));
    }
}
