package com.erajeditz.eraj;

import ai.onnxruntime.OnnxTensor;
import ai.onnxruntime.OrtEnvironment;
import ai.onnxruntime.OrtSession;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.util.Base64;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.nio.FloatBuffer;
import java.util.Collections;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/** «Вырезать героя» (owner 2026-12-04): anime-seg ISNet (skytnt, Apache-2.0, int8 44 MB in assets/models) on the phone's
 *  CPU through ONNX Runtime. The page sends one small frame (JPEG, longest side <= size), gets back its mask: one byte a pixel. */
@CapacitorPlugin(name = "Segment")
public class SegmentPlugin extends Plugin {
    private final ExecutorService worker = Executors.newSingleThreadExecutor();
    private OrtEnvironment env;
    private OrtSession session;

    private void ensure() throws Exception {
        if (session != null) return;
        env = OrtEnvironment.getEnvironment();
        ByteArrayOutputStream bo = new ByteArrayOutputStream(46_000_000);
        try (InputStream in = getContext().getAssets().open("models/isnet_q8.onnx")) {
            byte[] buf = new byte[1 << 16]; int n;
            while ((n = in.read(buf)) > 0) bo.write(buf, 0, n);
        }
        OrtSession.SessionOptions o = new OrtSession.SessionOptions();
        int cores = Runtime.getRuntime().availableProcessors();
        o.setIntraOpNumThreads(Math.max(1, Math.min(4, cores)));
        o.setOptimizationLevel(OrtSession.SessionOptions.OptLevel.ALL_OPT);
        session = env.createSession(bo.toByteArray(), o);
    }

    /** load() -> {} : opens the model once (about a second), so the first frame is not slow */
    @PluginMethod
    public void load(PluginCall call) {
        worker.execute(() -> {
            try { ensure(); call.resolve(); } catch (Throwable e) { call.reject("Модель не открылась: " + e.getMessage()); }
        });
    }

    /** run({ jpg: base64, size: 512 }) -> { w, h, mask: base64 of w*h bytes 0..255 } */
    @PluginMethod
    public void run(PluginCall call) {
        String jpg = call.getString("jpg");
        int S = call.getInt("size", 512);
        if (jpg == null || S < 64 || S > 1024 || S % 32 != 0) { call.reject("плохой кадр"); return; }
        worker.execute(() -> {
            try {
                ensure();
                byte[] bytes = Base64.decode(jpg, Base64.DEFAULT);
                Bitmap bm = BitmapFactory.decodeByteArray(bytes, 0, bytes.length);
                if (bm == null) { call.reject("кадр не читается"); return; }
                int w = Math.min(S, bm.getWidth()), h = Math.min(S, bm.getHeight());
                int[] px = new int[w * h];
                bm.getPixels(px, 0, w, 0, 0, w, h);
                bm.recycle();
                float[] x = new float[3 * S * S];   // padded at the right/bottom with black, like the model was trained
                int plane = S * S;
                for (int yy = 0; yy < h; yy++) for (int xx = 0; xx < w; xx++) {
                    int c = px[yy * w + xx], i = yy * S + xx;
                    x[i] = ((c >> 16) & 255) / 255f; x[plane + i] = ((c >> 8) & 255) / 255f; x[2 * plane + i] = (c & 255) / 255f;
                }
                byte[] out = new byte[w * h];
                try (OnnxTensor t = OnnxTensor.createTensor(env, FloatBuffer.wrap(x), new long[]{1, 3, S, S});
                     OrtSession.Result r = session.run(Collections.singletonMap(session.getInputNames().iterator().next(), t))) {
                    FloatBuffer m = ((OnnxTensor) r.get(0)).getFloatBuffer();
                    for (int yy = 0; yy < h; yy++) for (int xx = 0; xx < w; xx++) {
                        float v = m.get(yy * S + xx);
                        out[yy * w + xx] = (byte) Math.round(Math.max(0f, Math.min(1f, v)) * 255f);
                    }
                }
                JSObject ret = new JSObject();
                ret.put("w", w); ret.put("h", h); ret.put("mask", Base64.encodeToString(out, Base64.NO_WRAP));
                call.resolve(ret);
            } catch (Throwable e) { call.reject("Вырез не получился: " + e.getMessage()); }
        });
    }

    /** free() : closes the model (about 150 MB of memory) when the cutting is done */
    @PluginMethod
    public void free(PluginCall call) {
        worker.execute(() -> {
            try { if (session != null) session.close(); } catch (Throwable ignored) {}
            session = null; call.resolve();
        });
    }
}
