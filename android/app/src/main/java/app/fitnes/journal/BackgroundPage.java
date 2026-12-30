package app.fitnes.journal;

import android.annotation.SuppressLint;
import android.app.AlarmManager;
import android.content.Context;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.util.Log;
import android.webkit.JavascriptInterface;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import com.getcapacitor.CapConfig;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * The site's background.html on a page nobody sees: the same storage and the same code as in the
 * app, so what the phone does by itself never differs from what the app does. The page asks the
 * phone for a few things (`call`) and says when it is done. Everything here runs on the main thread.
 */
final class BackgroundPage {
    interface Done {
        /** @param page see BackgroundRun in src/native.ts; `result`: how each part went, or null */
        void done(String page, JSONObject result);
    }

    static final String NAME = "FitnesBackground", FILE = "background.html";
    /** An ordinary round takes a few seconds; slow networks get more, but not without end. */
    private static final long LIMIT_MS = 90_000;
    /** An older saved copy of the site knows nothing of this page. Time for it to fetch the new one. */
    private static final long OLD_MS = 25_000;

    private final Context ctx;
    private final Handler main = new Handler(Looper.getMainLooper());
    private final HealthCalls health;
    private final String url;
    private Done done;
    private WebView page;

    BackgroundPage(Context ctx) {
        this.ctx = ctx.getApplicationContext();
        health = new HealthCalls(this.ctx);
        String site = CapConfig.loadDefault(this.ctx).getServerUrl();
        url = site == null ? null : site + (site.endsWith("/") ? "" : "/") + FILE;
    }

    @SuppressLint({"SetJavaScriptEnabled", "AddJavascriptInterface"})
    void start(Done then) {
        done = then;
        if (url == null) { finish("error", null); return; }
        try {
            page = new WebView(ctx);
        } catch (RuntimeException e) {
            // Android is replacing its web component right now, for one.
            Log.w("Fitnes", "no page in the background", e);
            finish("error", null);
            return;
        }
        WebSettings s = page.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        // Nothing to look at, so nothing to fetch for the eyes.
        s.setLoadsImagesAutomatically(false);
        page.resumeTimers();
        page.addJavascriptInterface(new Phone(), NAME);
        page.setWebViewClient(new WebViewClient() {
            // The page stays where it is: what it may ask the phone for is meant for this site alone.
            @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) { return true; }
            @Override public void onPageFinished(WebView v, String at) {
                if (page == null) return;
                v.evaluateJavascript("!!window.fitnesAnswer", (known) -> { if (!"true".equals(known)) main.postDelayed(() -> finish("old", null), OLD_MS); });
            }
            @Override public void onReceivedError(WebView v, WebResourceRequest r, WebResourceError e) { if (r.isForMainFrame()) finish("offline", null); }
            @Override public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) { finish("error", null); return true; }
        });
        main.postDelayed(() -> finish("slow", null), LIMIT_MS);
        page.loadUrl(url);
    }

    /** Closes the page; only the first reason counts. */
    void finish(String how, JSONObject result) {
        if (done == null) return;
        Done then = done;
        done = null;
        main.removeCallbacksAndMessages(null);
        health.close();
        if (page != null) {
            WebView p = page;
            page = null;
            p.stopLoading();
            p.destroy();
        }
        then.done(how, result);
    }

    private void answer(int id, boolean ok, Object value) {
        main.post(() -> {
            if (page == null) return;
            String v = value == null ? "null" : ok && !(value instanceof String) ? value.toString() : JSONObject.quote(String.valueOf(value));
            page.evaluateJavascript("fitnesAnswer(" + id + "," + ok + "," + v + ")", null);
        });
    }

    /** What the page sees as window.FitnesBackground; called on a thread of the web component. */
    private final class Phone {
        /** What answers here, in the form Capacitor describes its plugins. */
        @JavascriptInterface
        public String plugins() {
            try {
                return new JSONArray()
                    .put(plugin("Health", HealthCalls.METHODS))
                    .put(plugin("FitnesWidget", "update"))
                    .put(plugin("FitnesReminders", "schedule", "clearShown", "permissions"))
                    .put(plugin(NAME, "done")).toString();
            } catch (JSONException e) {
                return "[]";
            }
        }

        @JavascriptInterface
        public void call(int id, String plugin, String method, String json) {
            main.post(() -> {
                if (page == null) return;
                try {
                    JSONObject o = new JSONObject(json);
                    if ("Health".equals(plugin)) {
                        health.call(method, o, new HealthCalls.Done() {
                            @Override public void ok(Object value) { answer(id, true, value); }
                            @Override public void fail(String why) { answer(id, false, why); }
                        });
                    } else if (NAME.equals(plugin)) {
                        finish("ok", o);
                    } else {
                        answer(id, true, own(plugin + "." + method, o));
                    }
                } catch (JSONException | RuntimeException e) {
                    answer(id, false, String.valueOf(e.getMessage()));
                }
            });
        }
    }

    private Object own(String what, JSONObject o) throws JSONException {
        switch (what) {
            case "FitnesWidget.update":
                WidgetPlugin.write(ctx, o.optString("json"));
                return null;
            case "FitnesReminders.clearShown":
                ReminderReceiver.clearShown(ctx);
                return null;
            case "FitnesReminders.schedule":
                JSONArray items = o.optJSONArray("items");
                ReminderReceiver.replaceIfNew(ctx, items == null ? new JSONArray() : items);
                return null;
            case "FitnesReminders.permissions":
                AlarmManager am = ctx.getSystemService(AlarmManager.class);
                return new JSONObject().put("exact", Build.VERSION.SDK_INT < 31 || (am != null && am.canScheduleExactAlarms()));
            default:
                throw new IllegalArgumentException("not available without the screen: " + what);
        }
    }

    private static JSONObject plugin(String name, String... methods) throws JSONException {
        JSONArray m = new JSONArray();
        for (String x : methods) m.put(new JSONObject().put("name", x).put("rtype", "promise"));
        return new JSONObject().put("name", name).put("methods", m);
    }
}
