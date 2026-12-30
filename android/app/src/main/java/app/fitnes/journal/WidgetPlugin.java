package app.fitnes.journal;

import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

/** Hands the app's numbers to the home-screen widget, places widgets, and switches the reading in the background. */
@CapacitorPlugin(name = "FitnesWidget", permissions = @Permission(alias = "background", strings = {StepsJob.PERMISSION}))
public class WidgetPlugin extends Plugin {

    /** json: see src/lib/widget.ts. (The other fields are for shells older than the sizes.) */
    @PluginMethod
    public void update(PluginCall call) {
        write(getContext(), call.getString("json"));
        StepsJob.ensure(getContext());
        RefreshJob.ensure(getContext());
        call.resolve();
    }

    static void write(Context ctx, String json) {
        if (json != null && !json.isEmpty()) FitnesWidget.prefs(ctx).edit().clear().putString(FitnesWidget.JSON, json).apply();
        FitnesWidget.refreshAll(ctx);
    }

    /** Which sizes stand on the home screen, whether the app may add one itself, and the background reading. */
    @PluginMethod
    public void info(PluginCall call) {
        JSObject placed = new JSObject();
        for (FitnesWidget.Size size : FitnesWidget.Size.values()) placed.put(size.id, FitnesWidget.ids(getContext(), size).length);
        JSObject bg = new JSObject();
        bg.put("supported", StepsJob.supported(getContext()));
        bg.put("allowed", StepsJob.allowed(getContext()));
        bg.put("on", StepsJob.on(getContext()));
        WidgetState.Fresh last = StepsJob.last(getContext());
        if (last != null) bg.put("at", last.at);
        bg.put("full", true);
        bg.put("runs", RefreshJob.runs(getContext()));
        JSObject r = new JSObject();
        r.put("canPin", AppWidgetManager.getInstance(getContext()).isRequestPinAppWidgetSupported());
        r.put("placed", placed);
        r.put("background", bg);
        call.resolve(r);
    }

    /** Asks the launcher to put a widget of this size on the home screen; the person confirms there. */
    @PluginMethod
    public void pin(PluginCall call) {
        String id = call.getString("size", "");
        for (FitnesWidget.Size size : FitnesWidget.Size.values()) {
            if (!size.id.equals(id)) continue;
            boolean ok;
            // Refused while the phone's own window from an earlier tap is still open: that one is the answer.
            try { ok = AppWidgetManager.getInstance(getContext()).requestPinAppWidget(new ComponentName(getContext(), size.cls), null, null); } catch (IllegalStateException e) { ok = true; }
            JSObject r = new JSObject();
            r.put("asked", ok);
            call.resolve(r);
            return;
        }
        call.reject("unknown size");
    }

    /** on: true asks for Android's permission first when it is missing; resolves with the final state. */
    @PluginMethod
    public void background(PluginCall call) {
        boolean on = Boolean.TRUE.equals(call.getBoolean("on", false));
        if (on && StepsJob.supported(getContext()) && !StepsJob.allowed(getContext())) {
            requestPermissionForAlias("background", call, "backgroundAnswered");
            return;
        }
        apply(call, on);
    }

    @PermissionCallback
    private void backgroundAnswered(PluginCall call) { apply(call, StepsJob.allowed(getContext())); }

    private void apply(PluginCall call, boolean on) {
        StepsJob.set(getContext(), on && StepsJob.allowed(getContext()));
        RefreshJob.ensure(getContext());
        RefreshJob.now(getContext(), RefreshJob.APP);
        FitnesWidget.refreshAll(getContext());
        info(call);
    }

    /** Everything up to date now, the way the phone does it by itself; `info` tells how it went. */
    @PluginMethod
    public void refresh(PluginCall call) {
        RefreshJob.now(getContext(), RefreshJob.APP);
        call.resolve();
    }

    /** Opens another installed app (Samsung Health), which then syncs its latest data to Health Connect. */
    @PluginMethod
    public void openApp(PluginCall call) {
        String pkg = call.getString("package", "");
        Intent launch = getContext().getPackageManager().getLaunchIntentForPackage(pkg);
        if (launch == null) {
            call.reject("not installed");
            return;
        }
        launch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        getContext().startActivity(launch);
        call.resolve();
    }
}
