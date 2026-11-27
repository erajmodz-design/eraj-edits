package com.erajeditz.eraj;

import android.graphics.Color;
import android.graphics.drawable.ColorDrawable;
import android.os.Build;
import android.os.Bundle;
import android.os.SystemClock;
import android.webkit.WebView;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.WebViewListener;

/** The editor (Capacitor). SplashActivity opens it while the logo is still drawing (Android 8.1+): this window starts
 *  see-through (theme AppTheme.Main, values-v27) with the page invisible, so the logo underneath stays on screen.
 *  When the drawing is done and the home screen has loaded, the page fades in over the logo, the splash screen closes
 *  and the window turns opaque. The logo is never drawn here (redrawing it jerked in 0.11.0-0.11.2).
 *  The bridge is created in onCreate as usual: 0.10.4 created it later and crashed (plugins register activity-result
 *  launchers, which Android allows only before the activity starts). */
public class MainActivity extends BridgeActivity {
    private boolean pageLoaded = false, shown = false;

    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        WebView web = getBridge().getWebView();
        web.setAlpha(0f);
        getBridge().addWebViewListener(new WebViewListener() {
            @Override
            public void onPageLoaded(WebView webView) {
                webView.postDelayed(() -> { pageLoaded = true; tryShow(); }, 60);   // one frame for the page to paint
            }
        });
        web.postDelayed(this::tryShow, Math.max(0, readyAt() - SystemClock.uptimeMillis()) + 10);
        web.postDelayed(() -> { pageLoaded = true; tryShow(); }, 6000);   // never get stuck
    }

    private long readyAt() {
        long start = SplashActivity.drawStart;
        return start == 0 ? 0 : start + SplashActivity.DRAW_MS + SplashActivity.HOLD_MS;
    }

    private void tryShow() {
        if (shown || !pageLoaded || SystemClock.uptimeMillis() < readyAt()) return;
        shown = true;
        getBridge().getWebView().animate().alpha(1f).setDuration(280).withEndAction(() -> {
            SplashActivity.close();
            getWindow().setBackgroundDrawable(new ColorDrawable(Color.BLACK));
            if (Build.VERSION.SDK_INT >= 30) setTranslucent(false);
        }).start();
    }
}
