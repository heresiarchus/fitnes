package app.fitnes.journal;

import android.content.Intent;
import android.os.Build;
import android.os.Bundle;
import android.os.SystemClock;

import androidx.core.splashscreen.SplashScreen;

import com.getcapacitor.BridgeActivity;

import java.util.ArrayList;
import java.util.List;

public class MainActivity extends BridgeActivity {
    /** Set on intents from an evening reminder: show the app over the lock screen and wake the screen. */
    static final String EXTRA_DUE = "fitnes.due";
    /** The start screen waits for the page this long at most: without a network there may be no page. */
    private static final long WAIT_MS = 3000;
    private static final int FADE_MS = 140;
    /** Sometimes Android shows no start screen at all (the app opened by an alarm): then nobody says it has gone. */
    private static final int NO_SPLASH_MS = 700;

    /** The page has drawn itself (ShellPlugin.ready). */
    private volatile boolean drawn = false;
    private boolean splash = true;
    private final List<Runnable> afterSplash = new ArrayList<>();

    @Override
    public void onCreate(Bundle savedInstanceState) {
        SplashScreen screen = SplashScreen.installSplashScreen(this);
        long until = SystemClock.uptimeMillis() + WAIT_MS;
        screen.setKeepOnScreenCondition(() -> !drawn && SystemClock.uptimeMillis() < until);
        screen.setOnExitAnimationListener((view) -> view.getView().animate().alpha(0).setDuration(FADE_MS).withEndAction(() -> {
            view.remove();
            gone();
        }).start());
        registerPlugin(ShellPlugin.class);
        registerPlugin(WidgetPlugin.class);
        registerPlugin(ReminderPlugin.class);
        super.onCreate(savedInstanceState);
        // The page's own colour until it is drawn, instead of white.
        if (getBridge() != null && getBridge().getWebView() != null) getBridge().getWebView().setBackgroundColor(ShellPlugin.background(this));
        StepsJob.ensure(this);
    }

    /** The start screen is still over the page. */
    boolean splashOn() { return splash; }

    /** The page is drawn: lets the start screen go, then runs `then` (at once when it is gone already). */
    void pageDrawn(Runnable then) {
        if (!splash) { then.run(); return; }
        afterSplash.add(then);
        drawn = true;
        getWindow().getDecorView().postDelayed(this::gone, NO_SPLASH_MS);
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
