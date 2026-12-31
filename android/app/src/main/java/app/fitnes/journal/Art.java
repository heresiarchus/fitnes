package app.fitnes.journal;

import android.content.Context;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.Map;

/**
 * The app's own drawings and colours: the little man in all his poses, what grows and falls in
 * each season, the colours of every sky. res/raw/scene.json is written from the app's components
 * and styles by src/lib/widgetArt.tsx, so nothing here is drawn twice.
 */
final class Art {
    /** One outline to paint: M, L, C and Z with their absolute points, the names of its colours ("" for none). */
    static final class Shape {
        final String ops, fill, stroke;
        final float[] at;
        final float width, alpha;

        Shape(JSONArray o) throws JSONException {
            StringBuilder b = new StringBuilder();
            String[] words = o.getString(0).split(" ");
            float[] points = new float[words.length];
            int n = 0;
            for (String w : words) if (Character.isLetter(w.charAt(0))) b.append(w); else points[n++] = Float.parseFloat(w);
            ops = b.toString();
            at = java.util.Arrays.copyOf(points, n);
            fill = o.getString(1); stroke = o.getString(2);
            width = (float) o.getDouble(3); alpha = (float) o.getDouble(4);
        }
    }

    /** Where a drawing stands: shares of the picture or dp, its size and turn. */
    static final class Place {
        final Shape[] art;
        final String name;
        final float x, y, size, turn;

        Place(JSONArray o, Map<String, Shape[]> all) throws JSONException {
            name = o.getString(0); art = all.get(name);
            x = (float) o.getDouble(1); y = (float) o.getDouble(2); size = (float) o.getDouble(3); turn = (float) o.getDouble(4);
        }
    }

    private static Art one;

    /** Read once and kept: the drawings don't change while the app runs. */
    static synchronized Art of(Context ctx) {
        if (one == null) {
            try (InputStream in = ctx.getResources().openRawResource(R.raw.scene)) { one = new Art(in); } catch (IOException | JSONException e) { throw new IllegalStateException(e); }
        }
        return one;
    }

    private final JSONObject all;
    private final Map<String, Shape[]> art = new HashMap<>(), figures = new HashMap<>();

    Art(InputStream in) throws IOException, JSONException {
        java.io.ByteArrayOutputStream b = new java.io.ByteArrayOutputStream();
        byte[] part = new byte[16384];
        for (int n; (n = in.read(part)) > 0; ) b.write(part, 0, n);
        all = new JSONObject(new String(b.toByteArray(), StandardCharsets.UTF_8));
        JSONObject o = all.getJSONObject("art");
        for (java.util.Iterator<String> i = o.keys(); i.hasNext(); ) { String name = i.next(); art.put(name, shapes(o.getJSONArray(name))); }
    }

    private static Shape[] shapes(JSONArray list) throws JSONException {
        Shape[] out = new Shape[list.length()];
        for (int i = 0; i < out.length; i++) out[i] = new Shape(list.getJSONArray(i));
        return out;
    }

    /** @param date YYYY-MM-DD */
    String season(String date) { return all.optJSONArray("seasons").optString(Integer.parseInt(date.substring(5, 7)) - 1); }

    /** The fir has lights around the New Year. */
    boolean lights(String date) {
        JSONArray l = all.optJSONArray("lights");
        String d = date.substring(5);
        return d.compareTo(l.optString(0)) >= 0 || d.compareTo(l.optString(1)) <= 0;
    }

    /** The little man (`walk`), whoever is beside them (`walk+`), with light around (`dutyLit`); null when there is no such drawing. */
    synchronized Shape[] figure(String season, String name) {
        String key = season + " " + name;
        if (figures.containsKey(key)) return figures.get(key);
        JSONObject f = all.optJSONObject("figures").optJSONObject(season);
        // The name of another one: they look the same.
        Object o = f.opt(name);
        Shape[] out = null;
        try { if (o != null) out = o instanceof String ? figure(season, (String) o) : shapes((JSONArray) o); } catch (JSONException e) { throw new IllegalStateException(e); }
        figures.put(key, out);
        return out;
    }

    /** How far from the flag the person in this pose stands. */
    float reach(String pose) { return (float) all.optJSONObject("reach").optDouble(pose, 15); }

    /** Past the middle of the path they look the other way, or the drawing would run into the flag. */
    boolean turns(String pose) {
        JSONArray t = all.optJSONArray("turns");
        for (int i = 0; i < t.length(); i++) if (t.optString(i).equals(pose)) return true;
        return false;
    }

    /** What stands on the nearer hill; `y` is dp below its edge. */
    Place[] hill(String season, boolean low, boolean lights) { return places(lights && season.equals("winter") ? all.optJSONObject("hillLights") : all.optJSONObject("hill").optJSONObject(season), low); }

    /** In front of the path, on the tall picture only; `y` is dp below the path. */
    Place[] front(String season) { return places(all.optJSONObject("front").optJSONArray(season)); }

    /** Snow, petals, leaves, cranes, fireflies; `y` is a share of the height. */
    Place[] air(String season, boolean low, boolean night) { return places(all.optJSONObject(night ? "airNight" : "air").optJSONObject(season), low); }

    private Place[] places(JSONObject o, boolean low) { return places(o.optJSONArray(low ? "low" : "tall")); }

    private Place[] places(JSONArray list) {
        Place[] out = new Place[list.length()];
        try { for (int i = 0; i < out.length; i++) out[i] = new Place(list.getJSONArray(i), art); } catch (JSONException e) { throw new IllegalStateException(e); }
        return out;
    }

    /** The colours of one sky by name. */
    Map<String, Integer> colours(boolean dark, String phase, String season) {
        JSONObject o = all.optJSONObject("colours").optJSONObject(dark ? "dark" : "light").optJSONObject(phase).optJSONObject(season);
        Map<String, Integer> out = new HashMap<>();
        for (java.util.Iterator<String> i = o.keys(); i.hasNext(); ) { String name = i.next(); out.put(name, (int) Long.parseLong(o.optString(name), 16)); }
        return out;
    }
}
