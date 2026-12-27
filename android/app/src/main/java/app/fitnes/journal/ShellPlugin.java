package app.fitnes.journal;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.res.Configuration;
import android.net.Uri;
import android.os.Build;
import android.print.PrintAttributes;
import android.print.PrintManager;
import android.util.Base64;

import androidx.activity.result.ActivityResult;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;

/** What a web page can't do by itself inside the app: the start screen, saving a file, printing. */
@CapacitorPlugin(name = "FitnesShell")
public class ShellPlugin extends Plugin {
    private static final String PREFS = "fitnes_look";

    /** Whether the start screen still covers the page. */
    @PluginMethod
    public void start(PluginCall call) {
        MainActivity a = (MainActivity) getActivity();
        a.runOnUiThread(() -> {
            JSObject r = new JSObject();
            r.put("splash", a.splashOn());
            call.resolve(r);
        });
    }

    /** The page is drawn; resolves once the start screen is gone. */
    @PluginMethod
    public void ready(PluginCall call) {
        MainActivity a = (MainActivity) getActivity();
        a.runOnUiThread(() -> a.pageDrawn(call::resolve));
    }

    /** The page's first picture is on the screen. */
    @PluginMethod
    public void seen(PluginCall call) {
        getActivity().runOnUiThread(() -> ((MainActivity) getActivity()).pictureSeen());
        call.resolve();
    }

    /** theme: auto, light or dark; palette: as in the app's settings. The next start opens in these colours. */
    @PluginMethod
    public void look(PluginCall call) {
        String theme = call.getString("theme", "auto"), palette = call.getString("palette", "mint");
        SharedPreferences p = getContext().getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        p.edit().putString("theme", theme).putString("palette", palette).apply();
        Activity a = getActivity();
        int style = id(getContext(), "Splash_" + palette + ("auto".equals(theme) ? "" : "_" + theme), "style");
        a.runOnUiThread(() -> {
            if (Build.VERSION.SDK_INT >= 31 && style != 0) a.getSplashScreen().setSplashScreenTheme(style);
            ((MainActivity) a).paint();
        });
        call.resolve();
    }

    /** Capacitor has just set the bars' icons and with them the phone's own colour behind: puts the app's back. */
    @PluginMethod
    public void bars(PluginCall call) {
        getActivity().runOnUiThread(() -> ((MainActivity) getActivity()).paint());
        call.resolve();
    }

    /** The app's background in the chosen look. */
    static int background(Context ctx) {
        SharedPreferences p = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        String theme = p.getString("theme", "auto");
        boolean night = (ctx.getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES;
        int color = id(ctx, "bg_" + p.getString("palette", "mint") + ("auto".equals(theme) ? night ? "_dark" : "_light" : "_" + theme), "color");
        return ctx.getColor(color != 0 ? color : night ? R.color.bg_mint_dark : R.color.bg_mint_light);
    }

    @SuppressLint("DiscouragedApi")
    private static int id(Context ctx, String name, String type) { return ctx.getResources().getIdentifier(name, type, ctx.getPackageName()); }

    /** Opens the phone's own "save as" window; resolves { saved } (false when it was closed). data: base64. */
    @PluginMethod
    public void saveFile(PluginCall call) {
        String data = call.getString("data", "");
        // Capacitor keeps a call's arguments in the state Android saves while the other window is
        // open, and that state has room for about 1 MB: a long backup would bring the app down.
        call.getData().remove("data");
        execute(() -> {
            try (OutputStream out = new FileOutputStream(waiting())) {
                out.write(Base64.decode(data, Base64.DEFAULT));
            } catch (Exception e) {
                call.reject("not saved", e);
                return;
            }
            Intent i = new Intent(Intent.ACTION_CREATE_DOCUMENT)
                .addCategory(Intent.CATEGORY_OPENABLE)
                .setType(call.getString("mime", "application/octet-stream"))
                .putExtra(Intent.EXTRA_TITLE, call.getString("name", "fitnes"));
            getActivity().runOnUiThread(() -> {
                try { startActivityForResult(call, i, "fileChosen"); } catch (RuntimeException e) { call.reject("no file window", e); }
            });
        });
    }

    /** The file until its place is chosen. */
    private File waiting() { return new File(getContext().getCacheDir(), "to-save"); }

    @ActivityCallback
    private void fileChosen(PluginCall call, ActivityResult result) {
        if (call == null) return;
        Uri to = result.getResultCode() == Activity.RESULT_OK && result.getData() != null ? result.getData().getData() : null;
        JSObject r = new JSObject();
        r.put("saved", to != null);
        execute(() -> {
            File from = waiting();
            if (to == null) { from.delete(); call.resolve(r); return; }
            try (InputStream in = new FileInputStream(from); OutputStream out = getContext().getContentResolver().openOutputStream(to, "wt")) {
                byte[] part = new byte[8192];
                for (int n; (n = in.read(part)) > 0; ) out.write(part, 0, n);
            } catch (Exception e) {
                call.reject("not saved", e);
                return;
            }
            from.delete();
            call.resolve(r);
        });
    }

    /** The phone's print window for this page: a printer, or "save as PDF". */
    @PluginMethod
    public void print(PluginCall call) {
        String name = call.getString("name", "Fitnes");
        Activity a = getActivity();
        a.runOnUiThread(() -> {
            PrintManager pm = (PrintManager) a.getSystemService(Context.PRINT_SERVICE);
            if (pm == null) { call.reject("no printing"); return; }
            pm.print(name, getBridge().getWebView().createPrintDocumentAdapter(name), new PrintAttributes.Builder().build());
            call.resolve();
        });
    }
}
