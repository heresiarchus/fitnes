package app.fitnes.journal;

import java.util.Locale;
import java.util.Map;

/** The time of day and the season with their colours, those of the app (scene.json). */
final class Sky {
    enum Phase {
        MORNING, DAY, EVENING, NIGHT;

        /** As the app writes them: morning, day… */
        String id() { return name().toLowerCase(Locale.ROOT); }

        /** The part of the day chosen for good in the app, or null when the colours go by the hour. */
        static Phase named(String id) {
            for (Phase p : values()) if (p.id().equals(id)) return p;
            return null;
        }
    }

    final Phase phase;
    final String season;
    /** The fir has its lights on. */
    final boolean lights;
    final Art art;
    private final Map<String, Integer> colours;
    /** Sky top and bottom, sun, cloud, far and near hill, ground, trail, text over the sky. */
    final int k1, k2, sun, cloud, h1, h2, h3, trail, text;
    /** The nearest hill, where the goals are: itself, its text, the quieter text, the bright colour. */
    final int nav, navInk, navDim, lamp;

    /** Hours at which the sky or what the little man does may change, and midnight, when the day starts from nothing. */
    static final int[] CHANGES = {0, 5, 11, 14, 17, 22, 23};

    static Phase phaseAt(int hour) {
        return hour >= 5 && hour < 11 ? Phase.MORNING : hour >= 11 && hour < 17 ? Phase.DAY : hour >= 17 && hour < 22 ? Phase.EVENING : Phase.NIGHT;
    }

    /** @param date whose season it is, YYYY-MM-DD */
    Sky(Art art, Phase phase, boolean dark, String date) {
        this.art = art; this.phase = phase;
        season = art.season(date); lights = art.lights(date);
        colours = art.colours(dark, phase.id(), season);
        k1 = of("k1"); k2 = of("g0"); sun = of("sun"); cloud = of("cl"); h1 = of("g1"); h2 = of("g2"); h3 = of("g3"); trail = of("tr"); text = of("hi");
        nav = of("nav"); navInk = of("nav-ink"); navDim = of("nav-dim"); lamp = of("lamp");
    }

    /** `#rrggbb` or the name of a colour that depends on the sky. */
    int of(String name) {
        Integer c = colours.get(name);
        return c != null ? c : (int) Long.parseLong("ff" + name.substring(1), 16);
    }

    boolean night() { return phase == Phase.NIGHT; }

    /** Dark enough for a lantern and a fire to throw light. */
    boolean lit() { return phase == Phase.NIGHT || phase == Phase.EVENING; }
}
