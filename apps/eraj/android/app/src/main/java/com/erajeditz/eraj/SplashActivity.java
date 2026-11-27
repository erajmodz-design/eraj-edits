package com.erajeditz.eraj;

import android.app.Activity;
import android.content.Intent;
import android.graphics.Color;
import android.graphics.drawable.Animatable;
import android.os.Bundle;
import android.view.Choreographer;
import android.view.Gravity;
import android.view.ViewGroup;
import android.view.WindowManager;
import android.webkit.WebView;
import android.widget.FrameLayout;
import android.widget.ImageView;
import androidx.core.splashscreen.SplashScreen;

/** Kimi-style launch (owner, 0.11.0). This screen has no WebView, so Android shows it almost at once after the tap,
 *  and the logo (res/drawable/logo_draw.xml, scripts/splash_avd.py) starts drawing on its first frame. The animation
 *  runs on the render thread; meanwhile the main thread creates one throwaway WebView, which loads the browser engine
 *  into the process, so MainActivity's own WebView is created quickly afterwards. When the drawing is done,
 *  MainActivity opens with no transition, holding the same finished logo until the home screen has loaded. */
public class SplashActivity extends Activity {
    static final long DRAW_MS = 1600;   // TOTAL in splash_avd.py
    private boolean started = false;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        SplashScreen.installSplashScreen(this);   // plain black, only until this light first frame
        super.onCreate(savedInstanceState);
        // window covers the whole screen, so its background and the decor overlay share one centre (no jump)
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN);
        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(Color.BLACK);
        ImageView logo = new ImageView(this);
        logo.setImageResource(R.drawable.logo_draw);
        root.addView(logo, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT, Gravity.CENTER));
        // Laid over the whole window (status bar area included), so the logo sits in the screen centre exactly like
        // MainActivity's window background (drawable/launch_bg.xml) and the hand-over does not jump.
        ((ViewGroup) getWindow().getDecorView()).addView(root, new ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));

        logo.post(() -> {
            if (logo.getDrawable() instanceof Animatable) ((Animatable) logo.getDrawable()).start();
            // two frames to hand the animation to the render thread, then warm the browser engine
            Choreographer.getInstance().postFrameCallback(a -> Choreographer.getInstance().postFrameCallback(b -> root.post(this::warmWebView)));
            root.postDelayed(this::openMain, DRAW_MS);
        });
    }

    private void warmWebView() {
        if (isFinishing()) return;
        try {
            new WebView(getApplicationContext()).destroy();
        } catch (Throwable ignored) {
            // MainActivity will simply create the engine itself
        }
    }

    private void openMain() {
        if (started || isFinishing()) return;
        started = true;
        Intent i = new Intent(this, MainActivity.class);
        if (getIntent() != null && getIntent().getData() != null) i.setData(getIntent().getData());
        startActivity(i);
        overridePendingTransition(0, 0);
        finish();
        overridePendingTransition(0, 0);
    }
}
