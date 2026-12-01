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
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.widget.TextView;
import android.graphics.Typeface;
import android.util.TypedValue;
import androidx.core.splashscreen.SplashScreen;
import java.lang.ref.WeakReference;

/** Launch (owner, 0.11.14). The whole animation plays here: res/drawable/logo_draw.xml (scripts/splash_avd.py) =
 *  drawing + 0.7 s pause; then MainActivity shows the menu with the same finished logo on top and dissolves the logo
 *  (FADE_MS), so the menu shows through it - like the Claude app the owner showed, with no empty background between.
 *  Two frames after the drawing starts, MainActivity is opened so the menu loads during the animation, but it holds
 *  back its first frame (MainActivity.onPreDraw) until the menu is painted AND this screen reports `done`. Until a new
 *  screen draws, Android keeps showing this one, so nothing can cover the drawing (0.11.4-0.11.7 drew on top and went
 *  black) and there is no wait after the dissolve (0.11.13 opened the editor only then: ~1 s of black in the video). */
public class SplashActivity extends Activity {
    static final long FADE_MS = 500, MENU_IN_MS = 250;   // logo + caption dissolve, then the menu shows (MainActivity)
    /** true once the drawing and its pause have finished */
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
        addCaption(root);
        setContentView(root);

        // The finished logo is handed to MainActivity, which shows the menu with the same logo on top and dissolves it
        // there, so the menu shows through the fading logo (owner: no empty background between logo and menu).
        Runnable finish = () -> {
            done = true;
            if (onDone != null) onDone.run();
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

    /** Small translucent "Video Editor" at the bottom (owner, like "ANTHROPIC" on the Claude app's launch screen).
     *  The same call builds it on MainActivity's cover, so both sit in exactly the same place. */
    static TextView addCaption(FrameLayout parent) {
        TextView t = new TextView(parent.getContext());
        t.setText("Video Editor");
        t.setTextColor(0x66F5F6F8);   // white at 40 %
        t.setTextSize(TypedValue.COMPLEX_UNIT_SP, 14);
        t.setLetterSpacing(0.12f);
        t.setTypeface(Typeface.create("sans-serif-medium", Typeface.NORMAL));
        FrameLayout.LayoutParams lp = new FrameLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT, Gravity.BOTTOM | Gravity.CENTER_HORIZONTAL);
        lp.bottomMargin = Math.round(TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, 72, parent.getResources().getDisplayMetrics()));
        parent.addView(t, lp);
        return t;
    }

    /** True while a splash screen is showing (false when the editor is reopened without one). */
    static boolean isRunning() {
        SplashActivity s = current.get();
        return s != null && !s.isFinishing() && !s.isDestroyed();
    }
}
