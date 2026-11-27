package com.erajeditz.eraj;

import android.graphics.Color;
import android.graphics.drawable.Animatable;
import android.os.Bundle;
import android.view.Choreographer;
import android.view.Gravity;
import android.view.LayoutInflater;
import android.view.ViewGroup;
import android.webkit.WebView;
import android.widget.FrameLayout;
import android.widget.ImageView;
import androidx.core.splashscreen.SplashScreen;
import androidx.lifecycle.Lifecycle;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.Logger;
import com.getcapacitor.PluginLoadException;
import com.getcapacitor.PluginManager;
import com.getcapacitor.WebViewListener;

/** Launch like Kimi (owner, 0.10.4): the logo starts drawing itself on the app's very first frame.
 *
 *  Capacitor normally builds the WebView inside onCreate, and that alone keeps the screen black for a moment.
 *  Here the first frame holds only a black overlay with the logo (res/drawable/logo_draw.xml, made by
 *  scripts/splash_avd.py, same size as the 0.10.1 splash). Its AnimatedVectorDrawable runs on the render thread,
 *  so it stays smooth while the WebView and the editor page are built underneath it two frames later.
 *  When the drawing has finished and the page is ready, the overlay dissolves into the home screen. */
public class MainActivity extends BridgeActivity {
    private static final long DRAW_MS = 1600;     // TOTAL in splash_avd.py
    private static final long HOLD_MS = 150;      // short pause on the finished logo

    /** Thrown from setContentView to make BridgeActivity.onCreate stop before it builds the WebView. */
    private static final class DeferWebView extends RuntimeException {
        DeferWebView() { super(null, null, false, false); }
    }

    private boolean deferring = false, drawn = false, pageReady = false, closing = false;
    private FrameLayout root, overlay;
    private ImageView logo;

    @Override
    public void onCreate(Bundle savedInstanceState) {
        SplashScreen.installSplashScreen(this);   // black, gone as soon as the first frame (with the logo) is drawn
        deferring = true;
        super.onCreate(savedInstanceState);       // stops at setContentView (see below); the bridge comes later
        deferring = false;

        root = new FrameLayout(this);
        overlay = new FrameLayout(this);
        overlay.setBackgroundColor(Color.BLACK);
        overlay.setClickable(true);
        logo = new ImageView(this);
        logo.setImageResource(R.drawable.logo_draw);
        overlay.addView(logo, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT, Gravity.CENTER));
        root.addView(overlay, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        super.setContentView(root);

        logo.post(() -> {
            if (logo.getDrawable() instanceof Animatable) ((Animatable) logo.getDrawable()).start();
            logo.postDelayed(() -> { drawn = true; finishIntro(); }, DRAW_MS + HOLD_MS);
            // Let two frames hand the animation to the render thread, then do the heavy WebView work.
            Choreographer.getInstance().postFrameCallback(a -> Choreographer.getInstance().postFrameCallback(b -> root.post(this::startBridge)));
        });
        root.postDelayed(() -> { pageReady = true; finishIntro(); }, 8000);   // never get stuck
    }

    @Override
    public void setContentView(int layoutResID) {
        if (deferring && layoutResID == com.getcapacitor.android.R.layout.capacitor_bridge_layout_main) throw new DeferWebView();
        if (deferring) return;   // BridgeActivity's fallback layout after the throw: our own content follows
        super.setContentView(layoutResID);
    }

    /** What BridgeActivity.onCreate does after setContentView, with the WebView put under the overlay. */
    private void startBridge() {
        if (isFinishing() || isDestroyed()) return;
        root.addView(LayoutInflater.from(this).inflate(com.getcapacitor.android.R.layout.capacitor_bridge_layout_main, root, false), 0);
        try {
            bridgeBuilder.addPlugins(new PluginManager(getAssets()).loadPluginClasses());
        } catch (PluginLoadException ex) {
            Logger.error("Error loading plugins.", ex);
        }
        load();
        getBridge().addWebViewListener(new WebViewListener() {
            @Override
            public void onPageLoaded(WebView webView) {
                webView.postDelayed(() -> { pageReady = true; finishIntro(); }, 60);   // one frame for the page to paint
            }
        });
        // onStart/onResume already ran while the bridge did not exist yet
        Lifecycle.State state = getLifecycle().getCurrentState();
        if (state.isAtLeast(Lifecycle.State.STARTED)) bridge.onStart();
        if (state.isAtLeast(Lifecycle.State.RESUMED)) {
            bridge.getApp().fireStatusChange(true);
            bridge.onResume();
        }
    }

    private void finishIntro() {
        if (!drawn || !pageReady || closing) return;
        closing = true;
        logo.animate().scaleX(1.05f).scaleY(1.05f).setDuration(350).start();
        overlay.animate().alpha(0f).setDuration(350).withEndAction(() -> root.removeView(overlay)).start();
    }
}
