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
import java.util.HashMap;
import java.util.Map;
import com.getcapacitor.JSArray;
import org.json.JSONArray;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/** «Вырезать героя» (owner 2026-12-04): anime-seg ISNet (skytnt, Apache-2.0, int8 44 MB in assets/models) on the phone's
 *  CPU through ONNX Runtime. The page sends one small frame (JPEG, longest side <= size), gets back its mask: one byte a pixel. */
@CapacitorPlugin(name = "Segment")
public class SegmentPlugin extends Plugin {
    private final ExecutorService worker = Executors.newSingleThreadExecutor();
    private OrtEnvironment env;
    private OrtSession session;
    // «Тап по герою»: MobileSAM (MIT) - the encoder looks at a frame once, the decoder turns taps into a mask in ~0.1 s
    private OrtSession samEnc, samDec;
    private float[] emb;          // last frame's embedding [1,256,64,64]
    private float[] lowRes;       // last mask (256x256 logits): the next frame starts from it (follows the hero)

    private OrtSession openAsset(String name, int threads) throws Exception {
        if (env == null) env = OrtEnvironment.getEnvironment();
        ByteArrayOutputStream bo = new ByteArrayOutputStream(32_000_000);
        try (InputStream in = getContext().getAssets().open(name)) {
            byte[] buf = new byte[1 << 16]; int n;
            while ((n = in.read(buf)) > 0) bo.write(buf, 0, n);
        }
        OrtSession.SessionOptions o = new OrtSession.SessionOptions();
        o.setIntraOpNumThreads(threads);
        o.setOptimizationLevel(OrtSession.SessionOptions.OptLevel.ALL_OPT);
        return env.createSession(bo.toByteArray(), o);
    }
    private void ensureSam() throws Exception {
        int t = Math.max(1, Math.min(4, Runtime.getRuntime().availableProcessors()));
        if (samEnc == null) samEnc = openAsset("models/sam_enc.onnx", t);
        if (samDec == null) samDec = openAsset("models/sam_dec.onnx", t);
    }

    /** samEmbed({ jpg }) : the frame (longest side 1024) is looked at once; taps then cost ~0.1 s each */
    @PluginMethod
    public void samEmbed(PluginCall call) {
        String jpg = call.getString("jpg");
        if (jpg == null) { call.reject("плохой кадр"); return; }
        worker.execute(() -> {
            try {
                ensureSam();
                byte[] bytes = Base64.decode(jpg, Base64.DEFAULT);
                Bitmap bm = BitmapFactory.decodeByteArray(bytes, 0, bytes.length);
                if (bm == null) { call.reject("кадр не читается"); return; }
                int w = bm.getWidth(), h = bm.getHeight();
                int[] px = new int[w * h];
                bm.getPixels(px, 0, w, 0, 0, w, h);
                bm.recycle();
                float[] x = new float[w * h * 3];   // H x W x 3, 0..255 (the model normalises and pads itself)
                for (int i = 0; i < w * h; i++) { int c = px[i]; x[3 * i] = (c >> 16) & 255; x[3 * i + 1] = (c >> 8) & 255; x[3 * i + 2] = c & 255; }
                try (OnnxTensor t = OnnxTensor.createTensor(env, FloatBuffer.wrap(x), new long[]{h, w, 3});
                     OrtSession.Result r = samEnc.run(Collections.singletonMap(samEnc.getInputNames().iterator().next(), t))) {
                    FloatBuffer e = ((OnnxTensor) r.get(0)).getFloatBuffer();
                    emb = new float[e.remaining()]; e.get(emb);
                }
                lowRes = null;
                call.resolve();
            } catch (Throwable e) { call.reject("ИИ не посмотрел кадр: " + e.getMessage()); }
        });
    }

    /** samMask({ pts: [[x,y,label]...] in the embedded frame's px (label 1 hero, 0 not hero, 2/3 box corners), outW, outH, prev })
     *  -> { w, h, mask: base64 bytes, score } */
    @PluginMethod
    public void samMask(PluginCall call) {
        JSArray pts = call.getArray("pts");
        int ow = call.getInt("outW", 512), oh = call.getInt("outH", 288);
        boolean prev = Boolean.TRUE.equals(call.getBoolean("prev", false));
        worker.execute(() -> {
            try {
                if (emb == null) { call.reject("нет кадра"); return; }
                int n = pts.length();
                boolean box = false;
                for (int i = 0; i < n; i++) if (pts.getJSONArray(i).getDouble(2) >= 2) box = true;
                int m = box ? n : n + 1;   // without a box SAM wants a padding point (label -1)
                float[] pc = new float[m * 2], pl = new float[m];
                for (int i = 0; i < n; i++) { JSONArray p = pts.getJSONArray(i); pc[2 * i] = (float) p.getDouble(0); pc[2 * i + 1] = (float) p.getDouble(1); pl[i] = (float) p.getDouble(2); }
                if (!box) pl[n] = -1;
                boolean useMask = prev && lowRes != null;
                Map<String, OnnxTensor> in = new HashMap<>();
                in.put("image_embeddings", OnnxTensor.createTensor(env, FloatBuffer.wrap(emb), new long[]{1, 256, 64, 64}));
                in.put("point_coords", OnnxTensor.createTensor(env, FloatBuffer.wrap(pc), new long[]{1, m, 2}));
                in.put("point_labels", OnnxTensor.createTensor(env, FloatBuffer.wrap(pl), new long[]{1, m}));
                in.put("mask_input", OnnxTensor.createTensor(env, FloatBuffer.wrap(useMask ? lowRes : new float[256 * 256]), new long[]{1, 1, 256, 256}));
                in.put("has_mask_input", OnnxTensor.createTensor(env, FloatBuffer.wrap(new float[]{useMask ? 1f : 0f}), new long[]{1}));
                in.put("orig_im_size", OnnxTensor.createTensor(env, FloatBuffer.wrap(new float[]{oh, ow}), new long[]{2}));
                byte[] out = new byte[ow * oh];
                float score;
                try (OrtSession.Result r = samDec.run(in)) {
                    FloatBuffer mk = ((OnnxTensor) r.get(0)).getFloatBuffer();
                    for (int i = 0; i < ow * oh; i++) { float v = mk.get(i); out[i] = (byte) Math.round(255f / (1f + (float) Math.exp(-v * 2f))); }
                    score = ((OnnxTensor) r.get(1)).getFloatBuffer().get(0);
                    FloatBuffer lr = ((OnnxTensor) r.get(2)).getFloatBuffer();
                    lowRes = new float[lr.remaining()]; lr.get(lowRes);
                } finally { for (OnnxTensor t : in.values()) t.close(); }
                JSObject ret = new JSObject();
                ret.put("w", ow); ret.put("h", oh); ret.put("score", score); ret.put("mask", Base64.encodeToString(out, Base64.NO_WRAP));
                call.resolve(ret);
            } catch (Throwable e) { call.reject("Маска не получилась: " + e.getMessage()); }
        });
    }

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
            try { if (samEnc != null) samEnc.close(); if (samDec != null) samDec.close(); } catch (Throwable ignored) {}
            session = null; samEnc = samDec = null; emb = lowRes = null; call.resolve();
        });
    }
}
