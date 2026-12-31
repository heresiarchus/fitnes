package app.fitnes.journal;

import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.DashPathEffect;
import android.graphics.LinearGradient;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.RectF;
import android.graphics.Shader;

/**
 * The app's landscape for the widget: the person has walked as much of the path to the flag as
 * the share of the goal that is done. The geometry is that of src/lib/trail.ts and
 * src/components/Landscape.tsx. Everything is drawn in dp.
 */
final class Scene {
    /** The most pixels one picture may have: a widget's pictures travel to the launcher whole. */
    private static final float MAX_PIXELS = 600_000f;
    private static final int STARS = 8;
    private static final float[] STAR_X = {0.72f, 0.78f, 0.95f, 0.9f, 0.67f, 0.74f, 0.93f, 0.97f}, STAR_Y = {0.05f, 0.14f, 0.27f, 0.06f, 0.27f, 0.42f, 0.44f, 0.13f};

    private final float w, h, words;
    private final float[][] lines;
    private final Sky sky;
    private final Paint fill = new Paint(Paint.ANTI_ALIAS_FLAG), line = new Paint(Paint.ANTI_ALIAS_FLAG);

    /** Narrower than this, the sun sits in the corner, away from the number. */
    private static final float SMALL = 200;

    private static float sunR(float w, float h) { return w < SMALL ? Math.max(8, Math.min(12, h * 0.1f)) : h < 110 ? 9 : Math.min(24, h * 0.1f); }

    /** On a low wide strip the sun keeps away from the flag and the person beside it. */
    private static float sunX(float w, float h) { return w < SMALL ? w - 13 - sunR(w, h) : w * (h < 110 ? 0.62f : 0.8f); }

    /** Where the sun begins, dp from the left: the number ends before it. */
    static float sunLeft(float w, float h) { return sunX(w, h) - sunR(w, h); }

    /** The app's figure is 1 at this height of the picture. */
    private static float figure(float h) { return Math.max(0.6f, Math.min(1.1f, h / 156f)); }

    /** From the feet to the top of the hat. Someone with raised hands is drawn a little smaller, not taller. */
    private static final float TALL = 34.5f;

    /** The top of the person's head in the left half of the path, dp: words end above it. */
    static float headTop(float h) { return h * 0.85f - TALL * figure(h); }

    private Scene(float w, float h, Sky sky, float[][] lines) {
        this.w = w; this.h = h; this.sky = sky; this.lines = lines; this.words = lines[lines.length - 1][0];
        line.setStyle(Paint.Style.STROKE);
        line.setStrokeCap(Paint.Cap.ROUND);
        line.setStrokeJoin(Paint.Join.ROUND);
    }

    /**
     * @param w        the widget's width, dp
     * @param h        its height, dp
     * @param sceneH   height of the sky with the hills; below it is the nearest hill with the goals
     * @param progress 0–1, or a negative number when there is no goal: then only the view
     * @param man      who walks there
     * @param lines    the lines of text over the sky from the top down: where each ends, dp from the left and from the top
     * @param radius   of the corners, dp
     */
    static Bitmap draw(float w, float h, float sceneH, float density, Sky sky, float progress, WidgetState.Man man, float[][] lines, float radius) {
        float scale = Math.min(density, (float) Math.sqrt(MAX_PIXELS / (w * h)));
        Bitmap b = Bitmap.createBitmap(Math.max(1, Math.round(w * scale)), Math.max(1, Math.round(h * scale)), Bitmap.Config.ARGB_8888);
        Canvas c = new Canvas(b);
        c.scale(b.getWidth() / w, b.getHeight() / h);
        // Rounded by painting: older launchers don't clip a widget.
        Path round = new Path();
        round.addRoundRect(new RectF(0, 0, w, h), radius, radius, Path.Direction.CW);
        new Scene(w, sceneH, sky, lines).paint(c, progress, man, round, h);
        return b;
    }

