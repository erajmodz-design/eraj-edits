#!/usr/bin/env python3
"""Check an Alight Motion XML before it goes to the phone.

usage: python3 tools/am/am_lint.py file.xml [more.xml|.amproj ...]
Prints errors (AM may crash or refuse the import) and warnings (imports, but probably not what you want).
Exit 1 if any file has errors. Rules come from 178 real AM projects (tools/am/catalog.json).
"""
import json, os, re, sys, zipfile
import xml.etree.ElementTree as ET

CAT = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'catalog.json')))
LAYERS = {'shape', 'text', 'embedScene', 'nullobj', 'audio', 'camera', 'drawing'}
EASE_ARGS = {'cubicBezier': 4, 'step': 2, 'bounce': 2, 'elastic': 4, 'elasticStep': 2, 'cyclic': 5}
TRANSFORM = {'location': (2, 3), 'scale': (2, 2), 'rotation': (1, 1), 'opacity': (1, 1), 'pivot': (2, 2)}
NUM = re.compile(r'^-?\d+(\.\d+)?([eE][-+]?\d+)?$')
COLOR = re.compile(r'^#[0-9a-fA-F]{8}$')


def check_value(v, typ):
    if typ in ('float', 'angle', 'int', 'size'):
        return bool(NUM.match(v))
    if typ == 'vec2':
        parts = v.split(',')
        return len(parts) == 2 and all(NUM.match(x) for x in parts)
    if typ == 'color':
        return bool(COLOR.match(v))
    if typ == 'bool':
        return v in ('true', 'false')
    return True


def check_easing(e):
    parts = e.split()
    if parts and parts[0] == 'reverse':
        parts = parts[1:]
    if not parts or parts[0] not in EASE_ARGS:
        return f'unknown easing "{e}" (known: {", ".join(EASE_ARGS)})'
    if len(parts) - 1 != EASE_ARGS[parts[0]] or not all(NUM.match(x) for x in parts[1:]):
        return f'easing "{e}" needs {EASE_ARGS[parts[0]]} numbers'
    if parts[0] == 'cubicBezier':
        x1, _, x2, _ = map(float, parts[1:])
        if not (0 <= x1 <= 1 and 0 <= x2 <= 1):
            return f'cubicBezier x1/x2 must be 0..1: "{e}"'
    return None


