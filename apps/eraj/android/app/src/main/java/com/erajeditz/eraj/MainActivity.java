package com.erajeditz.eraj;

import android.os.Bundle;
import android.view.View;
import android.view.ViewTreeObserver;
import android.webkit.WebView;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.WebViewListener;

/** The editor (Capacitor). It opens after SplashActivity's animation has ended and does not draw anything until the
 *  home page has loaded (its first frame is held back), so the splash logo stays on screen until then and the menu
 *  appears directly after it: no empty black frame between them (0.11.8 had one).
 *  The bridge is created in onCreate as usual: 0.10.4 created it later and crashed (plugins register activity-result
 *  launchers, which Android allows only before the activity starts). */
public class MainActivity extends BridgeActivity {
    private boolean ready = false;

    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        // Capacitor switches to AppTheme.NoActionBar (black) in onCreate; keep the menu's own background instead
        getWindow().setBackgroundDrawableResource(R.color.eframe_splash_bg);   // black, like the splash after its logo dissolved
        getBridge().getWebView().setAlpha(0f);   // the menu fades in once it is painted
        final View content = findViewById(android.R.id.content);
        content.getViewTreeObserver().addOnPreDrawListener(new ViewTreeObserver.OnPreDrawListener() {
            @Override
            public boolean onPreDraw() {
                if (!ready) return false;   // hold the first frame until the menu is ready
                content.getViewTreeObserver().removeOnPreDrawListener(this);
                return true;
            }
        });
        getBridge().addWebViewListener(new WebViewListener() {
            @Override
            public void onPageLoaded(WebView webView) {
                waitForHome(webView, content, 0);
            }
        });
        content.postDelayed(() -> release(content), 3000);   // never get stuck
    }

    /** 0.11.9 showed the menu right after the page loaded and the owner's recording had an empty graphite frame
     *  before the projects appeared. Wait until the page says the home screen is built, then until WebView reports
     *  that this content will be on the very next frame (VisualStateCallback), and only then let the menu draw. */
    private void waitForHome(WebView web, View content, int tries) {
        if (ready) return;
        web.evaluateJavascript("document.documentElement.dataset.homeReady || ''", (v) -> {
            if (v != null && v.contains("1") || tries > 60) {
                web.postVisualStateCallback(1, new WebView.VisualStateCallback() {
                    @Override
                    public void onComplete(long requestId) { release(content); }
                });
            } else {
                web.postDelayed(() -> waitForHome(web, content, tries + 1), 30);
            }
        });
    }

    private void release(View content) {
        if (ready) return;
        ready = true;
        content.invalidate();
        getBridge().getWebView().animate().alpha(1f).setDuration(SplashActivity.FADE_MS)
            .withEndAction(() -> getWindow().setBackgroundDrawableResource(R.color.eframe_home_bg)).start();
    }
}
