package app.fitnes.journal;

import app.fitnes.journal.WidgetState.Kind;

import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.res.Configuration;
import android.net.Uri;
import android.os.Build;
import android.text.format.DateFormat;
import android.util.TypedValue;
import android.view.View;
import android.widget.RemoteViews;

import java.util.Calendar;
import java.util.Date;

/**
 * The widget drawn for one size: whatever it is stretched to gets the layout that fits.
 */
final class WidgetViews {
    /** Height of the ground below the hills, where the goals and the button are. */
    private static final int PANEL_SQUARE = 48, PANEL_WIDE = 58;
    private static final int[] CELLS = {R.id.w_c1, R.id.w_c2, R.id.w_c3}, LABELS = {R.id.w_c1_label, R.id.w_c2_label, R.id.w_c3_label}, VALUES = {R.id.w_c1_value, R.id.w_c2_value, R.id.w_c3_value};
    private static final int[] DAYS = {R.id.w_d1, R.id.w_d2, R.id.w_d3, R.id.w_d4, R.id.w_d5, R.id.w_d6, R.id.w_d7};

    /** @param w the widget's size, dp */
    static RemoteViews build(Context ctx, WidgetState s, float w, float h, Date now) {
        Kind kind = WidgetState.kindOf(w, h);
        Calendar cal = Calendar.getInstance();
        cal.setTime(now);
        Sky sky = Sky.of(Sky.phaseAt(cal.get(Calendar.HOUR_OF_DAY)), dark(ctx, s.theme));
        float density = ctx.getResources().getDisplayMetrics().density;
        float sceneH = kind == Kind.STRIP ? h : kind == Kind.SQUARE ? h - PANEL_SQUARE : kind == Kind.WIDE ? h - PANEL_WIDE : Math.max(118, h * 0.42f);

        RemoteViews v = new RemoteViews(ctx.getPackageName(),
            kind == Kind.STRIP ? R.layout.widget_strip : kind == Kind.SQUARE ? R.layout.widget_square : kind == Kind.WIDE ? R.layout.widget_wide : R.layout.widget_tall);
        v.setImageViewBitmap(R.id.w_scene, Scene.draw(w, h, sceneH, density, sky, s.progress(), radius(ctx)));

        // A large system font must not push the words out of a small widget.
        float zoom = kind == Kind.STRIP ? 1 : Math.min(1.15f, Math.max(1, ctx.getResources().getConfiguration().fontScale));
        text(v, R.id.w_value, s.known ? s.mainText() : s.none, sky.text, (kind == Kind.STRIP ? 27 : kind == Kind.TALL ? 40 : 34) * zoom);
        String start = ctx.getString(R.string.widget_start);
        text(v, R.id.w_sub, !s.known ? start : kind == Kind.STRIP ? s.shortText() : s.subText(), sky.text, 13 * zoom);

        Intent open = new Intent(ctx, MainActivity.class).setAction(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER).setFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        v.setOnClickPendingIntent(R.id.w_root, PendingIntent.getActivity(ctx, 0, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE));
        StringBuilder say = new StringBuilder(s.known ? s.mainText() + " " + s.subText() : start);

        if (kind != Kind.STRIP) {
            String time = s.at == 0 ? "" : s.asOfText(DateFormat.getTimeFormat(ctx).format(new Date(s.at)));
            boolean room = !time.isEmpty() && sceneH >= 118 && kind != Kind.SQUARE;
            v.setViewVisibility(R.id.w_time, room ? View.VISIBLE : View.GONE);
            if (room) text(v, R.id.w_time, time, sky.text, 12 * zoom);

            v.setInt(R.id.w_action_bg, "setColorFilter", sky.band);
            boolean narrow = kind != Kind.SQUARE && w < 290;
            text(v, R.id.w_action, narrow ? "+" : s.action != null ? s.action : ctx.getString(R.string.widget_action), sky.h3, narrow ? 22 : 14);
            v.setContentDescription(R.id.w_action, s.action != null ? s.action : ctx.getString(R.string.widget_action));
            Intent log = new Intent(Intent.ACTION_VIEW, Uri.parse("app.fitnes.journal://log"), ctx, MainActivity.class).setFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            v.setOnClickPendingIntent(R.id.w_action, PendingIntent.getActivity(ctx, 1, log, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE));
        }
        if (kind == Kind.WIDE || kind == Kind.TALL) {
            int room = w < 290 ? 2 : 3;
            for (int i = 0; i < CELLS.length; i++) {
                boolean on = i < room && i < s.others.size();
                // An empty place keeps its width only while a button stands to the right of it.
                v.setViewVisibility(CELLS[i], on ? View.VISIBLE : View.GONE);
                if (!on) continue;
                WidgetState.Goal g = s.others.get(i);
                text(v, LABELS[i], g.label, sky.trail, 12 * zoom);
                text(v, VALUES[i], s.text(g), 0xffffffff, 14 * zoom);
                say.append("; ").append(g.label).append(' ').append(s.text(g));
            }
        }
        if (kind == Kind.TALL) {
            text(v, R.id.w_week_title, s.weekTitle, sky.trail, 12 * zoom);
            float chartH = h - sceneH - PANEL_WIDE - 58;
            v.setImageViewBitmap(R.id.w_week, Scene.week(w - 28, Math.max(24, chartH), density, sky, s.week, s.hasGoal ? s.main.target : 0));
            for (int i = 0; i < DAYS.length; i++) text(v, DAYS[i], s.weekDays[i], i == 6 ? 0xffffffff : sky.trail, 12);
        }
        v.setContentDescription(R.id.w_root, say);
        return v;
    }

    private static void text(RemoteViews v, int id, String s, int color, float dp) {
        v.setTextViewText(id, s);
        v.setTextColor(id, color);
        v.setTextViewTextSize(id, TypedValue.COMPLEX_UNIT_DIP, dp);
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
