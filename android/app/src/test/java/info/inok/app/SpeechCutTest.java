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

    /** A-309: the voice goes on from the start of the sentence; `|` = that start, `^` = the word said last */
    private static void from(String marked) {
        String t = marked.replace("|", "").replace("^", "");
        int want = marked.replace("^", "").indexOf('|'), at = marked.replace("|", "").indexOf('^');
        assertEquals(marked, Math.max(want, 0), SpeechCut.sentenceStart(t, at));
    }
    @Test public void goesOnFromTheSentence() {
        from("|Перше речення ^довге. Друге речення.");
        from("Перше речення довге. |Друге ^речення. Третє.");
        from("Перше речення довге. |^Друге речення.");
        from("Навіщо прийшли? |Він ^мовчав.");
        from("Сказав: «Прийдіть до Мене». |І ^пішли.");
        from("Первое предложение… |Второе ^здесь.");
        from("He went away. |— Follow ^me.");
        from("The first sentence. |The second ^one! And more.");
        assertEquals(0, SpeechCut.sentenceStart("Слово", 0));
        assertEquals(0, SpeechCut.sentenceStart(null, 5));
        assertEquals(0, SpeechCut.sentenceStart("Одне речення.", 99));
    }
    @Test public void aDotThatEndsNothing() {
        from("Було давно. |Храм св. Миколая і св. ^Варвари стоїть.");
        from("Читаємо далі. |Див. Мф. 5:13 та ст. 5 ^далі.");
        from("Народився давно. |Прп. Антоний ^прийшов.");
        from("|Митрополит (див. стор. 5) ^сказав.");
        from("Перше речення. |Воно було… ^мабуть, так.");
        from("|«Куди?» — спитав ^він.");
        from("Кінець року. |Настав 1988 рік. 5 ^ченців прийшли.");
        from("The abbot came. |Mr. Smith and St. ^John.");
    }
    @Test public void thePlacesOfThePieces() {
        String t = "Перше речення.  Друге речення. Друге речення. Кінець усього";
        for (int max = 5; max < 70; max++) {
            java.util.List<String> p = SpeechCut.pieces(t, max);
            int[] at = SpeechCut.places(t, p);
            for (int i = 0; i < at.length; i++) {
                assertTrue(t.startsWith(p.get(i), at[i]));
                if (i > 0) assertTrue(t.substring(at[i - 1] + p.get(i - 1).length(), at[i]).trim().isEmpty());
            }
        }
    }
}
