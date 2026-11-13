#!/usr/bin/env python3
"""Build tools/am/catalog.json from real Alight Motion projects.

usage: python3 tools/am/make_catalog.py <dir with .amproj or .xml files> [more dirs]
Source used: github.com/bli-aik/bevy_alight_motion assets/projects (MIT/Apache-2.0), 178 projects.
Add the owner's own exported XML files to grow the catalog (more effects, real AM header).
"""
import json, os, sys, zipfile
import xml.etree.ElementTree as ET

def xml_texts(paths):
    for root in paths:
        for d, _, fs in os.walk(root):
            for f in fs:
                p = os.path.join(d, f)
                if f.endswith('.amproj'):
                    with zipfile.ZipFile(p) as z:
                        for n in z.namelist():
                            if n.endswith('.xml'):
                                yield p, z.read(n).decode('utf-8', 'replace')
                elif f.endswith('.xml'):
                    yield p, open(p, encoding='utf-8', errors='replace').read()

cat = {'effects': {}, 'layer_tags': {}, 'transform': {}, 'blending': set(), 'shapes': set(),
       'easing': {}, 'scene_attrs': {}, 'headers': set(), 'files': 0}
for path, text in xml_texts(sys.argv[1:]):
    try:
        root = ET.fromstring(text.encode())
    except ET.ParseError:
        continue
    cat['files'] += 1
    if '<!--' in text[:400]:
        cat['headers'].add(text.split('<!--', 1)[1].split('-->', 1)[0].strip().splitlines()[-1].strip())
    for k, v in root.attrib.items():
        cat['scene_attrs'].setdefault(k, v)
    for el in root.iter():
        if el.tag in ('shape', 'text', 'embedScene', 'nullobj', 'audio', 'camera', 'drawing'):
            t = cat['layer_tags'].setdefault(el.tag, {})
            for k, v in el.attrib.items():
                t.setdefault(k, v)
            if 'blending' in el.attrib: cat['blending'].add(el.attrib['blending'])
            if 's' in el.attrib: cat['shapes'].add(el.attrib['s'])
        if el.tag == 'transform':
            for c in el:
                ex = c.attrib.get('value') or (c[0].attrib.get('v') if len(c) else '')
                cat['transform'].setdefault(c.tag, ex)
        if el.tag == 'kf' and 'e' in el.attrib:
            kind = el.attrib['e'].split()[0]
            cat['easing'].setdefault(kind, el.attrib['e'])
        if el.tag == 'effect':
            e = cat['effects'].setdefault(el.attrib['id'], {'uses': 0, 'props': {}})
            e['uses'] += 1
            for p in el.findall('property'):
                ex = p.attrib.get('value')
                if ex is None and len(p): ex = p[0].attrib.get('v')
                e['props'].setdefault(p.attrib['name'], {'type': p.attrib.get('type'), 'example': ex})

for k in ('blending', 'shapes', 'headers'):
    cat[k] = sorted(cat[k])
cat['effects'] = dict(sorted(cat['effects'].items()))
out = os.path.join(os.path.dirname(__file__), 'catalog.json')
json.dump(cat, open(out, 'w'), ensure_ascii=False, indent=1)
print(f"{cat['files']} files, {len(cat['effects'])} effects -> {out}")
