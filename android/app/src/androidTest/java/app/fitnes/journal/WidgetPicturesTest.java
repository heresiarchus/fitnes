package app.fitnes.journal;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertTrue;

import android.content.Context;
import android.content.res.Configuration;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.view.View;
import android.view.ViewGroup;
import android.widget.FrameLayout;
import android.widget.TextView;

import androidx.test.ext.junit.runners.AndroidJUnit4;
import androidx.test.platform.app.InstrumentationRegistry;

import org.junit.Test;
import org.junit.runner.RunWith;

import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Date;
import java.util.GregorianCalendar;
import java.util.List;

/**
 * Draws the widget in the sizes launchers really give, at every time of day, and checks that no
 * words are cut off or lie over each other. The pictures stay in files/widgets for a look.
 */
@RunWith(AndroidJUnit4.class)
public class WidgetPicturesTest {
    private static final int[][] SIZES = {{130, 60}, {150, 86}, {340, 86}, {140, 145}, {160, 190}, {160, 300}, {215, 150}, {250, 190}, {340, 190}, {250, 300}, {340, 300}, {420, 420}};
    private final Context app = InstrumentationRegistry.getInstrumentation().getTargetContext();
    private final List<String> faults = new ArrayList<>();

    private String json() throws Exception {
        try (InputStream in = InstrumentationRegistry.getInstrumentation().getContext().getAssets().open("widget.json")) { return new String(in.readAllBytes(), StandardCharsets.UTF_8); }
    }

    private void picture(String name, String json, WidgetState.Fresh fresh, String today, int hour, int w, int h, float font) throws Exception {
        Configuration c = new Configuration(app.getResources().getConfiguration());
        c.fontScale = font;
        Context ctx = app.createConfigurationContext(c);
        Date now = new GregorianCalendar(Integer.parseInt(today.substring(0, 4)), Integer.parseInt(today.substring(5, 7)) - 1, Integer.parseInt(today.substring(8)), hour, 20).getTime();
        WidgetState s = WidgetState.read(json, fresh, today);
        s.touch = true;
        InstrumentationRegistry.getInstrumentation().runOnMainSync(() -> {
            FrameLayout box = new FrameLayout(ctx);
            View v = WidgetViews.build(ctx, s, w, h, now).apply(ctx, box);
            float d = ctx.getResources().getDisplayMetrics().density;
            int pw = Math.round(w * d), ph = Math.round(h * d);
            box.addView(v, new FrameLayout.LayoutParams(pw, ph));
            box.measure(View.MeasureSpec.makeMeasureSpec(pw, View.MeasureSpec.EXACTLY), View.MeasureSpec.makeMeasureSpec(ph, View.MeasureSpec.EXACTLY));
            box.layout(0, 0, pw, ph);
            check(name, box, pw, ph);
            WidgetState.Kind kind = WidgetState.kindOf(w, h);
            View words = box.findViewById(R.id.w_text);
            float sceneH = WidgetViews.sceneH(kind, h);
            View time = box.findViewById(R.id.w_time);
            float end = words.getBottom() - (time != null && time.getVisibility() == View.VISIBLE ? time.getPaddingBottom() : 0);
            if (end / d > Scene.headTop(sceneH) + 3.5f) faults.add(name + ": words end at " + Math.round(end / d) + ", the person's head is at " + Math.round(Scene.headTop(sceneH)));
            Bitmap b = Bitmap.createBitmap(pw, ph, Bitmap.Config.ARGB_8888);
            box.draw(new Canvas(b));
            File dir = new File(app.getFilesDir(), "widgets");
            dir.mkdirs();
            try (FileOutputStream out = new FileOutputStream(new File(dir, name + ".webp"))) { b.compress(Bitmap.CompressFormat.WEBP_LOSSY, 90, out); } catch (Exception e) { throw new RuntimeException(e); }
        });
    }

