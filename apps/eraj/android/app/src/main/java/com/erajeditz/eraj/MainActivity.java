package com.erajeditz.eraj;

import android.os.Bundle;
import android.webkit.WebView;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.WebViewListener;

/** The editor (Capacitor). Launch goes through SplashActivity, which draws the logo and dissolves it to black itself;
 *  this screen never shows the logo again (0.11.0-0.11.2 handed the finished logo over between the two screens and on the
 *  owner's phone it jerked at that moment). Here the page simply fades in once the home screen has loaded.
 *  The bridge is created in onCreate as usual: 0.10.4 created it later and crashed (plugins register activity-result
 *  launchers, which Android allows only before the activity starts). */
public class MainActivity extends BridgeActivity {
    private boolean shown = false;

    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        WebView web = getBridge().getWebView();
        web.setAlpha(0f);
        getBridge().addWebViewListener(new WebViewListener() {
            @Override
            public void onPageLoaded(WebView webView) {
                webView.postDelayed(MainActivity.this::showPage, 60);   // one frame for the page to paint
            }
        });
        web.postDelayed(this::showPage, 6000);   // never get stuck
    }

    private void showPage() {
        if (shown) return;
        shown = true;
        getBridge().getWebView().animate().alpha(1f).setDuration(300).start();
    }
}