    private void paint(Canvas c, float progress, WidgetState.Man man, Path round, float full) {
        // The corners stay smooth because each big shape is painted within the rounded outline.
        Path skyShape = cut(round, rect(0, 0, w, h));
        fill.setShader(new LinearGradient(0, 0, 0, h, sky.k1, sky.k2, Shader.TileMode.CLAMP));
        c.drawPath(skyShape, fill);
        fill.setShader(null);

        boolean night = sky.night(), small = w < SMALL, low = h < 150;
        // The app's own picture is about twice as high: what grows there is this much smaller here.
        float fig = figure(h), k = low ? 1 : Math.max(0.6f, Math.min(1, h / 260f));
        float sx = sunX(w, h), sr = sunR(w, h), sy = small ? 12 + sr : h * (night || sky.phase == Sky.Phase.DAY ? 0.32f : 0.45f);
        if (night) {
            fill.setColor(0xffffffff);
            for (int i = 0; i < STARS; i++) if (free(STAR_X[i] * w, STAR_Y[i] * h)) c.drawCircle(STAR_X[i] * w, STAR_Y[i] * h, 1.1f, fill);
        }
        fill.setColor(sky.sun);
        fill.setAlpha(56);
        c.drawCircle(sx, sy, sr * (small ? 1.5f : 1.9f), fill);
        fill.setAlpha(255);
        if (night) c.drawPath(moon(sx, sy, sr), fill); else c.drawCircle(sx, sy, sr, fill);
        if (!night && !small) {
            fill.setColor(sky.cloud);
            c.drawPath(cloud(sx - w * 0.08f, sy + sr * 1.1f, sr / 24f), fill);
        }

        float len = Math.max(w, 320);
        fill.setColor(sky.h1); c.drawPath(cut(round, hill(0.62f, h * 0.09f, len * 0.13f, 1f)), fill);
        fill.setColor(sky.h2); c.drawPath(cut(round, hill(0.72f, h * 0.07f, len * 0.17f, 3.4f)), fill);
        c.save(); c.clipPath(round);
        for (Art.Place a : sky.art.hill(sky.season, low, sky.lights)) {
            float x = a.x * w, foot = Math.min(hillY(x, 0.72f, h * 0.07f, len * 0.17f, 3.4f), y(x)) + a.y, high = -top(a.art) * a.size * k;
            // Under the words it grows no higher than they end; too small, it isn't there.
            float less = x - 14 * a.size * k < words ? Math.min(1, (foot - headTop(h) - 3) / high) : 1;
            if (less > 0.55f) put(c, a, x, foot, k * less);
        }
        c.restore();
        Path ground = new Path();
        // Not under the nearest hill as well: it would shine out at the round corners.
        float floor = Math.min(full, h + 6);
        ground.moveTo(0, floor);
        for (float x = 0; x < w; x += 4) ground.lineTo(x, y(x));
        ground.lineTo(w, y(w)); ground.lineTo(w, floor); ground.close();
        fill.setColor(sky.h3); c.drawPath(cut(round, ground), fill);

        c.save(); c.clipPath(round);
        if (!low) for (Art.Place a : sky.art.front(sky.season)) put(c, a, a.x * w, y(a.x * w) + a.y * k, k);
        boolean goal = progress >= 0, met = progress >= 1;
        float p = Math.max(0, Math.min(1, progress));
        float fx = x(1), fy = y(fx);
        if (goal) {
            line.setColor(sky.trail);
            line.setAlpha(178); line.setStrokeWidth(2.6f * fig);
            line.setPathEffect(new DashPathEffect(new float[]{0.1f, 7.5f * fig}, 0));
            c.drawPath(walked(1), line);
            line.setPathEffect(null); line.setAlpha(255); line.setStrokeWidth(3.6f * fig);
            if (p > 0) c.drawPath(walked(p), line);
            line.setStrokeWidth(3 * fig);
            c.drawLine(fx, fy, fx, fy - 36 * fig, line);
            c.save(); c.translate(fx, fy); c.scale(fig, fig);
            Path flag = new Path();
            if (met) {
                flag.moveTo(1.5f, -37); flag.cubicTo(9, -41, 15, -33, 25, -37); flag.lineTo(25, -23); flag.cubicTo(15, -19, 9, -27, 1.5f, -23);
            } else {
                flag.moveTo(1.5f, -36); flag.cubicTo(7, -35, 9, -31, 8.5f, -25); flag.cubicTo(8, -20, 10, -18, 8, -15); flag.cubicTo(5, -17, 3, -19, 1.5f, -20);
            }
            flag.close();
            fill.setColor(sky.of("flag")); c.drawPath(flag, fill);
            c.restore();
        }
        person(c, man, p, goal ? fx : -1, fig);
        for (Art.Place a : sky.art.air(sky.season, low, night)) {
            // On a narrow widget the number is where the cranes would fly.
            if (small && a.name.equals("crane")) continue;
            if (free(a.x * w, a.y * h)) put(c, a, a.x * w, a.y * h, k);
        }
        c.restore();

        if (full > h) { fill.setColor(sky.nav); c.drawPath(cut(round, ridge(full)), fill); }
    }