    /** Every visible text whole, inside the widget, and apart from the others. */
    private void check(String name, ViewGroup box, int w, int h) {
        List<TextView> all = new ArrayList<>();
        collect(box, all);
        List<int[]> places = new ArrayList<>();
        for (TextView t : all) {
            int[] r = {0, 0};
            for (View x = t; x != box; x = (View) x.getParent()) { r[0] += x.getLeft(); r[1] += x.getTop(); }
            int bottom = r[1] + t.getHeight(), textW = 0;
            for (int i = 0; i < t.getLayout().getLineCount(); i++) {
                if (t.getLayout().getEllipsisCount(i) > 0) faults.add(name + ": cut off \"" + t.getText() + "\"");
                textW = Math.max(textW, (int) t.getLayout().getLineWidth(i));
            }
            if (r[0] < 0 || r[1] < 0 || r[0] + t.getWidth() > w || bottom > h) faults.add(name + ": outside \"" + t.getText() + "\" " + r[1] + "–" + bottom + " of " + h);
            int[] p = {r[0], r[1], r[0] + Math.min(t.getWidth(), textW + t.getPaddingLeft()), bottom};
            for (int i = 0; i < places.size(); i++) {
                int[] q = places.get(i);
                if (p[0] < q[2] && q[0] < p[2] && p[1] < q[3] - 1 && q[1] < p[3] - 1) faults.add(name + ": \"" + t.getText() + "\" over \"" + all.get(i).getText() + "\"");
            }
            places.add(p);
        }
    }

    private void collect(ViewGroup g, List<TextView> out) {
        for (int i = 0; i < g.getChildCount(); i++) {
            View v = g.getChildAt(i);
            if (v.getVisibility() != View.VISIBLE) continue;
            if (v instanceof TextView && ((TextView) v).length() > 0) out.add((TextView) v);
            else if (v instanceof ViewGroup) collect((ViewGroup) v, out);
        }
    }

    @Test
    public void everySize() throws Exception {
        String json = json(), full = json.replace("\"v\": 3400", "\"v\": 12650");
        WidgetState.Fresh met = new WidgetState.Fresh("2026-09-16", Long.MAX_VALUE / 2, 14320, 120);
        for (int[] z : SIZES) {
            String at = z[0] + "x" + z[1];
            picture(at + "-day", json, null, "2026-09-16", 14, z[0], z[1], 1);
            picture(at + "-start", json.replace("\"v\": 3400", "\"v\": 1200"), null, "2026-09-16", 10, z[0], z[1], 1);
            picture(at + "-evening-met", full, null, "2026-09-16", 20, z[0], z[1], 1);
            picture(at + "-morning-empty", json, null, "2026-09-17", 8, z[0], z[1], 1);
            picture(at + "-night-big", json, met, "2026-09-16", 23, z[0], z[1], 1.3f);
            picture(at + "-dark", json.replace("\"theme\": \"auto\"", "\"theme\": \"dark\""), null, "2026-09-16", 12, z[0], z[1], 1);
            picture(at + "-new", "", null, "2026-09-16", 12, z[0], z[1], 1);
        }
        assertEquals(String.join("\n", faults), 0, faults.size());
    }

    /** Every season, and everything the little man does: alone and with someone beside them. */
    @Test
    public void everyPose() throws Exception {
        String[] poses = {"walk", "look", "wave", "sit", "stretch", "coffee", "strong", "ill", "duty", "fire", "sleep"}, dates = {"2026-01-10", "2026-04-10", "2026-07-10", "2026-10-10"};
        int[] hours = {9, 14, 19, 23}, steps = {120, 3400, 5700, 7300};
        for (int i = 0; i < poses.length; i++) {
            String date = dates[i % 4], one = "[[0,\"" + poses[i] + "\"]]";
            org.json.JSONObject o = new org.json.JSONObject(json());
            o.put("date", date);
            o.getJSONObject("main").put("v", steps[i / 2 % 4]);
            o.put("men", new org.json.JSONObject("{\"" + date + "\":{\"pair\":" + (i % 2 == 0) + ",\"start\":" + one + ",\"way\":" + one + ",\"met\":" + one + "}}"));
            if (i % 3 == 1) o.put("theme", "dark");
            for (int[] z : new int[][]{{150, 86}, {160, 190}, {340, 190}, {340, 340}}) picture("pose-" + poses[i] + "-" + z[0] + "x" + z[1], o.toString(), null, date, hours[(i + i / 4) % 4], z[0], z[1], 1);
        }
        assertEquals(String.join("\n", faults), 0, faults.size());
    }

    @Test
    public void startScreenColoursExist() {
        for (String p : new String[]{"morning", "day", "evening", "night"})
            for (String end : new String[]{"", "_light", "_dark"}) {
                assertTrue(p + end, app.getResources().getIdentifier("Splash_" + p + end, "style", app.getPackageName()) != 0);
                assertTrue(p + end, app.getResources().getIdentifier("bg_" + p + end, "color", app.getPackageName()) != 0);
            }
    }
}
