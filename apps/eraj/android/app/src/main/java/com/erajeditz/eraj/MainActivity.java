package com.erajeditz.eraj;

import android.os.Bundle;
import android.webkit.WebView;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.WebViewListener;

/** The editor (Capacitor). It opens after SplashActivity's animation has ended. Its window shows the menu's dark
 *  graphite background (theme AppTheme.Main) until the page has loaded, then the page fades in.
 *  The bridge is created in onCreate as usual: 0.10.4 created it later and crashed (plugins register activity-result
 *  launchers, which Android allows only before the activity starts). */
public class MainActivity extends BridgeActivity {
    private boolean shown = false;

    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        // Capacitor switches to AppTheme.NoActionBar (black) in onCreate; keep the menu's own background instead
        getWindow().setBackgroundDrawableResource(R.color.eframe_home_bg);
        WebView web = getBridge().getWebView();
        web.setAlpha(0f);
        getBridge().addWebViewListener(new WebViewListener() {
            @Override
            public void onPageLoaded(WebView webView) {
                webView.postDelayed(MainActivity.this::showPage, 60);   // one frame for the page to paint
            }
        });
        web.postDelayed(this::showPage, 5000);   // never get stuck
    }

    private void showPage() {
        if (shown) return;
        shown = true;
        getBridge().getWebView().animate().alpha(1f).setDuration(220).start();
    }
}
