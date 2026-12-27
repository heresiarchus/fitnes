package app.fitnes.journal;

import android.content.Intent;
import android.content.res.Configuration;
import android.os.Build;
import android.os.Bundle;
import android.os.SystemClock;
import android.view.View;
import android.webkit.WebView;

import androidx.core.splashscreen.SplashScreen;
import androidx.core.splashscreen.SplashScreenViewProvider;

import com.getcapacitor.BridgeActivity;
import com.getcapacitor.WebViewListener;

import java.util.ArrayList;
import java.util.List;

public class MainActivity extends BridgeActivity {
    /** Set on intents from an evening reminder: show the app over the lock screen and wake the screen. */
    static final String EXTRA_DUE = "fitnes.due";
    /**
     * The start screen waits for the page to draw itself: this long at most, and once the page has
     * loaded, only a little more (an older saved page never says that it is drawn).
     */
    private static final long WAIT_MS = 8000;
    private static final int LOADED_MS = 2000;
    private static final int FADE_MS = 140;
    /** Sometimes Android shows no start screen at all (the app opened by an alarm): then nobody says it has gone. */
    private static final int NO_SPLASH_MS = 700;
    /** The start screen doesn't wait longer than this for the page's first picture. */
    private static final int FIRST_PICTURE_MS = 2500;
    /** From "ready to be drawn" to the page's own word that it is; not every web view gives it. */
    private static final int SEEN_MS = 300;

    /** The page has drawn itself (ShellPlugin.ready). */
    private volatile boolean drawn = false;
    private boolean splash = true, leaving = false, seen = false;
    private Runnable fade = () -> { };
    private final List<Runnable> afterSplash = new ArrayList<>();

    @Override
    public void onCreate(Bundle savedInstanceState) {
        SplashScreen screen = SplashScreen.installSplashScreen(this);
        long until = SystemClock.uptimeMillis() + WAIT_MS;
        screen.setKeepOnScreenCondition(() -> !drawn && SystemClock.uptimeMillis() < until);
        screen.setOnExitAnimationListener(this::leave);
        registerPlugin(ShellPlugin.class);
        registerPlugin(WidgetPlugin.class);
        registerPlugin(ReminderPlugin.class);
        super.onCreate(savedInstanceState);
        getBridge().addWebViewListener(new WebViewListener() {
            @Override public void onPageLoaded(WebView page) { page.postDelayed(() -> drawn = true, LOADED_MS); }
            // No network and no saved page: what the browser says about it must not stay hidden.
            @Override public void onReceivedError(WebView page) { drawn = true; }
        });
        // After Capacitor's own start, which paints the bars in the phone's theme.
        getWindow().getDecorView().post(this::paint);
        StepsJob.ensure(this);
    }

    /**
     * The page couldn't draw while the start screen was up, and its first picture takes a moment
     * more. So the start screen stays on top until that picture is there (Android says when it is
     * ready, the page when it is on the screen); otherwise the mark blinks.
     */
    private void leave(SplashScreenViewProvider screen) {
        leaving = true;
        android.util.Log.i("FitnesStart", "leave, seen=" + seen);
        View over = screen.getView();
        fade = () -> {
            fade = () -> { };
            android.util.Log.i("FitnesStart", "fade");
            over.animate().alpha(0).setDuration(FADE_MS).withEndAction(() -> { screen.remove(); gone(); }).start();
        };
        over.postDelayed(() -> fade.run(), FIRST_PICTURE_MS);
        WebView page = getBridge().getWebView();
        page.postVisualStateCallback(0, new WebView.VisualStateCallback() {
            @Override public void onComplete(long id) { android.util.Log.i("FitnesStart", "visual"); if (seen) fade.run(); else over.postDelayed(() -> fade.run(), SEEN_MS); }
        });
    }

    /** The page's first picture is on the screen (under the start screen). */
    void pictureSeen() {
        seen = true;
        android.util.Log.i("FitnesStart", "seen");
        fade.run();
    }

    /** The app's own background until the page is drawn, and behind the phone's bars where the page doesn't reach them. */
    void paint() {
        int color = ShellPlugin.background(this);
        getWindow().getDecorView().setBackgroundColor(color);
        getBridge().getWebView().setBackgroundColor(color);
    }

    @Override
    public void onConfigurationChanged(Configuration to) {
        super.onConfigurationChanged(to);
        paint();
    }

    /** The start screen is still over the page. */
    boolean splashOn() { return splash; }

    /** The page is drawn: lets the start screen go, then runs `then` (at once when it is gone already). */
    void pageDrawn(Runnable then) {
        if (!splash) { then.run(); return; }
        afterSplash.add(then);
        drawn = true;
        getWindow().getDecorView().postDelayed(() -> { if (!leaving) gone(); }, NO_SPLASH_MS);
    }

    private void gone() {
        splash = false;
        for (Runnable r : afterSplash) r.run();
        afterSplash.clear();
    }

    // BridgeActivity also calls this for the launch intent, so it covers a cold start too.
    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        if (intent != null && intent.getBooleanExtra(EXTRA_DUE, false) && Build.VERSION.SDK_INT >= 27) {
            setShowWhenLocked(true);
            setTurnScreenOn(true);
        }
    }
}
