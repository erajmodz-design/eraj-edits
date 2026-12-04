package com.erajeditz.eraj;

import android.os.Bundle;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.ViewTreeObserver;
import android.view.animation.AccelerateDecelerateInterpolator;
import android.webkit.WebView;
import android.widget.FrameLayout;
import android.widget.ImageView;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.WebViewListener;

/** The editor (Capacitor). SplashActivity opens it two frames into the launch animation so the menu loads meanwhile;
 *  this screen holds back its first frame (onPreDraw) until the home screen is painted AND the splash has finished
 *  drawing + pausing (Android keeps showing the splash until then).
 *  Its first frame is the menu with the same finished logo on top (logo_static.xml, same size, centred in the same
 *  content area as on SplashActivity, on the same graphite), so it looks exactly like the splash's last frame; then the
 *  logo layer dissolves and the menu shows through it (owner, 0.11.17: no empty background between logo and menu).
 *  The bridge is created in onCreate as usual: 0.10.4 created it later and crashed (plugins register activity-result
 *  launchers, which Android allows only before the activity starts). */
public class MainActivity extends BridgeActivity {
    private boolean ready = false, homePainted = false;
    private FrameLayout cover;
    private View coverLogo, caption;

    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(GalleryPlugin.class);
        registerPlugin(SegmentPlugin.class);   // «Вырезать героя» (anime-seg on the phone)
        registerPlugin(ProxyPlugin.class);     // «Лёгкая копия» for long videos (smooth seeking)   // phone's recent media in the + panel (correction 2)
        super.onCreate(savedInstanceState);
        getWindow().setBackgroundDrawableResource(R.color.eframe_home_bg);
        final View content = findViewById(android.R.id.content);
        if (SplashActivity.isRunning()) {
            cover = new FrameLayout(this);
            cover.setBackgroundColor(getColor(R.color.eframe_splash_bg));
            cover.setClickable(true);
            ImageView logo = new ImageView(this);
            logo.setImageResource(R.drawable.logo_static);
            cover.addView(logo, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT, Gravity.CENTER));
            caption = SplashActivity.addCaption(cover);
            coverLogo = logo;
            addContentView(cover, new ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        }
        content.getViewTreeObserver().addOnPreDrawListener(new ViewTreeObserver.OnPreDrawListener() {
            @Override
            public boolean onPreDraw() {
                if (!ready) return false;   // hold the first frame until the menu is ready and the drawing is done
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

    /** Wait until the page says the home screen is built, then until WebView reports that this content will be on the
     *  very next frame (VisualStateCallback): 0.11.9 showed an empty graphite frame before the projects appeared. */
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
        if (cover == null) return;
        // first frame = splash's last frame. End of the animation (owner): the logo and "Video Editor" dissolve smoothly on
        // the menu's graphite, then the cover itself fades and the menu shows - no black at any point.
        cover.postDelayed(() -> {
            coverLogo.animate().alpha(0f).setDuration(SplashActivity.FADE_MS).setInterpolator(new AccelerateDecelerateInterpolator()).start();
            caption.animate().alpha(0f).setDuration(SplashActivity.FADE_MS).setInterpolator(new AccelerateDecelerateInterpolator())
                .withEndAction(() -> cover.animate().alpha(0f).setDuration(SplashActivity.MENU_IN_MS).withEndAction(() -> {
                    ViewGroup parent = (ViewGroup) cover.getParent();
                    if (parent != null) parent.removeView(cover);
                    cover = null;
                }).start()).start();
        }, 50);
    }
}
