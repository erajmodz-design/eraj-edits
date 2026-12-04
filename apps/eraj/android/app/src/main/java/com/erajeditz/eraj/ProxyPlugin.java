package com.erajeditz.eraj;

import android.content.ContentUris;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.provider.MediaStore;
import androidx.media3.common.MediaItem;
import androidx.media3.common.MimeTypes;
import androidx.media3.effect.Presentation;
import androidx.media3.transformer.Composition;
import androidx.media3.transformer.DefaultEncoderFactory;
import androidx.media3.transformer.EditedMediaItem;
import androidx.media3.transformer.Effects;
import androidx.media3.transformer.ExportException;
import androidx.media3.transformer.ExportResult;
import androidx.media3.transformer.ProgressHolder;
import androidx.media3.transformer.Transformer;
import androidx.media3.transformer.VideoEncoderSettings;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.util.Collections;

/** «Лёгкая копия» (proxy, owner 2026-12-04: long anime rips lag - a key frame only every 2-10 s, so every seek decodes up
 *  to 300 frames of 1080p). The phone's own hardware codec (Media3 Transformer) re-encodes the video to 540p (sound kept: video rows play their own sound),
 *  a key frame every 0.5 s. The editor plays and seeks this copy; the export still reads the original. */
@CapacitorPlugin(name = "Proxy")
public class ProxyPlugin extends Plugin {
    private final Handler main = new Handler(Looper.getMainLooper());
    private Transformer busy = null;

    /** make({ id, uri?, name?, size?, height? }) -> { path } ; events "progress" { id, p 0..1 }. Without uri the file is
     *  found in the phone's gallery by its name (and size), for videos added earlier or through the system picker. */
    @PluginMethod
    public void make(PluginCall call) {
        String id = call.getString("id", "media");
        String uri = call.getString("uri");
        if (uri == null || uri.isEmpty()) uri = findByName(call.getString("name"), call.getLong("size", 0L));
        if (uri == null) { call.reject("Не нашёл это видео в галерее телефона"); return; }
        int height = call.getInt("height", 540);
        File dir = new File(getContext().getFilesDir(), "proxy");
        dir.mkdirs();
        File out = new File(dir, id.replaceAll("[^\\w.\\-]+", "_") + ".mp4");
        if (out.exists()) out.delete();
        final String src = uri;
        main.post(() -> {
            if (busy != null) { call.reject("Уже делаю другую копию"); return; }
            try {
                VideoEncoderSettings enc = new VideoEncoderSettings.Builder().setBitrate(1_800_000).setiFrameIntervalSeconds(0.5f).build();
                Transformer t = new Transformer.Builder(getContext())
                    .setVideoMimeType(MimeTypes.VIDEO_H264)
                    .setEncoderFactory(new DefaultEncoderFactory.Builder(getContext()).setRequestedVideoEncoderSettings(enc).setEnableFallback(true).build())
                    .addListener(new Transformer.Listener() {
                        @Override public void onCompleted(Composition c, ExportResult r) {
                            busy = null;
                            JSObject ret = new JSObject(); ret.put("path", out.getAbsolutePath()); call.resolve(ret);
                        }
                        @Override public void onError(Composition c, ExportResult r, ExportException e) {
                            busy = null; out.delete();
                            call.reject("Копия не получилась: " + e.getMessage(), e);
                        }
                    })
                    .build();
                EditedMediaItem item = new EditedMediaItem.Builder(MediaItem.fromUri(Uri.parse(src)))
                    .setEffects(new Effects(Collections.emptyList(), Collections.singletonList(Presentation.createForHeight(height))))
                    .build();
                busy = t;
                t.start(item, out.getAbsolutePath());
                ProgressHolder ph = new ProgressHolder();
                main.postDelayed(new Runnable() {
                    @Override public void run() {
                        if (busy != t) return;
                        if (t.getProgress(ph) == Transformer.PROGRESS_STATE_AVAILABLE) {
                            JSObject ev = new JSObject(); ev.put("id", id); ev.put("p", ph.progress / 100.0);
                            notifyListeners("progress", ev);
                        }
                        main.postDelayed(this, 400);
                    }
                }, 400);
            } catch (Exception e) {
                busy = null;
                call.reject("Копия не получилась: " + e.getMessage(), e);
            }
        });
    }

    @PluginMethod
    public void cancel(PluginCall call) {
        main.post(() -> { if (busy != null) { busy.cancel(); busy = null; } call.resolve(); });
    }

    private String findByName(String name, long size) {
        if (name == null || name.isEmpty()) return null;
        Uri coll = Build.VERSION.SDK_INT >= 29 ? MediaStore.Video.Media.getContentUri(MediaStore.VOLUME_EXTERNAL) : MediaStore.Video.Media.EXTERNAL_CONTENT_URI;
        String[] proj = { MediaStore.Video.Media._ID, MediaStore.Video.Media.SIZE };
        try (Cursor c = getContext().getContentResolver().query(coll, proj, MediaStore.Video.Media.DISPLAY_NAME + "=?", new String[] { name }, MediaStore.Video.Media.DATE_ADDED + " DESC")) {
            if (c == null) return null;
            String first = null;
            while (c.moveToNext()) {
                String u = ContentUris.withAppendedId(coll, c.getLong(0)).toString();
                if (first == null) first = u;
                if (size > 0 && c.getLong(1) == size) return u;
            }
            return first;
        } catch (Exception e) { return null; }
    }
}
