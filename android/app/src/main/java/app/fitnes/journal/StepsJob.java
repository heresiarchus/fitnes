package app.fitnes.journal;

import android.app.job.JobInfo;
import android.app.job.JobParameters;
import android.app.job.JobScheduler;
import android.app.job.JobService;
import android.content.ComponentName;
import android.content.Context;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.os.Build;

import androidx.annotation.RequiresApi;

import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.Date;

/**
 * About once an hour the phone reads today's steps by itself, also without a network, so the widget
 * doesn't wait for the app to be opened; the rest comes with RefreshJob. Only while a widget is on the home screen, only when the person has switched
 * it on, and only with Android's permission to read health data in the background.
 */
public class StepsJob extends JobService {
    static final String PERMISSION = "android.permission.health.READ_HEALTH_DATA_IN_BACKGROUND", STEPS = "android.permission.health.READ_STEPS";
    private static final String PREFS = "fitnes_steps";
    private static final int HOURLY = 61, ONCE = 62;
    private static final long HOUR = 60 * 60 * 1000L, FRESH = HOUR / 3;

    static SharedPreferences prefs(Context ctx) { return ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE); }

    /** This Android knows the permission at all (Android 14 with updates, or newer). */
    static boolean supported(Context ctx) {
        if (Build.VERSION.SDK_INT < 34) return false;
        try { ctx.getPackageManager().getPermissionInfo(PERMISSION, 0); return true; } catch (PackageManager.NameNotFoundException e) { return false; }
    }

    static boolean allowed(Context ctx) {
        return supported(ctx) && ctx.checkSelfPermission(PERMISSION) == PackageManager.PERMISSION_GRANTED && ctx.checkSelfPermission(STEPS) == PackageManager.PERMISSION_GRANTED;
    }

    static boolean on(Context ctx) { return prefs(ctx).getBoolean("on", false); }

    static void set(Context ctx, boolean on) {
        // What was counted belongs to the switched-on state: nothing old may come back later.
        prefs(ctx).edit().clear().putBoolean("on", on).apply();
        JobScheduler js = ctx.getSystemService(JobScheduler.class);
        if (js != null && !on) { js.cancel(HOURLY); js.cancel(ONCE); }
        ensure(ctx);
    }

    /** Keeps the hourly reading planned while it is wanted; `once` asks for one right away. */
    static void ensure(Context ctx) {
        JobScheduler js = ctx.getSystemService(JobScheduler.class);
        if (js == null || !on(ctx) || !allowed(ctx) || !FitnesWidget.placed(ctx)) {
            if (js != null) js.cancel(HOURLY);
            return;
        }
        if (js.getPendingJob(HOURLY) != null) return;
        ComponentName me = new ComponentName(ctx, StepsJob.class);
        js.schedule(new JobInfo.Builder(HOURLY, me).setPeriodic(HOUR).setPersisted(true).build());
        js.schedule(new JobInfo.Builder(ONCE, me).setOverrideDeadline(1000).build());
    }

    static WidgetState.Fresh last(Context ctx) {
        SharedPreferences p = prefs(ctx);
        String date = p.getString("date", "");
        return date.isEmpty() || !p.getBoolean("on", false) ? null : new WidgetState.Fresh(date, p.getLong("at", 0), p.getInt("steps", 0), p.getInt("activeMin", 0));
    }

    @Override
    public boolean onStartJob(JobParameters params) {
        if (Build.VERSION.SDK_INT < 34 || !on(this) || !allowed(this) || !FitnesWidget.placed(this)) return false;
        // The app or a whole round (RefreshJob) has just read the watch: nothing to add.
        if (System.currentTimeMillis() - FitnesWidget.readAt(this) < FRESH) return false;
        read(this, () -> jobFinished(params, false));
        return true;
    }

    /** Reads today's steps now and shows them on the widget; `then` runs in any case. */
    @RequiresApi(34)
    static void read(Context ctx, Runnable then) {
        LocalDate day = LocalDate.now();
        Instant from = day.atStartOfDay(ZoneId.systemDefault()).toInstant(), to = day.plusDays(1).atStartOfDay(ZoneId.systemDefault()).toInstant();
        HealthSteps.today(ctx, from, to, ctx.getMainExecutor(), (count) -> {
            // Nothing read (a refusal, or no records yet): the widget keeps what it has.
            if (count != null && on(ctx)) {
                prefs(ctx).edit().putString("date", FitnesWidget.today(Date.from(from))).putLong("at", System.currentTimeMillis()).putInt("steps", count.steps).putInt("activeMin", count.activeMin).apply();
                FitnesWidget.refreshAll(ctx);
            }
            then.run();
        });
    }

    @Override
    public boolean onStopJob(JobParameters params) { return false; }
}
