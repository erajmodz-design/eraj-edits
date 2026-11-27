package com.erajeditz.eraj;

import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.view.View;
import android.webkit.WebView;
import androidx.core.splashscreen.SplashScreen;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.WebViewListener;

/** Launch like Kimi: the logo draws itself inside the system splash from the very first frame after the tap
 *  (res/drawable-v31/splash_logo.xml, made by scripts/splash_avd.py, runs on the render thread, so it is smooth).
 *  The splash stays until the drawing has finished and the page is ready, then dissolves into the home screen. */
public class MainActivity extends BridgeActivity {
    private static final long HOLD_MS = 180;   // short pause on the finished logo
    private volatile boolean pageReady = false;

    @Override
    public void onCreate(Bundle savedInstanceState) {
        SplashScreen splash = SplashScreen.installSplashScreen(this);
        super.onCreate(savedInstanceState);
        splash.setKeepOnScreenCondition(() -> !pageReady);
        splash.setOnExitAnimationListener(provider -> {
            long end = provider.getIconAnimationStartMillis() + provider.getIconAnimationDurationMillis() + HOLD_MS;
            long wait = Math.max(0, Math.min(1200, end - SystemClock.uptimeMillis()));
            View root = provider.getView();
            View icon = provider.getIconView();
            root.postDelayed(() -> {
                icon.animate().scaleX(1.06f).scaleY(1.06f).setDuration(320).start();
                root.animate().alpha(0f).setDuration(320).withEndAction(provider::remove).start();
            }, wait);
        });
        getBridge().addWebViewListener(new WebViewListener() {
            @Override
            public void onPageLoaded(WebView webView) {
                webView.postDelayed(() -> pageReady = true, 60);   // one frame for the page to paint
            }
        });
        new Handler(Looper.getMainLooper()).postDelayed(() -> pageReady = true, 2500);  // never get stuck
    }
}
