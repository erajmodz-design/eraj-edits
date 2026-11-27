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
import android.view.animation.DecelerateInterpolator;
import android.widget.FrameLayout;
import android.widget.ImageView;
import androidx.core.splashscreen.SplashScreen;
import java.lang.ref.WeakReference;

/** Launch (owner, 0.11.14). The whole animation plays here: res/drawable/logo_draw.xml (scripts/splash_avd.py) =
 *  drawing + 0.7 s pause, then the logo dissolves (FADE_MS), like the Claude app the owner showed.
 *  Two frames after the drawing starts, MainActivity is opened so the menu loads during the animation, but it holds
 *  back its first frame (MainActivity.onPreDraw) until the menu is painted AND this screen reports `done`. Until a new
 *  screen draws, Android keeps showing this one, so nothing can cover the drawing (0.11.4-0.11.7 drew on top and went
 *  black) and there is no wait after the dissolve (0.11.13 opened the editor only then: ~1 s of black in the video). */
public class SplashActivity extends Activity {
    static final long FADE_MS = 300, HANDOVER_MS = 170;   // the logo is ~90 % gone at HANDOVER_MS
    /** true once the drawing, its pause and the dissolve have finished */
    static volatile boolean done = false;
    /** MainActivity's "maybe draw now", run on the main thread when `done` turns true */
    static Runnable onDone;
    private static WeakReference<SplashActivity> current = new WeakReference<>(null);
    private boolean started = false;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        SplashScreen.installSplashScreen(this);   // plain black, only until this light first frame
        super.onCreate(savedInstanceState);
        current = new WeakReference<>(this);
        done = false;
        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(getColor(R.color.eframe_splash_bg));   // menu graphite, not black
        ImageView logo = new ImageView(this);
        logo.setImageResource(R.drawable.logo_draw);
        root.addView(logo, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT, Gravity.CENTER));
        setContentView(root);

        // The logo dissolves (fast at first); the menu is let in before the dissolve ends, so the two overlap and there is
        // no empty moment between them (0.11.15's video: 0.25 s of empty graphite after the dissolve).
        Runnable finish = () -> {
            logo.animate().alpha(0f).setDuration(FADE_MS).setInterpolator(new DecelerateInterpolator()).start();
            logo.postDelayed(() -> {
                done = true;
                if (onDone != null) onDone.run();
            }, HANDOVER_MS);
        };
        logo.post(() -> {
            Drawable d = logo.getDrawable();
            if (d instanceof AnimatedVectorDrawable) {
                ((AnimatedVectorDrawable) d).registerAnimationCallback(new Animatable2.AnimationCallback() {
                    @Override
                    public void onAnimationEnd(Drawable drawable) { finish.run(); }
                });
                ((AnimatedVectorDrawable) d).start();
            } else {
                root.postDelayed(finish, 2300);
            }
            // two frames to hand the animation to the render thread, then start loading the editor (it stays invisible)
            Choreographer.getInstance().postFrameCallback(a -> Choreographer.getInstance().postFrameCallback(b -> root.post(this::openMain)));
        });
    }

    private void openMain() {
        if (started || isFinishing()) return;
        started = true;
        // no system transition between the logo and the menu (the owner's video showed a dim, shifted frame from it)
        Intent i = new Intent(this, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NO_ANIMATION);
        if (getIntent() != null && getIntent().getData() != null) i.setData(getIntent().getData());
        startActivity(i);
        overridePendingTransition(0, 0);
        // not finish(): this screen must stay visible until the editor draws; noHistory closes it afterwards
    }

    /** True while a splash screen is showing (false when the editor is reopened without one). */
    static boolean isRunning() {
        SplashActivity s = current.get();
        return s != null && !s.isFinishing() && !s.isDestroyed();
    }
}
