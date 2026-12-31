package app.fitnes.journal;

import app.fitnes.journal.WidgetState.Kind;

import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.res.Configuration;
import android.graphics.Paint;
import android.graphics.Typeface;
import android.net.Uri;
import android.os.Build;
import android.text.format.DateFormat;
import android.util.TypedValue;
import android.view.View;
import android.widget.RemoteViews;

import java.util.ArrayList;
import java.util.Calendar;
import java.util.Date;
import java.util.List;

/**
 * The widget drawn for one size: whatever it is stretched to gets the layout that fits.
 */
final class WidgetViews {
    /** Height of the ground below the hills, where the goals and the button are. */
    private static final int PANEL_SQUARE = 48, PANEL_WIDE = 58;
    /** Space to the left of the words, dp; height of a line for each dp of its size. */
    private static final float LEFT = 14, LINE = 1.18f;
    /** How far below the time a touch still brings newer numbers, dp. */
    private static final int TOUCH = 22;
    private static final int[] CELLS = {R.id.w_c1, R.id.w_c2, R.id.w_c3}, LABELS = {R.id.w_c1_label, R.id.w_c2_label, R.id.w_c3_label}, VALUES = {R.id.w_c1_value, R.id.w_c2_value, R.id.w_c3_value};
    private static final int[] DAYS = {R.id.w_d1, R.id.w_d2, R.id.w_d3, R.id.w_d4, R.id.w_d5, R.id.w_d6, R.id.w_d7};

    /** Height of the sky with the hills in a widget `h` high. */
    static float sceneH(Kind kind, float h) { return kind == Kind.STRIP ? h : kind == Kind.SQUARE ? h - PANEL_SQUARE : kind == Kind.WIDE ? h - PANEL_WIDE : Math.max(126, h * 0.46f); }

