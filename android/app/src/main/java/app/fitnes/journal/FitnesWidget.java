package app.fitnes.journal;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.util.SizeF;
import android.widget.RemoteViews;

import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Calendar;
import java.util.Date;
import java.util.LinkedHashMap;
import java.util.Locale;
import java.util.Map;

/**
 * Home-screen widget: the day's walk to the flag, as on the app's home screen. The list of
 * widgets offers it in several sizes; each can be stretched to any other and is drawn anew for
 * it. This class itself is the 4×2 one: widgets placed before the others existed keep working.
 */
public class FitnesWidget extends AppWidgetProvider {
    static final String PREFS = "fitnes_widget", JSON = "json";
    private static final String TICK = "app.fitnes.journal.WIDGET_TICK", REFRESH = "app.fitnes.journal.WIDGET_REFRESH";
    /** The person has touched the time: until the steps are read, the widget says so. */
    static volatile boolean busy = false;
    private static final long BUSY_MS = 8000;

    /** Two cells by one. */
    public static class Strip extends FitnesWidget { }
    /** Two by two. */
    public static class Square extends FitnesWidget { }
    /** Three by two. */
    public static class Medium extends FitnesWidget { }
    /** Four by three, with the week. */
    public static class Tall extends FitnesWidget { }

    /** Every size on offer: its name for the app, the class, the size in dp until the phone tells the real one. */
    enum Size {
        S2X1("2x1", Strip.class, 150, 80), S2X2("2x2", Square.class, 150, 180), S3X2("3x2", Medium.class, 230, 180), S4X2("4x2", FitnesWidget.class, 320, 180), S4X3("4x3", Tall.class, 320, 280);
        final String id;
        final Class<? extends FitnesWidget> cls;
        final int w, h;
        Size(String id, Class<? extends FitnesWidget> cls, int w, int h) { this.id = id; this.cls = cls; this.w = w; this.h = h; }
    }

    @Override
    public void onUpdate(Context ctx, AppWidgetManager manager, int[] ids) {
        refreshAll(ctx);
        StepsJob.ensure(ctx);
        RefreshJob.ensure(ctx);
    }

    @Override
    public void onAppWidgetOptionsChanged(Context ctx, AppWidgetManager manager, int id, Bundle options) {
        refreshAll(ctx);
    }

    @Override
    public void onReceive(Context ctx, Intent intent) {
        super.onReceive(ctx, intent);
        if (TICK.equals(intent.getAction())) refreshAll(ctx);
        if (REFRESH.equals(intent.getAction())) touched(ctx.getApplicationContext());
    }

    /** The time on the widget was touched: the steps at once, everything else a moment later. */
    private void touched(Context ctx) {
        if (Build.VERSION.SDK_INT < 34 || !RefreshJob.wanted(ctx) || busy) return;
        PendingResult wait = goAsync();
        busy = true;
        refreshAll(ctx);
        RefreshJob.now(ctx, RefreshJob.WIDGET);
        boolean[] over = { false };
        Runnable end = () -> {
            if (over[0]) return;
            over[0] = true;
            busy = false;
            refreshAll(ctx);
            wait.finish();
        };
        new Handler(Looper.getMainLooper()).postDelayed(end, BUSY_MS);
        StepsJob.read(ctx, end);
    }

    static PendingIntent refreshIntent(Context ctx) {
        return PendingIntent.getBroadcast(ctx, 8, new Intent(ctx, FitnesWidget.class).setAction(REFRESH), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    static SharedPreferences prefs(Context ctx) { return ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE); }

    static String today(Date now) { return new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(now); }

    static int[] ids(Context ctx, Size size) { return AppWidgetManager.getInstance(ctx).getAppWidgetIds(new ComponentName(ctx, size.cls)); }

    static boolean placed(Context ctx) {
        for (Size size : Size.values()) if (ids(ctx, size).length > 0) return true;
        return false;
    }

    static WidgetState state(Context ctx, Date now) {
        WidgetState s = WidgetState.read(prefs(ctx).getString(JSON, ""), StepsJob.last(ctx), today(now));
        s.touch = Build.VERSION.SDK_INT >= 34 && RefreshJob.wanted(ctx);
        s.updating = busy;
        return s;
    }

    /** When the app's own code last read the watch today, 0 when it hasn't. */
    static long readAt(Context ctx) { return WidgetState.read(prefs(ctx).getString(JSON, ""), null, today(new Date())).at; }

    static void refreshAll(Context ctx) {
        AppWidgetManager manager = AppWidgetManager.getInstance(ctx);
        Date now = new Date();
        WidgetState s = state(ctx, now);
        boolean any = false;
        for (Size size : Size.values()) {
            for (int id : ids(ctx, size)) {
                any = true;
                manager.updateAppWidget(id, views(ctx, s, manager.getAppWidgetOptions(id), size, now));
            }
        }
        tick(ctx, any, now);
    }

    /** One set of views for each size the launcher may show this widget in (upright and on its side). */
    static RemoteViews views(Context ctx, WidgetState s, Bundle o, Size size, Date now) {
        if (Build.VERSION.SDK_INT >= 31) {
            ArrayList<SizeF> sizes = o.getParcelableArrayList(AppWidgetManager.OPTION_APPWIDGET_SIZES);
            if (sizes != null && !sizes.isEmpty()) {
                Map<SizeF, RemoteViews> all = new LinkedHashMap<>();
                for (SizeF x : sizes) if (all.size() < 3 && x.getWidth() > 0 && x.getHeight() > 0) all.put(x, WidgetViews.build(ctx, s, x.getWidth(), x.getHeight(), now));
                if (!all.isEmpty()) return new RemoteViews(all);
            }
        }
        int minW = o.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH), maxW = o.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_WIDTH);
        int minH = o.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT), maxH = o.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT);
        if (minW <= 0 || maxH <= 0) return WidgetViews.build(ctx, s, size.w, size.h, now);
        RemoteViews upright = WidgetViews.build(ctx, s, minW, maxH, now);
        return maxW > 0 && minH > 0 && (maxW != minW || minH != maxH) ? new RemoteViews(WidgetViews.build(ctx, s, maxW, minH, now), upright) : upright;
    }

    /** At the next change of the sky, and at midnight: an alarm that never wakes a sleeping phone. */
    private static void tick(Context ctx, boolean on, Date now) {
        AlarmManager am = ctx.getSystemService(AlarmManager.class);
        if (am == null) return;
        PendingIntent pi = PendingIntent.getBroadcast(ctx, 7, new Intent(ctx, FitnesWidget.class).setAction(TICK), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        if (!on) { am.cancel(pi); return; }
        long next = Long.MAX_VALUE;
        for (int day = 0; day < 2; day++) {
            for (int h : Sky.CHANGES) {
                Calendar c = Calendar.getInstance();
                c.setTime(now);
                c.add(Calendar.DAY_OF_MONTH, day);
                c.set(Calendar.HOUR_OF_DAY, h); c.set(Calendar.MINUTE, 0); c.set(Calendar.SECOND, 5); c.set(Calendar.MILLISECOND, 0);
                if (c.getTimeInMillis() > now.getTime()) next = Math.min(next, c.getTimeInMillis());
            }
        }
        am.set(AlarmManager.RTC, next, pi);
    }
}
