package app.fitnes.journal;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

/**
 * What the widget shows. The app writes its numbers as JSON (src/lib/widget.ts); between openings
 * the phone may have counted newer steps itself (StepsJob). Numbers of an earlier day never
 * pass for today's.
 */
final class WidgetState {
    /** One row high; a square; a wide one with the other goals; a tall one with the week. */
    enum Kind { STRIP, SQUARE, WIDE, TALL }

    /** The layout for a size in dp. */
    static Kind kindOf(float w, float h) {
        if (h < 140) return Kind.STRIP;
        if (w < 200) return Kind.SQUARE;
        return h < 262 ? Kind.WIDE : Kind.TALL;
    }

    /** Less than this share of the goal is no walk yet: BEGUN in src/lib/scene.ts. */
    private static final float BEGUN = 0.05f;

    static final class Goal {
        String metric, label, unit;
        Double value;
        double target;
        int dec;
        /** Minutes written down by hand: the watch's count never shows less. */
        double floor;
        boolean done() { return value != null && value >= target; }
        float share() { return value == null || target <= 0 ? 0 : (float) Math.min(1, value / target); }
    }

    /** Who is on the path: what they do, whether someone is beside them. */
    static final class Man {
        final String pose;
        final boolean pair;
        Man(String pose, boolean pair) { this.pose = pose; this.pair = pair; }
    }

    /** Steps the phone counted without the app. */
    static final class Fresh {
        final String date;
        final long at;
        final int steps, activeMin;
        Fresh(String date, long at, int steps, int activeMin) { this.date = date; this.at = at; this.steps = steps; this.activeMin = activeMin; }
    }

    String lang = "uk", theme = "auto", none = "—", action, left, over, met, metShort, of, unit, asOf, busy, weekTitle;
    /** The colours chosen in the app (a part of the day), or "auto"; the phone's date now. */
    String palette = "auto", today;
    /** Today's line of `men` in src/lib/widget.ts, null when the app hasn't written about this day. */
    private JSONObject man;
    /** The app has written something at least once. */
    boolean known;
    /** The main measure: the goal the path stands for, or plain steps without one. */
    Goal main;
    boolean hasGoal;
    /** The other goals, in the app's order. */
    final List<Goal> others = new ArrayList<>();
    /** The main measure over seven days ending today. */
    final Double[] week = new Double[7];
    final String[] weekDays = new String[7];
    /** When these numbers were taken; 0 when there are none for today. */
    long at;
    /** A touch on the time brings newer numbers; and they are on their way right now. */
    boolean touch, updating;

    /** @param today the phone's date now, YYYY-MM-DD */
    static WidgetState read(String json, Fresh fresh, String today) {
        WidgetState s = new WidgetState();
        JSONObject o;
        try { o = new JSONObject(json == null || json.isEmpty() ? "{}" : json); } catch (JSONException e) { o = new JSONObject(); }
        s.known = o.has("main");
        s.lang = o.optString("lang", "uk");
        s.theme = o.optString("theme", "auto");
        s.palette = o.optString("palette", "auto");
        s.today = today;
        JSONObject men = o.optJSONObject("men");
        s.man = men == null ? null : men.optJSONObject(today);
        s.none = o.optString("none", "—");
        s.action = o.optString("action", null);
        s.left = o.optString("left", "{unit}");
        s.over = o.optString("over", "{unit}");
        s.met = o.optString("met", "{unit}");
        s.metShort = o.optString("metShort", "{unit}");
        s.of = o.optString("of", "{unit}");
        s.unit = o.optString("unit", "");
        s.weekTitle = o.optString("weekTitle", "");
        s.asOf = o.optString("asOf", "{t}");
        s.busy = o.optString("busy", "…");
        s.hasGoal = o.optBoolean("goal", false);
        int gap = daysBetween(o.optString("date", today), today);
        boolean same = gap == 0;
        s.at = same ? o.optLong("at", 0) : 0;
        s.main = goal(o.optJSONObject("main"), same);
        JSONArray g = o.optJSONArray("others");
        for (int i = 0; g != null && i < g.length(); i++) s.others.add(goal(g.optJSONObject(i), same));

        JSONArray w = o.optJSONArray("week"), names = o.optJSONArray("days");
        LocalDate day = LocalDate.parse(today);
        for (int i = 0; i < 7; i++) {
            // The week was written on an earlier day: it moves left by the days passed since.
            int from = i + gap;
            s.week[i] = w != null && gap >= 0 && from < w.length() && !w.isNull(from) ? w.optDouble(from) : null;
            int wd = day.minusDays(6 - i).getDayOfWeek().getValue() % 7;
            s.weekDays[i] = names != null ? names.optString(wd, "") : "";
        }
        // Counted by the phone after the app last wrote, and only when steps come from the watch.
        if (fresh != null && fresh.date.equals(today) && fresh.at > s.at && o.optBoolean("auto", false)) {
            s.at = fresh.at;
            s.put(s.main, fresh);
            for (Goal x : s.others) s.put(x, fresh);
        }
        s.week[6] = s.main.value;
        return s;
    }

