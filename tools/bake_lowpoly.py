"""Make a phone-friendly GLB from a heavy Tripo HD model.

Simplify the shape to ~N triangles, give it fresh UVs and bake the base colour from the
original texture onto a new 1024 px texture. Usage: python bake_lowpoly.py in.glb out.glb [tris] [texsize]
"""
import io, json, struct, sys
import numpy as np
from PIL import Image
from scipy.spatial import cKDTree
import fast_simplification, xatlas, trimesh


def read_glb(path):
    d = open(path, 'rb').read()
    jl, = struct.unpack('<I', d[12:16]); j = json.loads(d[20:20 + jl])
    bo = 20 + jl + 8
    def acc(i):
        a = j['accessors'][i]; v = j['bufferViews'][a['bufferView']]
        n = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}[a['type']]
        dt = {5126: np.float32, 5125: np.uint32, 5123: np.uint16}[a['componentType']]
        off = bo + v.get('byteOffset', 0) + a.get('byteOffset', 0)
        return np.frombuffer(d, dt, a['count'] * n, off).reshape(-1, n) if n > 1 else np.frombuffer(d, dt, a['count'], off)
    p = j['meshes'][0]['primitives'][0]
    pos = acc(p['attributes']['POSITION']).astype(np.float64)
    uv = acc(p['attributes']['TEXCOORD_0']).astype(np.float64)
    idx = acc(p['indices']).astype(np.int64).reshape(-1, 3)
    mat = j['materials'][p.get('material', 0)]
    ti = mat['pbrMetallicRoughness']['baseColorTexture']['index']
    im = j['images'][j['textures'][ti]['source']]; v = j['bufferViews'][im['bufferView']]
    tex = Image.open(io.BytesIO(d[bo + v.get('byteOffset', 0): bo + v.get('byteOffset', 0) + v['byteLength']])).convert('RGB')
    return pos, uv, idx, np.asarray(tex)


def main(src, dst, target=30000, size=1024):
    pos, uv, idx, tex = read_glb(src)
    print('in', len(idx), 'tris')
    # weld by position so texture seams don't block simplification
    key, inv = np.unique(np.round(pos, 6), axis=0, return_inverse=True)
    wf = inv.reshape(-1)[idx]
    wf = wf[(wf[:, 0] != wf[:, 1]) & (wf[:, 1] != wf[:, 2]) & (wf[:, 0] != wf[:, 2])]
    vs, fs = fast_simplification.simplify(key.astype(np.float32), wf.astype(np.int32), 1 - target / len(wf))
    print('simplified', len(fs), 'tris')
    vmap, find, uvs = xatlas.parametrize(vs, fs)
    v2 = vs[vmap]
    # bake: rasterize each new triangle in UV space, look up colour on the original surface
    tree = cKDTree(pos)
    th, tw = tex.shape[:2]
    out = np.zeros((size, size, 3), np.uint8); filled = np.zeros((size, size), bool)
    P = uvs[find] * (size - 1)            # (F,3,2) pixel coords
    W = v2[find]                          # (F,3,3) world coords
    pts_xy, pts_w = [], []
    for t in range(len(find)):
        a, b, c = P[t]
        x0, y0 = np.floor(np.minimum(np.minimum(a, b), c)).astype(int)
        x1, y1 = np.ceil(np.maximum(np.maximum(a, b), c)).astype(int)
        xs, ys = np.meshgrid(np.arange(x0, x1 + 1), np.arange(y0, y1 + 1))
        q = np.stack([xs.ravel() + .5, ys.ravel() + .5], 1)
        m = np.array([[b[0] - a[0], c[0] - a[0]], [b[1] - a[1], c[1] - a[1]]])
        det = np.linalg.det(m)
        if abs(det) < 1e-12: continue
        l = np.linalg.solve(m, (q - a).T).T
        w = np.c_[1 - l.sum(1), l]
        ok = (w > -.02).all(1)
        if not ok.any(): continue
        w = np.clip(w[ok], 0, 1); w /= w.sum(1, keepdims=True)
        pts_xy.append(q[ok].astype(int)); pts_w.append(w @ W[t])
    xy = np.concatenate(pts_xy); wp = np.concatenate(pts_w)
    xy = np.clip(xy, 0, size - 1)
    _, near = tree.query(wp, k=1)
    u = uv[near]
    px = np.clip((u[:, 0] % 1) * (tw - 1), 0, tw - 1).astype(int)
    py = np.clip((u[:, 1] % 1) * (th - 1), 0, th - 1).astype(int)   # glTF uv: origin top-left
    ry = size - 1 - xy[:, 1]   # trimesh flips V on glTF export
    out[ry, xy[:, 0]] = tex[py, px]; filled[ry, xy[:, 0]] = True
    # bleed colours into empty texels so seams don't show
    from scipy import ndimage as nd
    _, (iy, ix) = nd.distance_transform_edt(~filled, return_indices=True)
    out = out[iy, ix]
    img = Image.fromarray(out)
    mesh = trimesh.Trimesh(v2, find, process=False,
                           visual=trimesh.visual.TextureVisuals(uv=uvs, material=trimesh.visual.material.PBRMaterial(baseColorTexture=img, metallicFactor=0.0, roughnessFactor=0.9)))
    mesh.export(dst)
    print('out', len(find), 'tris')


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2], *(int(a) for a in sys.argv[3:]))
