package com.erajeditz.eraj;

import android.app.Activity;
import android.content.Intent;
import android.graphics.Color;
import android.graphics.drawable.Animatable2;
import android.graphics.drawable.AnimatedVectorDrawable;
import android.graphics.drawable.Drawable;
import android.os.Bundle;
import android.view.Choreographer;
import android.view.Gravity;
import android.view.ViewGroup;
import android.webkit.WebView;
import android.widget.FrameLayout;
import android.widget.ImageView;
import androidx.core.splashscreen.SplashScreen;

/** Launch (owner, 0.11.8): the whole animation plays here first, the editor opens only after it has really ended.
 *  res/drawable/logo_draw.xml (scripts/splash_avd.py) = 1.6 s drawing + 1 s pause on the finished logo, both inside the
 *  animation itself. This screen has no WebView, so it appears almost at once and nothing can cover the drawing
 *  (0.11.4-0.11.7 loaded the editor on top during the drawing and on the owner's phone it covered it with black).
 *  While it plays, one throwaway WebView loads the browser engine, so the editor opens quickly afterwards. */
public class SplashActivity extends Activity {
    static final long FADE_MS = 300;
    private boolean started = false;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        SplashScreen.installSplashScreen(this);   // plain black, only until this light first frame
        super.onCreate(savedInstanceState);
        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(Color.BLACK);
        ImageView logo = new ImageView(this);
        logo.setImageResource(R.drawable.logo_draw);
        root.addView(logo, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT, Gravity.CENTER));
        setContentView(root);

        logo.post(() -> {
            Drawable d = logo.getDrawable();
            if (d instanceof AnimatedVectorDrawable) {
                ((AnimatedVectorDrawable) d).registerAnimationCallback(new Animatable2.AnimationCallback() {
                    @Override
                    public void onAnimationEnd(Drawable drawable) {
                        // like the Claude app (owner's video): the logo dissolves, then the menu fades in
                        logo.animate().alpha(0f).setDuration(FADE_MS).withEndAction(SplashActivity.this::openMain).start();
                    }
                });
                ((AnimatedVectorDrawable) d).start();
            } else {
                root.postDelayed(this::openMain, 2300);
            }
            // two frames to hand the animation to the render thread, then warm the browser engine
            Choreographer.getInstance().postFrameCallback(a -> Choreographer.getInstance().postFrameCallback(b -> root.post(this::warmWebView)));
        });
    }

    private void warmWebView() {
        if (isFinishing()) return;
        try {
            new WebView(getApplicationContext()).destroy();
        } catch (Throwable ignored) {
            // the editor will simply load the engine itself
        }
    }

    private void openMain() {
        if (started || isFinishing()) return;
        started = true;
        // no system transition between the logo and the menu (the owner's video showed a dim, shifted frame from it)
        Intent i = new Intent(this, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NO_ANIMATION);
        if (getIntent() != null && getIntent().getData() != null) i.setData(getIntent().getData());
        startActivity(i);
        overridePendingTransition(0, 0);
        // Not finish() here: 0.11.8 did, and while the editor built its first frame the phone had nothing to show (black).
        // This screen stays until the editor draws (it holds its first frame until the menu is loaded), then
        // noHistory closes it.
    }
}
