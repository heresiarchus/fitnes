package app.fitnes.journal;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertNotNull;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertSame;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

import java.io.FileInputStream;
import java.io.InputStream;

/** The app's drawings as the widget reads them; widgetArt.test.ts checks that the file is up to date. */
public class ArtTest {
    private static final String[] SEASONS = {"winter", "spring", "summer", "autumn"}, POSES = {"walk", "look", "wave", "sit", "stretch", "coffee", "strong", "ill", "duty", "fire", "sleep", "met"};

    private static Art art() throws Exception {
        try (InputStream in = new FileInputStream("src/main/res/raw/scene.json")) { return new Art(in); }
    }

    /** Every outline can be drawn and every colour is known. */
    private static void whole(Art.Shape[] shapes, Sky sky) {
        assertTrue(shapes.length > 0);
        for (Art.Shape s : shapes) {
            int points = 0;
            for (char op : s.ops.toCharArray()) { assertTrue(s.ops, "MLCZ".indexOf(op) >= 0); points += op == 'C' ? 6 : op == 'Z' ? 0 : 2; }
            assertEquals('M', s.ops.charAt(0));
            assertEquals(points, s.at.length);
            assertFalse(s.fill.isEmpty() && s.stroke.isEmpty());
            for (String c : new String[]{s.fill, s.stroke}) if (!c.isEmpty()) sky.of(c);
        }
    }

    @Test
    public void everyDrawingUnderEverySky() throws Exception {
        Art art = art();
        for (int m = 0; m < 4; m++) for (Sky.Phase phase : Sky.Phase.values()) for (boolean dark : new boolean[]{false, true}) {
            Sky sky = new Sky(art, phase, dark, "2026-" + new String[]{"01", "04", "07", "10"}[m] + "-20");
            assertEquals(SEASONS[m], sky.season);
            for (String pose : POSES) {
                whole(art.figure(sky.season, pose), sky);
                for (String more : new String[]{"+", "Lit"}) { Art.Shape[] x = art.figure(sky.season, pose + more); if (x != null) whole(x, sky); }
                assertTrue(art.reach(pose) >= 14);
            }
            for (boolean low : new boolean[]{false, true}) {
                for (Art.Place p : art.hill(sky.season, low, false)) whole(p.art, sky);
                for (Art.Place p : art.air(sky.season, low, sky.night())) whole(p.art, sky);
            }
            for (Art.Place p : art.front(sky.season)) whole(p.art, sky);
            assertEquals("nothing shines through the ground", 255, sky.h3 >>> 24);
        }
    }

    @Test
    public void lanternAndCompany() throws Exception {
        Art art = art();
        assertNotNull(art.figure("winter", "dutyLit"));
        assertNull("a lantern only", art.figure("winter", "walkLit"));
        assertNull("alone in the tent", art.figure("winter", "sleep+"));
        assertSame("the same picture is kept once", art.figure("winter", "walk+"), art.figure("winter", "look+"));
        assertTrue(art.turns("fire"));
        assertFalse(art.turns("walk"));
    }

    @Test
    public void lightsAroundTheNewYear() throws Exception {
        Art art = art();
        for (String d : new String[]{"2026-12-19", "2026-12-31", "2027-01-01", "2027-01-14"}) assertTrue(d, art.lights(d));
        for (String d : new String[]{"2026-12-18", "2027-01-15", "2026-07-01"}) assertFalse(d, art.lights(d));
        int lit = 0;
        for (Art.Place p : art.hill("winter", true, true)) if (p.name.equals("firLights")) lit++;
        assertEquals(1, lit);
        for (Art.Place p : art.hill("autumn", true, true)) assertFalse(p.name.startsWith("fir"));
    }

    @Test
    public void aChosenPartOfTheDay() {
        assertEquals(Sky.Phase.EVENING, Sky.Phase.named("evening"));
        assertNull(Sky.Phase.named("auto"));
        assertNull("a palette of an older app", Sky.Phase.named("mint"));
    }
}
