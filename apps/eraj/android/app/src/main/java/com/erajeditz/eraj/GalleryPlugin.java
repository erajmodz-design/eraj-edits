package com.erajeditz.eraj;

import android.Manifest;
import android.content.ContentResolver;
import android.content.ContentUris;
import android.database.Cursor;
import android.graphics.Bitmap;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.MediaStore;
import android.util.Size;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import org.json.JSONArray;

/** The phone's recent photos, videos and music for the editor's + panel (owner's correction 2: no jump to the
 *  system gallery). Reads MediaStore; thumbnails and picked files are written to the app cache and read by the
 *  web part through Capacitor's file URLs. */
@CapacitorPlugin(name = "Gallery", permissions = {
    @Permission(alias = "visual", strings = { Manifest.permission.READ_MEDIA_IMAGES, Manifest.permission.READ_MEDIA_VIDEO }),
    @Permission(alias = "audio", strings = { Manifest.permission.READ_MEDIA_AUDIO }),
    @Permission(alias = "storage", strings = { Manifest.permission.READ_EXTERNAL_STORAGE }),
})
public class GalleryPlugin extends Plugin {
    private final ExecutorService io = Executors.newFixedThreadPool(2);

    private Uri visualCollection() {
        return Build.VERSION.SDK_INT >= 29 ? MediaStore.Files.getContentUri(MediaStore.VOLUME_EXTERNAL) : MediaStore.Files.getContentUri("external");
    }
    private Uri audioCollection() {
        return Build.VERSION.SDK_INT >= 29 ? MediaStore.Audio.Media.getContentUri(MediaStore.VOLUME_EXTERNAL) : MediaStore.Audio.Media.EXTERNAL_CONTENT_URI;
    }

    /** list({ kind: "visual"|"audio", limit, offset, bucket }) -> { items: [{ id, uri, name, mime, type, duration, date, bucket, w, h }] } */
    @PluginMethod
    public void list(PluginCall call) {
        String kind = call.getString("kind", "visual");
        int limit = call.getInt("limit", 40), offset = call.getInt("offset", 0);
        String bucket = call.getString("bucket", null);
        io.execute(() -> {
            try {
                ContentResolver cr = getContext().getContentResolver();
                boolean audio = "audio".equals(kind);
                Uri col = audio ? audioCollection() : visualCollection();
                String[] proj = audio
                    ? new String[] { MediaStore.MediaColumns._ID, MediaStore.MediaColumns.DISPLAY_NAME, MediaStore.MediaColumns.MIME_TYPE, "duration", MediaStore.MediaColumns.DATE_ADDED, "bucket_display_name", MediaStore.Audio.AudioColumns.TITLE, MediaStore.Audio.AudioColumns.ARTIST }
                    : new String[] { MediaStore.MediaColumns._ID, MediaStore.MediaColumns.DISPLAY_NAME, MediaStore.MediaColumns.MIME_TYPE, "duration", MediaStore.MediaColumns.DATE_ADDED, "bucket_display_name", MediaStore.Files.FileColumns.MEDIA_TYPE, MediaStore.MediaColumns.WIDTH, MediaStore.MediaColumns.HEIGHT };
                StringBuilder sel = new StringBuilder();
                java.util.ArrayList<String> args = new java.util.ArrayList<>();
                if (!audio) {
                    sel.append("(" + MediaStore.Files.FileColumns.MEDIA_TYPE + "=? OR " + MediaStore.Files.FileColumns.MEDIA_TYPE + "=?)");
                    args.add(String.valueOf(MediaStore.Files.FileColumns.MEDIA_TYPE_IMAGE));
                    args.add(String.valueOf(MediaStore.Files.FileColumns.MEDIA_TYPE_VIDEO));
                } else sel.append(MediaStore.Audio.AudioColumns.DURATION + ">1000");
                if (bucket != null) { sel.append(" AND bucket_display_name=?"); args.add(bucket); }
                Cursor c = query(cr, col, proj, sel.toString(), args.toArray(new String[0]), limit, offset);
                JSArray items = new JSArray();
                if (c != null) {
                    while (c.moveToNext()) {
                        JSObject o = new JSObject();
                        long id = c.getLong(0);
                        String mime = c.getString(2);
                        boolean video = !audio && c.getInt(6) == MediaStore.Files.FileColumns.MEDIA_TYPE_VIDEO;
                        Uri base = audio ? audioCollection() : video ? MediaStore.Video.Media.EXTERNAL_CONTENT_URI : MediaStore.Images.Media.EXTERNAL_CONTENT_URI;
                        o.put("id", id);
                        o.put("uri", ContentUris.withAppendedId(base, id).toString());
                        o.put("name", c.getString(1));
                        o.put("mime", mime);
                        o.put("type", audio ? "audio" : video ? "video" : "image");
                        o.put("duration", c.isNull(3) ? 0 : c.getLong(3) / 1000.0);
                        o.put("date", c.getLong(4));
                        o.put("bucket", c.getString(5));
                        if (audio) { o.put("title", c.getString(6)); o.put("artist", c.getString(7)); }
                        else { o.put("w", c.getInt(7)); o.put("h", c.getInt(8)); }
                        items.put(o);
                    }
                    c.close();
                }
                JSObject ret = new JSObject();
                ret.put("items", items);
                call.resolve(ret);
            } catch (Exception e) {
                call.reject(e.getMessage(), e);
            }
        });
    }