    /** @param w the widget's size, dp */
    static RemoteViews build(Context ctx, WidgetState s, float w, float h, Date now) {
        Kind kind = WidgetState.kindOf(w, h);
        Calendar cal = Calendar.getInstance();
        cal.setTime(now);
        int hour = cal.get(Calendar.HOUR_OF_DAY);
        Sky.Phase chosen = Sky.Phase.named(s.palette);
        Sky sky = new Sky(Art.of(ctx), chosen != null ? chosen : Sky.phaseAt(hour), dark(ctx, s.theme), s.today);
        float density = ctx.getResources().getDisplayMetrics().density;
        float sceneH = sceneH(kind, h);

        RemoteViews v = new RemoteViews(ctx.getPackageName(),
            kind == Kind.STRIP ? R.layout.widget_strip : kind == Kind.SQUARE ? R.layout.widget_square : kind == Kind.WIDE ? R.layout.widget_wide : R.layout.widget_tall);
        // The lower the sky, the smaller the words: they must end above the person on the path.
        boolean tight = sceneH < 110;
        // A large system font must not push the words out of a small widget.
        float zoom = tight ? 1 : Math.min(1.15f, Math.max(1, ctx.getResources().getConfiguration().fontScale));
        float top = !tight ? 11 : sceneH < 72 ? 6 : 7, right = w < 200 ? w * 0.14f + 8 : kind == Kind.STRIP ? 12 : 70;
        float big = !tight ? kind == Kind.TALL ? 37 : 34 : sceneH < 72 ? 20 : sceneH < 90 ? 24 : 28, small = (tight ? 12 : 13) * zoom;
        v.setViewPadding(R.id.w_text, Math.round(LEFT * density), Math.round(top * density), Math.round(right * density), 0);
        String main = s.known ? s.mainText() : s.none, start = ctx.getString(R.string.widget_start);
        big = fit(main, big, true, Math.min(Scene.sunLeft(w, sceneH) - 4, w - right) - LEFT);
        text(v, R.id.w_value, main, sky.text, big);
        // The whole sentence where it fits (a tall square has two lines for it), else the short one.
        String sub = s.known ? s.subText() : start, brief = s.known ? s.shortText() : ctx.getString(R.string.widget_start_short);
        float room = w - right - LEFT, line = small * LINE + 2, used = top + big * LINE;
        boolean two = kind == Kind.SQUARE && used + 2 * line <= Scene.headTop(sceneH) + 2;
        if (kind == Kind.STRIP || width(sub, small, false) > (two ? room * 1.7f : room)) sub = brief;
        boolean words = sceneH >= 72;
        v.setViewVisibility(R.id.w_sub, words ? View.VISIBLE : View.GONE);
        if (words) text(v, R.id.w_sub, sub, sky.text, fit(sub, small, false, two ? 999 : room));
        // Where each line over the sky ends, from the left and from the top.
        List<float[]> lines = new ArrayList<>();
        lines.add(new float[]{LEFT + width(main, big, true), used});
        float whole = Math.min(room, width(sub, small, false));
        if (two && width(sub, small, false) > room) { lines.add(new float[]{LEFT + room, used + line}); lines.add(new float[]{LEFT + lastLine(sub, small, room), used + 2 * line}); }
        else if (words) lines.add(new float[]{LEFT + whole, used + line});

        Intent open = new Intent(ctx, MainActivity.class).setAction(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER).setFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        v.setOnClickPendingIntent(R.id.w_root, PendingIntent.getActivity(ctx, 0, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE));
        StringBuilder say = new StringBuilder(s.known ? s.mainText() + " " + s.subText() : start);

        if (kind != Kind.STRIP) {
            String time = s.asOfText(DateFormat.getTimeFormat(ctx).format(new Date(s.at)));
            boolean place = !time.isEmpty() && kind != Kind.SQUARE && used + line + 12 * zoom * LINE + 2 <= Scene.headTop(sceneH) + 2;
            v.setViewVisibility(R.id.w_time, place ? View.VISIBLE : View.GONE);
            if (place) {
                text(v, R.id.w_time, time, sky.text, fit(time, 12 * zoom, false, room));
                lines.add(new float[]{LEFT + Math.min(room, width(time, 12 * zoom, false)), used + line + 12 * zoom * LINE + 2});
                // A finger needs more than a line of small text: the empty sky below it counts too.
                v.setViewPadding(R.id.w_time, 0, 0, 0, s.touch ? Math.round(TOUCH * density) : 0);
                if (s.touch) v.setOnClickPendingIntent(R.id.w_time, FitnesWidget.refreshIntent(ctx));
            }

            v.setInt(R.id.w_action_bg, "setColorFilter", sky.lamp);
            boolean narrow = kind != Kind.SQUARE && w < 290;
            text(v, R.id.w_action, narrow ? "+" : s.action != null ? s.action : ctx.getString(R.string.widget_action), sky.nav, narrow ? 22 : 14);
            v.setContentDescription(R.id.w_action, s.action != null ? s.action : ctx.getString(R.string.widget_action));
            Intent log = new Intent(Intent.ACTION_VIEW, Uri.parse("app.fitnes.journal://log"), ctx, MainActivity.class).setFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            v.setOnClickPendingIntent(R.id.w_action, PendingIntent.getActivity(ctx, 1, log, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE));
        }
        if (kind == Kind.WIDE || kind == Kind.TALL) {
            boolean narrow = w < 290;
            int places = narrow ? 2 : 3, count = Math.min(places, s.others.size());
            String button = s.action != null ? s.action : ctx.getString(R.string.widget_action);
            float cell = (w - LEFT - 8 - (narrow ? 48 : width(button, 14, true) + 28)) / Math.max(1, count) - 6;
            for (int i = 0; i < CELLS.length; i++) {
                boolean on = i < count;
                // With no goals at all an empty place keeps the button at the right edge.
                v.setViewVisibility(CELLS[i], on ? View.VISIBLE : i == 0 ? View.INVISIBLE : View.GONE);
                if (!on) continue;
                WidgetState.Goal g = s.others.get(i);
                text(v, LABELS[i], g.label, sky.navDim, fit(g.label, 12 * zoom, false, cell));
                text(v, VALUES[i], s.text(g), sky.navInk, fit(s.text(g), 14 * zoom, true, cell));
                say.append("; ").append(g.label).append(' ').append(s.text(g));
            }
        }
        if (kind == Kind.TALL) {
            text(v, R.id.w_week_title, s.weekTitle, sky.navDim, 12 * zoom);
            float chartH = h - sceneH - PANEL_WIDE - 58;
            v.setImageViewBitmap(R.id.w_week, Scene.week(w - 28, Math.max(24, chartH), density, sky, s.week, s.hasGoal ? s.main.target : 0));
            for (int i = 0; i < DAYS.length; i++) text(v, DAYS[i], s.weekDays[i], i == 6 ? sky.navInk : sky.navDim, 12);
        }
        v.setImageViewBitmap(R.id.w_scene, Scene.draw(w, h, sceneH, density, sky, s.progress(), s.man(hour), lines.toArray(new float[0][]), radius(ctx)));
        v.setContentDescription(R.id.w_root, say);
        return v;
    }

    private static void text(RemoteViews v, int id, String s, int color, float dp) {
        v.setTextViewText(id, s);
        v.setTextColor(id, color);
        v.setTextViewTextSize(id, TypedValue.COMPLEX_UNIT_DIP, dp);
    }

    /** Width of a line of text in the phone's own font, dp. */
    private static float width(String s, float size, boolean bold) {
        Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
        p.setTypeface(bold ? Typeface.DEFAULT_BOLD : Typeface.DEFAULT);
        p.setTextSize(100);
        // The launcher rounds sizes in its own way: a little to spare.
        return p.measureText(s) * size / 100 * 1.03f;
    }

    /** Width of the last line when the text is wrapped at `room`, dp. */
    private static float lastLine(String s, float size, float room) {
        String line = "";
        for (String word : s.split(" ")) line = line.isEmpty() ? word : width(line + " " + word, size, false) > room ? word : line + " " + word;
        return Math.min(room, width(line, size, false));
    }

    /** The size, or a smaller one when the line would be wider than `room` (never below 10 dp). */
    private static float fit(String s, float size, boolean bold, float room) {
        float w = width(s, size, bold);
        return w <= room ? size : Math.max(10, size * room / w);
    }

    private static boolean dark(Context ctx, String theme) {
        if ("dark".equals(theme)) return true;
        if ("light".equals(theme)) return false;
        return (ctx.getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES;
    }

    /** The phone's own rounding of widgets, dp. */
    private static float radius(Context ctx) {
        if (Build.VERSION.SDK_INT < 31) return 22;
        return ctx.getResources().getDimension(android.R.dimen.system_app_widget_background_radius) / ctx.getResources().getDisplayMetrics().density;
    }

    private WidgetViews() { }
}