    /** No word is here or right beside: a star or a snowflake there looks like a full stop. */
    private boolean free(float x, float y) {
        for (float[] l : lines) if (y < l[1] + 2) return x > l[0] + 14;
        return true;
    }

    /** The same places as in the app (Picture in Landscape.tsx). `flag` is -1 when there is none. */
    private void person(Canvas c, WidgetState.Man man, float p, float flag, float fig) {
        boolean up = flag >= 0 && p >= 1 && man.pose.equals("walk"), turned = p > 0.5f && sky.art.turns(man.pose);
        String name = up ? "met" : man.pose;
        Art.Shape[] beside = man.pair ? sky.art.figure(sky.season, name + "+") : null, him = sky.lit() ? sky.art.figure(sky.season, name + "Lit") : null;
        if (him == null) him = sky.art.figure(sky.season, name);
        if (him == null) him = sky.art.figure(sky.season, "walk");
        fig *= Math.min(1, TALL / -top(him));
        // By the flag, not inside its pole; a companion at the very start is still in the picture.
        float reach = (turned && beside != null ? 32 : sky.art.reach(name)) * fig, x = flag >= 0 ? Math.min(x(p), flag - reach) : x(p);
        // On a small widget there is no room for two at the end of the words.
        if (beside != null && x - 25 * fig < words && y(x) - TALL * fig < headTop(h) - 2) beside = null;
        if (!turned) x = Math.max(x, (beside != null ? 30 : name.equals("sleep") ? 30 : 0) * fig);
        c.save(); c.translate(x, y(x)); c.scale(turned ? -fig : fig, fig);
        if (beside != null) paint(c, beside);
        paint(c, him);
        c.restore();
    }

    /** The highest point of a drawing that stands at 0, a negative number. */
    private static float top(Art.Shape[] shapes) {
        float top = -1;
        for (Art.Shape s : shapes) for (int i = 1; i < s.at.length; i += 2) top = Math.min(top, s.at[i]);
        return top;
    }

    private void put(Canvas c, Art.Place a, float x, float y, float k) {
        c.save(); c.translate(x, y); c.scale(a.size * k, a.size * k); c.rotate(a.turn);
        paint(c, a.art);
        c.restore();
    }

    private void paint(Canvas c, Art.Shape[] shapes) {
        for (Art.Shape s : shapes) {
            Path d = new Path();
            int i = 0;
            for (char op : s.ops.toCharArray()) {
                if (op == 'M') { d.moveTo(s.at[i], s.at[i + 1]); i += 2; } else if (op == 'L') { d.lineTo(s.at[i], s.at[i + 1]); i += 2; } else if (op == 'Z') d.close();
                else { d.cubicTo(s.at[i], s.at[i + 1], s.at[i + 2], s.at[i + 3], s.at[i + 4], s.at[i + 5]); i += 6; }
            }
            if (!s.fill.isEmpty()) { colour(fill, s.fill, s.alpha); c.drawPath(d, fill); }
            if (!s.stroke.isEmpty()) { colour(line, s.stroke, s.alpha); line.setStrokeWidth(s.width); c.drawPath(d, line); }
        }
    }

    private void colour(Paint p, String name, float alpha) {
        int c = sky.of(name);
        p.setColor(c);
        p.setAlpha(Math.round((c >>> 24) * alpha));
    }

    /** The nearest hill, on it are the goals and the button: a gentle rise under the picture. */
    private Path ridge(float full) {
        Path d = new Path();
        d.moveTo(0, full); d.lineTo(0, h + 2);
        d.cubicTo(w * 0.2f, h + 1.5f, w * 0.3f, h - 4, w * 0.52f, h - 4);
        d.cubicTo(w * 0.72f, h - 4, w * 0.82f, h + 1.5f, w, h + 1);
        d.lineTo(w, full); d.close();
        return d;
    }

