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
        getWindow().setBackgroundDrawableResource(R.color.eframe_home_bg);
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
                webView.postDelayed(() -> release(content), 80);   // a moment for the page to lay out
            }
        });
        content.postDelayed(() -> release(content), 4000);   // never get stuck
    }

    private void release(View content) {
        if (ready) return;
        ready = true;
        content.invalidate();
    }
}
