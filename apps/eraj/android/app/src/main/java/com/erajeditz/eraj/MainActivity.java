package com.erajeditz.eraj;

import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.webkit.WebView;
import androidx.core.splashscreen.SplashScreen;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.WebViewListener;

/** Keeps the native splash (dark screen + EFRAME lockup) up until the page with the same lockup has loaded,
 *  then fades it out, so the launch goes straight from the tap to the logo with no white or black flash. */
public class MainActivity extends BridgeActivity {
    private volatile boolean pageReady = false;

    @Override
    public void onCreate(Bundle savedInstanceState) {
        SplashScreen splash = SplashScreen.installSplashScreen(this);
        super.onCreate(savedInstanceState);
        splash.setKeepOnScreenCondition(() -> !pageReady);
        splash.setOnExitAnimationListener(view -> view.getView().animate().alpha(0f).setDuration(220).withEndAction(view::remove).start());
        getBridge().addWebViewListener(new WebViewListener() {
            @Override
            public void onPageLoaded(WebView webView) {
                webView.postDelayed(() -> pageReady = true, 60);   // one frame for the page to paint
            }
        });
        new Handler(Looper.getMainLooper()).postDelayed(() -> pageReady = true, 2500);  // never get stuck
    }
}
