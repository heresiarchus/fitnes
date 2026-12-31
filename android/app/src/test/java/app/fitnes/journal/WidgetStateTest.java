package app.fitnes.journal;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

import java.io.InputStream;
import java.nio.charset.StandardCharsets;

/** widget.json is what the app really writes: src/lib/widget.test.ts checks that it is up to date. */
public class WidgetStateTest {
    private static String json() throws Exception {
        try (InputStream in = WidgetStateTest.class.getResourceAsStream("/widget.json")) { return new String(in.readAllBytes(), StandardCharsets.UTF_8); }
    }
    private static final String NB = "\u00a0";

    @Test
    public void readsTheAppsNumbers() throws Exception {
        WidgetState s = WidgetState.read(json(), null, "2026-09-16");
        assertTrue(s.known);
        assertEquals("3" + NB + "400", s.mainText());
        assertEquals("кроків, ще 2" + NB + "600 до прапорця", s.subText());
        assertEquals("кроків із 6" + NB + "000", s.shortText());
        assertEquals(0.5667f, s.progress(), 0.001f);
        assertEquals(2, s.others.size());
        assertEquals("310 ккал", s.text(s.others.get(0)));
        assertEquals("✓ 95 хв", s.text(s.others.get(1)));
        assertEquals("ср", s.weekDays[6]);
        assertEquals(3400, s.week[6], 0);
        assertEquals(7100, s.week[5], 0);
        assertNull(s.week[0]);
        assertEquals("станом на 14:20", s.asOfText("14:20"));
        s.touch = true;
        assertEquals("станом на 14:20  \u21bb", s.asOfText("14:20"));
        s.updating = true;
        assertEquals("оновлюю…", s.asOfText("14:20"));
    }

    @Test
    public void aNewDayStartsFromNothing() throws Exception {
        WidgetState s = WidgetState.read(json(), null, "2026-09-17");
        assertEquals("—", s.mainText());
        assertEquals("кроків, ще 6" + NB + "000 до прапорця", s.subText());
        assertEquals("—", s.text(s.others.get(0)));
        assertEquals("", s.asOfText("14:20"));
        assertEquals(3400, s.week[5], 0);
        assertNull(s.week[6]);
        assertEquals("чт", s.weekDays[6]);
        // Weeks later nothing of the old week is left; a clock set back must not crash either.
        for (String day : new String[]{"2026-10-20", "2026-09-01"}) for (Double v : WidgetState.read(json(), null, day).week) assertNull(v);
    }

    @Test
    public void newerStepsFromThePhoneWin() throws Exception {
        WidgetState s = WidgetState.read(json(), new WidgetState.Fresh("2026-09-16", 1789560000000L + 3600_000L * 9, 6250, 60), "2026-09-16");
        assertEquals("6" + NB + "250", s.mainText());
        assertEquals("кроків: ціль є, і ще +250", s.subText());
        assertEquals("кроків, ціль є", s.shortText());
        assertEquals(1f, s.progress(), 0);
        assertEquals(6250, s.week[6], 0);
        // 95 minutes were written down by hand, the watch saw 60.
        assertEquals("✓ 95 хв", s.text(s.others.get(1)));
    }

    @Test
    public void olderOrForeignStepsDont() throws Exception {
        assertEquals("3" + NB + "400", WidgetState.read(json(), new WidgetState.Fresh("2026-09-16", 1000, 2000, 5), "2026-09-16").mainText());
        assertEquals("3" + NB + "400", WidgetState.read(json(), new WidgetState.Fresh("2026-09-15", Long.MAX_VALUE, 9000, 5), "2026-09-16").mainText());
        assertEquals("the watch is off in the app", "3" + NB + "400",
            WidgetState.read(json().replace("\"auto\": true", "\"auto\": false"), new WidgetState.Fresh("2026-09-16", Long.MAX_VALUE, 9000, 5), "2026-09-16").mainText());
        // The next morning, before the app was opened: the phone's own count.
        assertEquals("812", WidgetState.read(json(), new WidgetState.Fresh("2026-09-17", Long.MAX_VALUE, 812, 5), "2026-09-17").mainText());
    }