def lint_text(name, text):
    err, warn = [], []
    try:
        root = ET.fromstring(text.encode('utf-8'))
    except ET.ParseError as ex:
        return [f'not valid XML: {ex}'], warn
    if root.tag != 'scene':
        return [f'root must be <scene>, got <{root.tag}>'], warn

    def scene_checks(sc, path):
        for a in ('width', 'height', 'fps', 'totalTime'):
            if not NUM.match(sc.attrib.get(a, 'x')):
                err.append(f'{path}: <scene> needs numeric {a}')
        total = float(sc.attrib.get('totalTime', '0') or 0)
        for el in sc:
            if el.tag == 'scene':
                continue
            if el.tag in LAYERS:
                lab = f'{path}/{el.tag}#{el.attrib.get("id")} "{el.attrib.get("label", "")}"'
                st, en = el.attrib.get('startTime'), el.attrib.get('endTime')
                if not (st and en and NUM.match(st) and NUM.match(en)):
                    err.append(f'{lab}: startTime/endTime missing')
                    continue
                st, en = float(st), float(en)
                if en <= st:
                    err.append(f'{lab}: endTime {en} <= startTime {st}')
                if el.tag != 'camera' and (st >= total or en <= 0):
                    warn.append(f'{lab}: layer is outside the scene time 0..{total:.0f} ms - never visible')
                if el.attrib.get('fillType') == 'media' and el.attrib.get('fillImage', '').startswith('amproj:') \
                        and el.attrib['fillImage'] not in media:
                    err.append(f'{lab}: fillImage {el.attrib["fillImage"]} has no <media> entry')
                if 'parent' in el.attrib and el.attrib['parent'] not in ids:
                    err.append(f'{lab}: parent {el.attrib["parent"]} does not exist')
                if 'blending' in el.attrib and el.attrib['blending'] not in CAT['blending']:
                    warn.append(f'{lab}: blending "{el.attrib["blending"]}" not seen in real projects')
                layer_checks(el, lab)
                for sub in el.findall('scene'):
                    scene_checks(sub, lab)

    def kf_checks(prop, typ, lab, nvals=None):
        kfs = prop.findall('kf')
        if not kfs:
            v = prop.attrib.get('value')
            if v is not None and typ and not check_value(v, typ):
                err.append(f'{lab}: value "{v}" is not a {typ}')
            if v is not None and nvals and not nvals[0] <= len(v.split(',')) <= nvals[1]:
                err.append(f'{lab}: value "{v}" needs {nvals[0]} numbers')
            return
        ts = []
        for k in kfs:
            t, v = k.attrib.get('t'), k.attrib.get('v')
            if t is None or v is None or not NUM.match(t):
                err.append(f'{lab}: <kf> needs numeric t and v')
                continue
            ts.append(float(t))
            if typ and not check_value(v, typ):
                err.append(f'{lab}: keyframe value "{v}" is not a {typ}')
            if nvals and not (nvals[0] <= len(v.split(',')) <= nvals[1] and all(NUM.match(x) for x in v.split(','))):
                err.append(f'{lab}: keyframe value "{v}" needs {nvals[0]}..{nvals[1]} numbers')
            if 'e' in k.attrib:
                m = check_easing(k.attrib['e'])
                if m:
                    err.append(f'{lab}: {m}')
        if len(set(ts)) != len(ts):
            err.append(f'{lab}: two keyframes at the same time {sorted(ts)}')
        if ts and (max(ts) < 0 or min(ts) > 1):
            warn.append(f'{lab}: all keyframes outside the layer (t 0..1 = layer start..end): {ts}')
        if prop.tag == 'opacity':
            for k in kfs:
                if NUM.match(k.attrib.get('v', 'x')) and not -0.001 <= float(k.attrib['v']) <= 1.001:
                    warn.append(f'{lab}: opacity {k.attrib["v"]} outside 0..1')

    def layer_checks(el, lab):
        tr = el.find('transform')
        if tr is not None:
            for c in tr:
                if c.tag in TRANSFORM:
                    kf_checks(c, None, f'{lab} {c.tag}', TRANSFORM[c.tag])
                else:
                    warn.append(f'{lab}: unknown transform part <{c.tag}>')
        for c in el:
            if c.tag == 'effect':
                eid = c.attrib.get('id', '')
                known = CAT['effects'].get(eid)
                if not known:
                    warn.append(f'{lab}: effect {eid} not in catalog - check it exists in AM (add a real XML to the catalog)')
                for p in c.findall('property'):
                    pn, pt = p.attrib.get('name'), p.attrib.get('type')
                    if known:
                        kp = known['props'].get(pn)
                        if not kp:
                            warn.append(f'{lab}: {eid.split(".")[-1]} has no property "{pn}" in real projects')
                        elif pt != kp['type']:
                            err.append(f'{lab}: {eid.split(".")[-1]}.{pn} type {pt}, real AM uses {kp["type"]}')
                    kf_checks(p, pt, f'{lab} {eid.split(".")[-1]}.{pn}')
            elif c.tag == 'property':
                kf_checks(c, c.attrib.get('type'), f'{lab} {c.attrib.get("name")}')
            elif c.tag == 'fillColor':
                kf_checks(c, 'color', f'{lab} fillColor')

    # ids must be unique inside one scene; copies of a group may reuse ids in another (nested) scene
    ids = set()
    for sc in root.iter('scene'):
        seen = set()
        for el in sc:
            if el.tag in LAYERS and 'id' in el.attrib:
                if el.attrib['id'] in seen:
                    err.append(f'duplicate layer id {el.attrib["id"]} in one scene')
                seen.add(el.attrib['id'])
        ids |= seen
    media = {m.attrib.get('uri') for m in root.iter('media')}
    scene_checks(root, 'scene')
    return err, warn


def texts(path):
    if path.endswith('.amproj'):
        with zipfile.ZipFile(path) as z:
            for n in z.namelist():
                if n.endswith('.xml'):
                    yield f'{path}:{n}', z.read(n).decode('utf-8', 'replace')
    else:
        yield path, open(path, encoding='utf-8').read()


def main():
    bad = 0
    for path in sys.argv[1:]:
        for name, text in texts(path):
            err, warn = lint_text(name, text)
            bad += bool(err)
            print(f'{"FAIL" if err else "OK  "} {name}: {len(err)} errors, {len(warn)} warnings')
            for m in list(dict.fromkeys(err))[:25]:
                print('  ERROR', m)
            if len(set(err)) > 25:
                print(f'  ... and {len(set(err)) - 25} more errors')
            for m in warn[:20]:
                print('  warn ', m)
    sys.exit(1 if bad else 0)


if __name__ == '__main__':
    main()
