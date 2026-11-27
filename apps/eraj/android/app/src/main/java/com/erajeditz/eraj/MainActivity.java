package com.erajeditz.eraj;

import android.graphics.Color;
import android.graphics.drawable.Animatable;
import android.os.Bundle;
import android.view.Gravity;
import android.view.ViewGroup;
import android.webkit.WebView;
import android.widget.FrameLayout;
import android.widget.ImageView;
import androidx.core.splashscreen.SplashScreen;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.WebViewListener;

/** Launch like Kimi (owner, 0.10.3): from the app's very first frame a large logo draws itself over a black screen
 *  (res/drawable/logo_draw.xml, made by scripts/splash_avd.py). It is an AnimatedVectorDrawable, so Android plays it
 *  on the render thread at the screen's refresh rate even while the editor page is still loading. When the drawing
 *  has finished and the page is ready, the overlay dissolves into the home screen. */
public class MainActivity extends BridgeActivity {
    private static final long DRAW_MS = 1600;     // TOTAL in splash_avd.py
    private static final long HOLD_MS = 150;      // short pause on the finished logo
    private static final float LOGO_HEIGHT = 0.40f;  // of the screen height
    private boolean drawn = false, pageReady = false, closing = false;
    private FrameLayout overlay;
    private ImageView logo;

    @Override
    public void onCreate(Bundle savedInstanceState) {
        SplashScreen.installSplashScreen(this);   // black, gone as soon as the first frame (with the overlay) is drawn
        super.onCreate(savedInstanceState);

        overlay = new FrameLayout(this);
        overlay.setBackgroundColor(Color.BLACK);
        overlay.setClickable(true);
        logo = new ImageView(this);
        logo.setImageResource(R.drawable.logo_draw);
        logo.setScaleType(ImageView.ScaleType.FIT_CENTER);
        int h = Math.round(getResources().getDisplayMetrics().heightPixels * LOGO_HEIGHT);
        overlay.addView(logo, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, h, Gravity.CENTER));
        addContentView(overlay, new ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));

        logo.post(() -> {
            if (logo.getDrawable() instanceof Animatable) ((Animatable) logo.getDrawable()).start();
            logo.postDelayed(() -> { drawn = true; finishIntro(); }, DRAW_MS + HOLD_MS);
        });
        getBridge().addWebViewListener(new WebViewListener() {
            @Override
            public void onPageLoaded(WebView webView) {
                webView.postDelayed(() -> { pageReady = true; finishIntro(); }, 60);   // one frame for the page to paint
            }
        });
        overlay.postDelayed(() -> { pageReady = true; finishIntro(); }, 6000);   // never get stuck
    }

    private void finishIntro() {
        if (!drawn || !pageReady || closing) return;
        closing = true;
        logo.animate().scaleX(1.05f).scaleY(1.05f).setDuration(350).start();
        overlay.animate().alpha(0f).setDuration(350).withEndAction(() -> {
            ViewGroup parent = (ViewGroup) overlay.getParent();
            if (parent != null) parent.removeView(overlay);
        }).start();
    }
}
