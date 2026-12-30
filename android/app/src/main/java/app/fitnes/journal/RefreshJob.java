package app.fitnes.journal;

import android.app.job.JobInfo;
import android.app.job.JobParameters;
import android.app.job.JobScheduler;
import android.app.job.JobService;
import android.content.ComponentName;
import android.content.Context;
import android.content.SharedPreferences;
import android.os.Build;
import android.os.PersistableBundle;
import android.util.Log;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.util.Iterator;

/**
 * About twice an hour the phone brings everything up to date without the app: the watch's
 * numbers, the account, the widget, the evening reminders and the Google table (BackgroundPage).
 * It needs a network; steps alone also come without one (StepsJob). While the app is on the
 * screen it reads by itself, and this waits.
 */
public class RefreshJob extends JobService {
    private static final int REGULAR = 63, NOW = 64;
    private static final long HALF_HOUR = 30 * 60 * 1000L;
    private static final String PREFS = "fitnes_refresh", RUNS = "runs", HOW = "how";
    private static final int KEEP = 8;
    static final String AUTO = "auto", WIDGET = "widget", APP = "app";

    /** One page at a time is enough. */
    private static BackgroundPage running;

    private static SharedPreferences prefs(Context ctx) { return ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE); }

    static boolean wanted(Context ctx) { return StepsJob.on(ctx) && StepsJob.allowed(ctx); }

    private static JobInfo.Builder job(Context ctx, int id) {
        return new JobInfo.Builder(id, new ComponentName(ctx, RefreshJob.class)).setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY);
    }

    /** Keeps the regular round planned while it is wanted, and only then. */
    static void ensure(Context ctx) {
        JobScheduler js = ctx.getSystemService(JobScheduler.class);
        if (js == null) return;
        if (!wanted(ctx)) { js.cancel(REGULAR); js.cancel(NOW); return; }
        if (js.getPendingJob(REGULAR) == null) js.schedule(job(ctx, REGULAR).setPeriodic(HALF_HOUR).setPersisted(true).setRequiresBatteryNotLow(true).build());
    }

    /** A round as soon as the phone lets it: a person has asked for it. */
    static void now(Context ctx, String how) {
        JobScheduler js = ctx.getSystemService(JobScheduler.class);
        if (js == null || !wanted(ctx)) return;
        PersistableBundle x = new PersistableBundle();
        x.putString(HOW, how);
        if (Build.VERSION.SDK_INT >= 31 && js.schedule(job(ctx, NOW).setExtras(x).setExpedited(true).build()) == JobScheduler.RESULT_SUCCESS) return;
        js.schedule(job(ctx, NOW).setExtras(x).setOverrideDeadline(1000).build());
    }

    @Override
    public boolean onStartJob(JobParameters params) {
        String how = params.getExtras().getString(HOW, AUTO);
        if (!wanted(this) || running != null || (AUTO.equals(how) && MainActivity.shown)) return false;
        long from = System.currentTimeMillis();
        BackgroundPage page = running = new BackgroundPage(this);
        page.start((result, parts) -> {
            running = null;
            note(this, from, how, result, parts);
            jobFinished(params, false);
        });
        return running == page;
    }

    /** Android takes the time back: what is already written stays, the rest comes with the next round. */
    @Override
    public boolean onStopJob(JobParameters params) {
        if (running != null) running.finish("slow", null);
        return false;
    }

    /** Remembers how the round went, for the settings page. */
    private static void note(Context ctx, long from, String how, String page, JSONObject parts) {
        try {
            JSONObject run = new JSONObject().put("at", from).put("ms", System.currentTimeMillis() - from).put("how", how).put("page", page);
            if (parts != null) for (Iterator<String> k = parts.keys(); k.hasNext(); ) { String key = k.next(); run.put(key, parts.get(key)); }
            JSONArray next = new JSONArray().put(run), old = runs(ctx);
            for (int i = 0; i < old.length() && next.length() < KEEP; i++) next.put(old.get(i));
            prefs(ctx).edit().putString(RUNS, next.toString()).apply();
            Log.i("Fitnes", "round " + run);
        } catch (JSONException e) {
            Log.w("Fitnes", "round not noted", e);
        }
    }

    /** The latest rounds, newest first. */
    static JSONArray runs(Context ctx) {
        try { return new JSONArray(prefs(ctx).getString(RUNS, "[]")); } catch (JSONException e) { return new JSONArray(); }
    }
}
