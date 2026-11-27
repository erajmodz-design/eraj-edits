package com.erajeditz.eraj;

import android.graphics.Color;
import android.graphics.drawable.ColorDrawable;
import android.os.Bundle;
import android.view.Gravity;
import android.view.ViewGroup;
import android.view.WindowManager;
import android.webkit.WebView;
import android.widget.FrameLayout;
import android.widget.ImageView;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.WebViewListener;

/** The editor (Capacitor). Launch goes through SplashActivity, which draws the logo; this screen opens right after with
 *  the same finished logo on black: first as its window background (drawable/launch_bg.xml, shown before its first
 *  frame), then as an overlay over the whole window (logo_static.xml, same size and place), so the hand-over is invisible,
 *  and dissolves it once the home screen has loaded.
 *  The bridge is created in onCreate as usual: 0.10.4 created it later and crashed (plugins register activity-result
 *  launchers, which Android allows only before the activity starts). */
public class MainActivity extends BridgeActivity {
    private FrameLayout overlay;
    private ImageView logo;
    private boolean closing = false;

    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        // window covers the whole screen, so its background and the decor overlay share one centre (no jump)
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN);
        overlay = new FrameLayout(this);
        overlay.setBackgroundColor(Color.BLACK);
        overlay.setClickable(true);
        logo = new ImageView(this);
        logo.setImageResource(R.drawable.logo_static);
        overlay.addView(logo, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT, Gravity.CENTER));
        ((ViewGroup) getWindow().getDecorView()).addView(overlay, new ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        getBridge().addWebViewListener(new WebViewListener() {
            @Override
            public void onPageLoaded(WebView webView) {
                webView.postDelayed(MainActivity.this::finishIntro, 60);   // one frame for the page to paint
            }
        });
        overlay.postDelayed(this::finishIntro, 6000);   // never get stuck
    }

    private void finishIntro() {
        if (closing) return;
        closing = true;
        logo.animate().scaleX(1.05f).scaleY(1.05f).setDuration(350).start();
        overlay.animate().alpha(0f).setDuration(350).withEndAction(() -> {
            getWindow().setBackgroundDrawable(new ColorDrawable(Color.BLACK));   // drop the logo background
            ViewGroup parent = (ViewGroup) overlay.getParent();
            if (parent != null) parent.removeView(overlay);
        }).start();
    }
}
