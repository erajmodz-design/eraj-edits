"""«Вырезать героя»: builds the model file the app carries (never committed: models stay out of git).

skytnt/anime-seg ISNet (Apache-2.0, 176 MB, fixed 1024 px) -> any size (Resize nodes use scales, not baked sizes)
-> int8 weights (44 MB, same cut). Output: android/app/src/main/assets/models/isnet_q8.onnx
Also «Тап по герою»: MobileSAM (MIT, Acly/MobileSAM ONNX) -> assets/models/sam_enc.onnx (28 MB) + sam_dec.onnx (16 MB).
Run:  pip install onnx onnxruntime huggingface_hub && python3 scripts/make_cut_model.py
"""
import os, sys, numpy as np, onnx
from onnx import helper, numpy_helper, shape_inference
from onnxruntime.quantization import quantize_dynamic, QuantType
from huggingface_hub import hf_hub_download

here = os.path.dirname(os.path.abspath(__file__))
out = os.path.join(here, "..", "android", "app", "src", "main", "assets", "models", "isnet_q8.onnx")
src = sys.argv[1] if len(sys.argv) > 1 else hf_hub_download("skytnt/anime-seg", "isnetis.onnx")
m = onnx.load(src)
inf = shape_inference.infer_shapes(m, data_prop=True)
shapes = {v.name: [d.dim_value for d in v.type.tensor_type.shape.dim] for v in list(inf.graph.value_info) + list(inf.graph.input) + list(inf.graph.output)}
g = m.graph
g.initializer.append(numpy_helper.from_array(np.zeros(0, np.float32), "roi_empty"))
n = 0
for node in g.node:
    if node.op_type != "Resize" or len(node.input) < 4 or not node.input[3]: continue
    a, b = shapes[node.input[0]], shapes[node.output[0]]
    name = f"scales_{n}"; n += 1
    g.initializer.append(numpy_helper.from_array(np.array([b[i] / a[i] for i in range(4)], np.float32), name))
    node.input[:] = [node.input[0], "roi_empty", name]
for v in list(g.input) + list(g.output):   # batch 1, any height/width
    d = v.type.tensor_type.shape.dim
    d[2].dim_param = "H"; d[3].dim_param = "W"
del g.value_info[:]
tmp = out + ".dyn"
os.makedirs(os.path.dirname(out), exist_ok=True)
onnx.save(m, tmp)
quantize_dynamic(tmp, out, weight_type=QuantType.QUInt8)
os.remove(tmp)
print("resize nodes:", n, "->", out, os.path.getsize(out) // 1e6, "MB")

import shutil
for name, dst in (("mobile_sam_image_encoder.onnx", "sam_enc.onnx"), ("sam_mask_decoder_single.onnx", "sam_dec.onnx")):
    shutil.copy(hf_hub_download("Acly/MobileSAM", name), os.path.join(os.path.dirname(out), dst))
    print("->", dst)
