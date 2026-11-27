package com.erajeditz.eraj;

import android.os.Bundle;
import android.view.View;
import android.view.ViewTreeObserver;
import android.webkit.WebView;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.WebViewListener;

/** The editor (Capacitor). SplashActivity opens it two frames into the launch animation so the menu loads meanwhile,
 *  but this screen holds back its first frame (onPreDraw) until the home screen is painted AND the splash has finished
 *  drawing, pausing and dissolving its logo; until then Android keeps showing the splash. Then the menu fades in.
 *  The bridge is created in onCreate as usual: 0.10.4 created it later and crashed (plugins register activity-result
 *  launchers, which Android allows only before the activity starts). */
public class MainActivity extends BridgeActivity {
    private boolean ready = false, homePainted = false;

    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        // black, like the splash after its logo dissolved; the menu's graphite comes with the page (and after the fade)
        getWindow().setBackgroundDrawableResource(R.color.eframe_splash_bg);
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
        SplashActivity.onDone = () -> tryRelease(content);
        // never get stuck; stay well under Android's ~5 s limit for keeping the previous screen while a new one waits
        content.postDelayed(() -> { homePainted = true; SplashActivity.done = true; tryRelease(content); }, 4500);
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
                    public void onComplete(long requestId) { homePainted = true; tryRelease(content); }
                });
            } else {
                web.postDelayed(() -> waitForHome(web, content, tries + 1), 30);
            }
        });
    }

    private void tryRelease(View content) {
        if (ready || !homePainted || (SplashActivity.isRunning() && !SplashActivity.done)) return;
        SplashActivity.onDone = null;
        ready = true;
        content.invalidate();
        getBridge().getWebView().animate().alpha(1f).setDuration(SplashActivity.FADE_MS)
            .withEndAction(() -> getWindow().setBackgroundDrawableResource(R.color.eframe_home_bg)).start();
    }
}
