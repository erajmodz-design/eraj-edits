package com.erajeditz.eraj;

import android.app.Activity;
import android.content.Intent;
import android.graphics.Color;
import android.graphics.drawable.Animatable2;
import android.graphics.drawable.AnimatedVectorDrawable;
import android.graphics.drawable.Drawable;
import android.os.Build;
import android.os.Bundle;
import android.view.Choreographer;
import android.view.Gravity;
import android.view.ViewGroup;
import android.widget.FrameLayout;
import android.widget.ImageView;
import androidx.core.splashscreen.SplashScreen;
import java.lang.ref.WeakReference;

/** Kimi-style launch (owner, 0.11.4). This screen has no WebView, so Android shows it almost at once after the tap,
 *  and the logo (res/drawable/logo_draw.xml, scripts/splash_avd.py) starts drawing on its first frame (render thread).
 *
 *  Android 8.1+: two frames later MainActivity is opened on top with a see-through window, so the editor loads while
 *  the logo is still drawing and this screen stays visible underneath. When the drawing is done and the page is ready,
 *  MainActivity fades its page in over this logo and then closes this screen: no black screen, and the logo is never
 *  drawn a second time (0.11.0-0.11.2 redrew it on the main screen and it jerked on the owner's phone).
 *  Android 7-8.0 (see-through windows cannot lock portrait there): dissolve to black, then open the editor. */
public class SplashActivity extends Activity {
    static final long HOLD_MS = 900, DISSOLVE_MS = 300;   // owner: the finished logo stays almost a second
    static final boolean OVERLAY = Build.VERSION.SDK_INT >= 27;   // MainActivity's see-through theme (values-v27)
    /** True once the drawing has really finished (callback from the animation itself: 0.11.4 used a clock and the menu
     *  came in half-way, because the drawing runs behind the clock while the editor loads). */
    static volatile boolean drawn = false;
    /** MainActivity's "maybe show the page now", run on the main thread when the drawing finishes */
    static Runnable onDrawn;
    private static WeakReference<SplashActivity> current = new WeakReference<>(null);
    private boolean started = false;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        SplashScreen.installSplashScreen(this);   // plain black, only until this light first frame
        super.onCreate(savedInstanceState);
        current = new WeakReference<>(this);
        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(Color.BLACK);
        ImageView logo = new ImageView(this);
        logo.setImageResource(R.drawable.logo_draw);
        root.addView(logo, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT, Gravity.CENTER));
        setContentView(root);

        logo.post(() -> {
            drawn = false;
            Drawable d = logo.getDrawable();
            if (d instanceof AnimatedVectorDrawable) {
                ((AnimatedVectorDrawable) d).registerAnimationCallback(new Animatable2.AnimationCallback() {
                    @Override
                    public void onAnimationEnd(Drawable drawable) {
                        root.postDelayed(() -> { drawn = true; if (onDrawn != null) onDrawn.run(); }, HOLD_MS);
                    }
                });
                ((AnimatedVectorDrawable) d).start();
            } else {
                drawn = true;
            }
            if (OVERLAY) {
                // two frames to hand the animation to the render thread, then load the editor on top, invisibly
                Choreographer.getInstance().postFrameCallback(a -> Choreographer.getInstance().postFrameCallback(b -> root.post(this::openMain)));
            } else {
                onDrawn = () -> logo.animate().alpha(0f).setDuration(DISSOLVE_MS).withEndAction(() -> { openMain(); finishQuietly(); }).start();
                if (drawn) onDrawn.run();
            }
        });
    }

    private void openMain() {
        if (started || isFinishing()) return;
        started = true;
        Intent i = new Intent(this, MainActivity.class);
        if (getIntent() != null && getIntent().getData() != null) i.setData(getIntent().getData());
        startActivity(i);
        overridePendingTransition(0, 0);
    }

    private void finishQuietly() {
        if (isFinishing()) return;
        finish();
        overridePendingTransition(0, 0);
    }

    /** True while a splash screen is drawing (false when the editor is reopened without one, e.g. restored by Android). */
    static boolean isRunning() {
        SplashActivity s = current.get();
        return s != null && !s.isFinishing();
    }

    /** Called by MainActivity once its page has faded in over the logo. */
    static void close() {
        SplashActivity s = current.get();
        if (s != null) s.finishQuietly();
    }
}