    private void put(Goal g, Fresh f) {
        if ("steps".equals(g.metric)) g.value = (double) f.steps;
        else if ("activeMin".equals(g.metric)) g.value = Math.max(f.activeMin, g.floor);
    }

    private static Goal goal(JSONObject o, boolean today) {
        Goal g = new Goal();
        if (o == null) { g.metric = "steps"; g.label = ""; g.unit = ""; return g; }
        g.metric = o.optString("m", "steps");
        g.label = o.optString("label", "");
        g.unit = o.optString("unit", "");
        g.target = o.optDouble("target", 0);
        g.dec = o.optInt("dec", 0);
        g.floor = today ? o.optDouble("floor", 0) : 0;
        g.value = today && o.has("v") && !o.isNull("v") ? o.optDouble("v") : null;
        return g;
    }

    /** Whole days from one date to another; a broken or later date counts as "not today". */
    private static int daysBetween(String from, String to) {
        try { return (int) ChronoUnit.DAYS.between(LocalDate.parse(from), LocalDate.parse(to)); } catch (Exception e) { return 99; }
    }

    /** Share of the main goal for the picture; -1 without a goal. */
    float progress() { return hasGoal ? main.share() : -1; }

    /** What the little man does at this hour, with the steps there are now: manNow in src/lib/widget.ts. */
    Man man(int hour) {
        float share = Math.max(0, progress());
        JSONArray poses = man == null ? null : man.optJSONArray(share >= 1 ? "met" : share < BEGUN ? "start" : "way");
        String pose = hour >= 23 || hour < 5 ? "sleep" : "walk";
        for (int i = 0; poses != null && i < poses.length(); i++) {
            JSONArray from = poses.optJSONArray(i);
            if (from != null && from.optInt(0, 24) <= hour) pose = from.optString(1, pose);
        }
        return new Man(pose, man != null && man.optBoolean("pair", false));
    }

    String mainText() { return main.value == null ? none : number(main.value, main.dec); }

    /** "steps, 2,600 more to the flag", as on the home screen. */
    String subText() {
        if (!hasGoal) return unit;
        double v = main.value == null ? 0 : main.value, gap = main.target - v;
        // The same rounding as the shown numbers, so they always add up.
        double step = Math.pow(10, -main.dec);
        if (Math.abs(gap) < step / 2) return met.replace("{unit}", unit);
        return (gap > 0 ? left : over).replace("{unit}", unit).replace("{n}", number(Math.abs(gap), main.dec));
    }

    /** For the smallest size: "steps of 6,000". */
    String shortText() { return !hasGoal ? unit : (main.done() ? metShort : of).replace("{unit}", unit).replace("{n}", number(main.target, main.dec)); }

    String asOfText(String time) { return updating ? busy : at == 0 ? "" : asOf.replace("{t}", time) + (touch ? "  \u21bb" : ""); }

    String text(Goal g) {
        String v = g.value == null ? none : number(g.value, g.dec);
        return (g.done() ? "✓ " : "") + v + (g.value == null || g.unit.isEmpty() ? "" : " " + g.unit);
    }

    /** 12 345 in Ukrainian, 12,345 in English; fractions with a comma or a dot. */
    String number(double v, int dec) {
        String s = String.format(Locale.US, "%." + dec + "f", v);
        int dot = s.indexOf('.');
        String whole = dot < 0 ? s : s.substring(0, dot), rest = dot < 0 ? "" : s.substring(dot + 1);
        boolean uk = !"en".equals(lang);
        StringBuilder b = new StringBuilder();
        for (int i = 0; i < whole.length(); i++) {
            int restDigits = whole.length() - i;
            if (i > 0 && restDigits % 3 == 0 && Character.isDigit(whole.charAt(i - 1))) b.append(uk ? '\u00a0' : ',');
            b.append(whole.charAt(i));
        }
        return rest.isEmpty() ? b.toString() : b + (uk ? "," : ".") + rest;
    }
}