    @Test
    public void theLittleManDoesWhatHeDoesInTheApp() throws Exception {
        WidgetState s = WidgetState.read(json(), null, "2026-09-16"), met = WidgetState.read(json(), new WidgetState.Fresh("2026-09-16", Long.MAX_VALUE, 6250, 60), "2026-09-16"), none = WidgetState.read(json(), null, "2026-09-17");
        assertEquals("auto", s.palette);
        for (String[] x : new String[][]{{"4", "sleep", "sleep", "sleep"}, {"9", "wave", "walk", "stretch"}, {"14", "wave", "walk", "sit"}, {"20", "look", "walk", "wave"}, {"23", "sleep", "sleep", "sleep"}}) {
            int hour = Integer.parseInt(x[0]);
            assertEquals(x[1], s.man(hour).pose);
            assertEquals("with the steps the phone counted", x[2], met.man(hour).pose);
            assertEquals("the next day, before the app was opened", x[3], none.man(hour).pose);
        }
        assertFalse(s.man(9).pair);
        assertTrue(WidgetState.read(json().replace("\"pair\": false", "\"pair\": true"), null, "2026-09-16").man(9).pair);
        // The app has written nothing about these days, or is older than the little man.
        for (WidgetState w : new WidgetState[]{WidgetState.read(json(), null, "2026-09-18"), WidgetState.read("{\"men\":{\"2026-09-18\":{\"start\":[1,[]]}}}", null, "2026-09-18"), WidgetState.read("", null, "2026-09-18")}) {
            assertEquals("walk", w.man(9).pose);
            assertEquals("sleep", w.man(23).pose);
        }
    }

    @Test
    public void emptyAndBrokenDataShowNoNumbers() {
        for (String bad : new String[]{null, "", "{", "{\"main\":5}", "{\"main\":{},\"date\":\"x\",\"week\":[1]}"}) {
            WidgetState s = WidgetState.read(bad, null, "2026-09-16");
            assertEquals("—", s.mainText());
            assertEquals(-1, s.progress(), 0);
        }
        assertFalse(WidgetState.read("", null, "2026-09-16").known);
    }

    @Test
    public void numbersInBothLanguages() throws Exception {
        WidgetState uk = WidgetState.read(json(), null, "2026-09-16"), en = WidgetState.read("{\"lang\":\"en\"}", null, "2026-09-16");
        assertEquals("999", uk.number(999, 0));
        assertEquals("1" + NB + "234" + NB + "567", uk.number(1234567, 0));
        assertEquals("4,3", uk.number(4.26, 1));
        assertEquals("12,345", en.number(12345.4, 0));
        assertEquals("4.3", en.number(4.26, 1));
    }

    @Test
    public void everySizeHasItsLayout() {
        assertEquals(WidgetState.Kind.STRIP, WidgetState.kindOf(150, 85));
        assertEquals(WidgetState.Kind.STRIP, WidgetState.kindOf(320, 85));
        assertEquals(WidgetState.Kind.SQUARE, WidgetState.kindOf(150, 180));
        assertEquals(WidgetState.Kind.SQUARE, WidgetState.kindOf(150, 400));
        assertEquals(WidgetState.Kind.WIDE, WidgetState.kindOf(230, 180));
        assertEquals(WidgetState.Kind.TALL, WidgetState.kindOf(320, 280));
    }

    @Test
    public void theSkyChangesAtTheSameHoursAsInTheApp() {
        assertEquals(Sky.Phase.NIGHT, Sky.phaseAt(4));
        assertEquals(Sky.Phase.MORNING, Sky.phaseAt(5));
        assertEquals(Sky.Phase.DAY, Sky.phaseAt(11));
        assertEquals(Sky.Phase.EVENING, Sky.phaseAt(17));
        assertEquals(Sky.Phase.NIGHT, Sky.phaseAt(22));
    }
}