    private float x(float p) { return w * 0.07f + w * 0.79f * p; }

    private float y(float x) { float k = x / w; return h * (0.945f - 0.25f * k) - h * 0.035f * (float) Math.sin(k * 9); }

    private Path walked(float p) {
        Path d = new Path();
        int n = Math.max(1, (int) Math.ceil(p * 40));
        for (int i = 0; i <= n; i++) { float x = x(p * i / n); if (i == 0) d.moveTo(x, y(x)); else d.lineTo(x, y(x)); }
        return d;
    }

    private float hillY(float x, float base, float amp, float len, float ph) { return h * base - amp * (float) Math.sin(x / len + ph) - amp * 0.4f * (float) Math.sin((x / len) * 2.3f + ph * 2); }

    private Path hill(float base, float amp, float len, float ph) {
        Path d = new Path();
        d.moveTo(0, h);
        for (float x = 0; ; x += 4) {
            float at = Math.min(x, w);
            d.lineTo(at, hillY(at, base, amp, len, ph));
            if (at >= w) break;
        }
        d.lineTo(w, h); d.close();
        return d;
    }

    private static Path moon(float x, float y, float r) {
        Path a = new Path(), b = new Path();
        a.addCircle(x, y, r, Path.Direction.CW);
        b.addCircle(x + r * 0.45f, y - r * 0.4f, r * 0.82f, Path.Direction.CW);
        a.op(b, Path.Op.DIFFERENCE);
        return a;
    }

    /** M0 0h58a11 11 0 0 0-9-17 17 17 0 0 0-32-3A11 11 0 0 0 0 0Z, as circles on a base. */
    private static Path cloud(float x, float y, float k) {
        Path d = new Path();
        d.addRoundRect(new RectF(x, y - 11 * k, x + 58 * k, y), 11 * k / 2, 11 * k / 2, Path.Direction.CW);
        d.addCircle(x + 11 * k, y - 9 * k, 9 * k, Path.Direction.CW);
        d.addCircle(x + 32 * k, y - 16 * k, 15 * k, Path.Direction.CW);
        d.addCircle(x + 48 * k, y - 9 * k, 9 * k, Path.Direction.CW);
        return d;
    }

    private static Path rect(float l, float t, float r, float b) { Path d = new Path(); d.addRect(l, t, r, b, Path.Direction.CW); return d; }

    private static Path cut(Path round, Path shape) { Path d = new Path(); d.op(round, shape, Path.Op.INTERSECT); return d; }

    /** Seven bars of the main measure, today's in full colour, with the goal as a dashed line. */
    static Bitmap week(float w, float h, float density, Sky sky, Double[] v, double target) {
        float scale = Math.min(density, (float) Math.sqrt(MAX_PIXELS / 2 / (w * h)));
        Bitmap b = Bitmap.createBitmap(Math.max(1, Math.round(w * scale)), Math.max(1, Math.round(h * scale)), Bitmap.Config.ARGB_8888);
        Canvas c = new Canvas(b);
        c.scale(b.getWidth() / w, b.getHeight() / h);
        double top = target;
        for (Double x : v) if (x != null) top = Math.max(top, x);
        if (top <= 0) return b;
        Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
        float step = w / v.length, bar = Math.min(26, step * 0.62f), r = Math.min(5, bar / 3);
        for (int i = 0; i < v.length; i++) {
            if (v[i] == null) continue;
            float bh = Math.max(3, (float) (v[i] / top) * (h - 2)), x = step * i + (step - bar) / 2;
            p.setColor(i == v.length - 1 ? sky.lamp : sky.navDim);
            p.setAlpha(i == v.length - 1 ? 255 : 140);
            c.drawRoundRect(new RectF(x, h - bh, x + bar, h), r, r, p);
        }
        if (target > 0) {
            p.setStyle(Paint.Style.STROKE); p.setStrokeWidth(1.4f); p.setColor(sky.navInk); p.setAlpha(210);
            p.setPathEffect(new DashPathEffect(new float[]{4, 4}, 0));
            float y = h - (float) (target / top) * (h - 2);
            Path d = new Path(); d.moveTo(0, y); d.lineTo(w, y);
            c.drawPath(d, p);
        }
        return b;
    }
}