    private Cursor query(ContentResolver cr, Uri col, String[] proj, String sel, String[] args, int limit, int offset) {
        String order = MediaStore.MediaColumns.DATE_ADDED + " DESC";
        if (Build.VERSION.SDK_INT >= 26) {
            Bundle q = new Bundle();
            q.putString(ContentResolver.QUERY_ARG_SQL_SELECTION, sel);
            q.putStringArray(ContentResolver.QUERY_ARG_SQL_SELECTION_ARGS, args);
            q.putString(ContentResolver.QUERY_ARG_SQL_SORT_ORDER, order);
            q.putInt(ContentResolver.QUERY_ARG_LIMIT, limit);
            q.putInt(ContentResolver.QUERY_ARG_OFFSET, offset);
            return cr.query(col, proj, q, null);
        }
        return cr.query(col, proj, sel, args, order + " LIMIT " + limit + " OFFSET " + offset);
    }

    /** buckets({ kind }) -> { buckets: [{ name, count }] } — folders, newest first. */
    @PluginMethod
    public void buckets(PluginCall call) {
        String kind = call.getString("kind", "visual");
        io.execute(() -> {
            try {
                boolean audio = "audio".equals(kind);
                String sel = audio ? MediaStore.Audio.AudioColumns.DURATION + ">1000"
                    : "(" + MediaStore.Files.FileColumns.MEDIA_TYPE + "=1 OR " + MediaStore.Files.FileColumns.MEDIA_TYPE + "=3)";
                Cursor c = getContext().getContentResolver().query(audio ? audioCollection() : visualCollection(),
                    new String[] { "bucket_display_name" }, sel, null, MediaStore.MediaColumns.DATE_ADDED + " DESC");
                Map<String, Integer> m = new LinkedHashMap<>();
                if (c != null) {
                    while (c.moveToNext()) { String b = c.getString(0); if (b == null) b = "—"; Integer n = m.get(b); m.put(b, n == null ? 1 : n + 1); }
                    c.close();
                }
                JSArray out = new JSArray();
                for (Map.Entry<String, Integer> e : m.entrySet()) { JSObject o = new JSObject(); o.put("name", e.getKey()); o.put("count", e.getValue()); out.put(o); }
                JSObject ret = new JSObject();
                ret.put("buckets", out);
                call.resolve(ret);
            } catch (Exception e) {
                call.reject(e.getMessage(), e);
            }
        });
    }

    /** thumbs({ items: [{ id, type }] }) -> { paths: { id: "/data/.../g_<id>.jpg" } } (cached in the app's cache). */
    @PluginMethod
    public void thumbs(PluginCall call) {
        JSArray arr = call.getArray("items");
        io.execute(() -> {
            JSObject paths = new JSObject();
            File dir = new File(getContext().getCacheDir(), "gthumbs");
            dir.mkdirs();
            try {
                for (int i = 0; i < arr.length(); i++) {
                    org.json.JSONObject it = arr.getJSONObject(i);
                    long id = it.getLong("id");
                    String type = it.optString("type", "image");
                    File f = new File(dir, type.charAt(0) + "_" + id + ".jpg");
                    if (!f.exists()) {
                        Bitmap bm = null;
                        try {
                            Uri base = "video".equals(type) ? MediaStore.Video.Media.EXTERNAL_CONTENT_URI : MediaStore.Images.Media.EXTERNAL_CONTENT_URI;
                            if (Build.VERSION.SDK_INT >= 29) bm = getContext().getContentResolver().loadThumbnail(ContentUris.withAppendedId(base, id), new Size(256, 256), null);
                            else if ("video".equals(type)) bm = MediaStore.Video.Thumbnails.getThumbnail(getContext().getContentResolver(), id, MediaStore.Video.Thumbnails.MINI_KIND, null);
                            else bm = MediaStore.Images.Thumbnails.getThumbnail(getContext().getContentResolver(), id, MediaStore.Images.Thumbnails.MINI_KIND, null);
                        } catch (Exception ignored) { }
                        if (bm == null) continue;
                        try (OutputStream os = new FileOutputStream(f)) { bm.compress(Bitmap.CompressFormat.JPEG, 78, os); }
                    }
                    paths.put(String.valueOf(id), f.getAbsolutePath());
                }
                JSObject ret = new JSObject();
                ret.put("paths", paths);
                call.resolve(ret);
            } catch (Exception e) {
                call.reject(e.getMessage(), e);
            }
        });
    }

    /** copy({ uri, name }) -> { path } — copies a picked file into the cache so the web part can read it. */
    @PluginMethod
    public void copy(PluginCall call) {
        String uri = call.getString("uri");
        String name = call.getString("name", "media");
        io.execute(() -> {
            File dir = new File(getContext().getCacheDir(), "gimport");
            dir.mkdirs();
            File[] old = dir.listFiles();
            if (old != null) for (File o : old) o.delete();   // only the latest pick is kept
            File out = new File(dir, name.replaceAll("[^\\w.\\-]+", "_"));
            try (InputStream in = getContext().getContentResolver().openInputStream(Uri.parse(uri)); OutputStream os = new FileOutputStream(out)) {
                byte[] buf = new byte[1 << 16];
                int n;
                while ((n = in.read(buf)) > 0) os.write(buf, 0, n);
                JSObject ret = new JSObject();
                ret.put("path", out.getAbsolutePath());
                call.resolve(ret);
            } catch (Exception e) {
                call.reject("Не удалось открыть файл: " + e.getMessage(), e);
            }
        });
    }
}
