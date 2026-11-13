#!/usr/bin/env python3
"""Build an Alight Motion project XML from a short plan + the track map, then lint it.

usage: python3 tools/am/am_build.py plan.json out.xml [--template owner_export.xml]

plan.json (times in seconds on the edit timeline; audio_map is tools/audio_map.py output):
{
 "title": "gojo hard", "format": "9:16", "fps": 60, "duration": 15,
 "audio_map": "map.json", "music_start": 21.78,      # track second that is edit 0 s
 "style": "hard",                                     # hard | flow | smooth (see stylebook)
 "markers": "beats",                                  # beats | downbeats | strong | none -> AM bookmarks
 "clips": "auto:downbeats",                           # or "auto:beats" or [[0,2.1,"Клип 1"], ...]
 "fx": [{"preset": "punch", "on": "strong"},          # on: beats|downbeats|strong|bass|snare|drops|cuts|[sec,...]
        {"preset": "shake", "on": "drops", "power": 1.5},
        {"preset": "flash", "on": "downbeats", "color": "#ffffffff"},
        {"preset": "rgb", "on": "bass"}, {"preset": "exposure", "on": "drops"},
        {"preset": "blur_in", "on": "cuts"}, {"preset": "slow_zoom"}],
 "texts": [{"text": "ERAJ EDITZ", "from": 0, "to": 15, "pos": [540, 260], "size": 40,
            "font": "Unbounded", "color": "#ffff1f3d"}]
}
Clips are grey placeholder rectangles named "Клип N": in AM tap the layer -> Заливка (Fill) -> Медиа and pick the video.
--template copies the app header (am/amver/ffver) from an XML the owner exported, so the import matches their AM.
"""
import json, os, subprocess, sys
from xml.sax.saxutils import escape, quoteattr

HERE = os.path.dirname(os.path.abspath(__file__))
FORMATS = {'9:16': (1080, 1920), '1:1': (1080, 1080), '4:5': (1080, 1350), '16:9': (1920, 1080)}
# easing strings exactly as real AM writes them; "e" on a keyframe shapes the move INTO that keyframe
EASE = {
    'hard': 'cubicBezier 0.9 0.0 0.1 1.0',     # snap: slow start, violent middle, hard stop (phonk/jugg)
    'flow': 'cubicBezier 0.42 0.0 0.58 1.0',   # ease in-out (flow/aesthetic)
    'smooth': 'cubicBezier 0.25 0.1 0.25 1.0',
    'out': 'cubicBezier 0.0 0.0 0.58 1.0',     # fast start, soft landing
    'in': 'cubicBezier 0.42 0.0 1.0 1.0',
    'hold': 'step 1.0 0.0',
}


def fmt(x):
    return f'{x:.6f}'


class Layer:
    def __init__(self, kind, lid, label, start, end):
        self.kind, self.id, self.label, self.start, self.end = kind, lid, label, start, end
        self.props = {}      # name -> {ms: (value_tuple, ease)}
        self.static = {}
        self.effects = {}    # effect id -> {prop: (type, {ms: (v, ease)}, static)}
        self.attrs, self.extra = {}, ''

    def t(self, ms):
        return (ms - self.start) / max(1, self.end - self.start)

    def key(self, prop, ms, value, ease=None):
        ms = int(round(min(max(ms, self.start), self.end)))
        self.props.setdefault(prop, {})[ms] = (value, ease)

    def fx(self, eid, prop, typ, ms, value, ease=None, static=None):
        d = self.effects.setdefault(eid, {}).setdefault(prop, [typ, {}, None])
        if static is not None:
            d[2] = static
        if ms is not None:
            d[1][int(round(min(max(ms, self.start), self.end)))] = (value, ease)

    def kfs(self, d, typ=None):
        out = []
        for ms in sorted(d):
            v, e = d[ms]
            vs = ','.join(fmt(x) for x in v) if isinstance(v, tuple) else (fmt(v) if typ != 'int' else str(int(v)))
            out.append(f'<kf t="{fmt(self.t(ms))}" v="{vs}"' + (f' e="{e}"' if e else '') + ' />')
        return out

    def xml(self, ind='  '):
        a = ' '.join(f'{k}={quoteattr(str(v))}' for k, v in self.attrs.items())
        L = [f'{ind}<{self.kind} id="{self.id}" label={quoteattr(self.label)} startTime="{self.start}" endTime="{self.end}" {a}>']
        L.append(f'{ind}  <transform>')
        for p in ('location', 'scale', 'rotation', 'opacity'):
            if p in self.props:
                L.append(f'{ind}    <{p}>')
                L += [f'{ind}      {k}' for k in self.kfs(self.props[p])]
                L.append(f'{ind}    </{p}>')
            elif p in self.static:
                L.append(f'{ind}    <{p} value="{self.static[p]}" />')
        L.append(f'{ind}  </transform>')
        L.append(self.extra)
        for eid, props in self.effects.items():
            L.append(f'{ind}  <effect id="{eid}" locallyApplied="true">')
            for pn, (typ, d, st) in props.items():
                if d:
                    L.append(f'{ind}    <property name="{pn}" type="{typ}">')
                    L += [f'{ind}      {k}' for k in self.kfs(d, typ)]
                    L.append(f'{ind}    </property>')
                else:
                    L.append(f'{ind}    <property name="{pn}" type="{typ}" value="{st}" />')
            L.append(f'{ind}  </effect>')
        L.append(f'{ind}</{self.kind}>')
        return '\n'.join(x for x in L if x)


def events(spec, amap, t0, dur, cuts):
    if isinstance(spec, list):
        return sorted(int(round(s * 1000)) for s in spec)
    out = []
    for name in spec.split('+'):
        if name == 'cuts':
            out += cuts
        else:
            out += [x - t0 for x in amap.get(name, [])]
    return sorted({x for x in out if 0 <= x <= dur})


def main():
    a = sys.argv[1:]
    if len(a) < 2:
        sys.exit(__doc__)
    plan = json.load(open(a[0]))
    out = a[1]
    tmpl = a[a.index('--template') + 1] if '--template' in a else None
    W, H = FORMATS.get(plan.get('format', '9:16'), (1080, 1920))
    fps = int(plan.get('fps', 60))
    F = 1000 / fps
    style = plan.get('style', 'hard')
    E = EASE.get(style, EASE['hard'])
    amap = json.load(open(plan['audio_map'])) if plan.get('audio_map') else {}
    t0 = int(round(plan.get('music_start', amap.get('from_s', 0) and 0) * 1000)) if plan.get('music_start') else 0
    dur = int(round(plan['duration'] * 1000))

    # clips (placeholders on the beat grid)
    clips = plan.get('clips', 'auto:downbeats')
    if isinstance(clips, str):
        grid = [x - t0 for x in amap.get(clips.split(':')[1], []) if 0 < x - t0 < dur - 300]
        bounds = [0] + grid + [dur]
        clips = [[bounds[i] / 1000, bounds[i + 1] / 1000, f'Клип {i + 1}'] for i in range(len(bounds) - 1)]
    layers, nid = [], 100000
    for i, (s, e, *lab) in enumerate(clips):
        nid += 1
        L = Layer('shape', nid, (lab[0] if lab else f'Клип {i + 1}') + ' - Заливка -> Медиа', int(round(s * 1000)), int(round(e * 1000)))
        L.attrs = {'fillType': 'color', 's': '.rect'}
        L.static = {'location': f'{fmt(W / 2)},{fmt(H / 2)},{fmt(0)}', 'scale': f'{fmt(1)},{fmt(1)}'}
        shade = 0x30 + (i % 2) * 0x18
        L.extra = f'    <fillColor value="#ff{shade:02x}{shade:02x}{shade:02x}" />\n    <property name="size" type="vec2" value="{fmt(W)},{fmt(H)}" />'
        layers.append(L)
    cuts = [L.start for L in layers[1:]]

    def at(ms):
        return next((L for L in layers if L.start <= ms < L.end), None)

    overlays = []
    for fx in plan.get('fx', []):
        pre, pw = fx['preset'], float(fx.get('power', 1))
        evs = events(fx.get('on', 'beats'), amap, t0, dur, cuts)
        if pre == 'slow_zoom':
            for L in layers:
                L.key('scale', L.start, (1.0, 1.0)); L.key('scale', L.end, (1 + 0.08 * pw,) * 2, EASE['flow'])
            continue
        if pre == 'flash':
            nid += 1
            fl = Layer('shape', nid, 'Вспышка', 0, dur)
            fl.attrs = {'fillType': 'color', 's': '.rect', 'blending': fx.get('blend', 'screen')}
            fl.static = {'location': f'{fmt(W / 2)},{fmt(H / 2)},{fmt(0)}', 'scale': f'{fmt(1)},{fmt(1)}'}
            fl.extra = f'    <fillColor value="{fx.get("color", "#ffffffff")}" />\n    <property name="size" type="vec2" value="{fmt(W)},{fmt(H)}" />'
            fl.key('opacity', 0, 0.0)
            for ev in evs:
                fl.key('opacity', ev - F, 0.0); fl.key('opacity', ev, min(1.0, 0.9 * pw), EASE['hold'])
                fl.key('opacity', ev + 4 * F, 0.0, EASE['out'])
            overlays.append(fl)
            continue
        for ev in evs:
            L = at(ev)
            if not L:
                continue
            if pre == 'punch':
                L.key('scale', ev - F, (1.0, 1.0)); L.key('scale', ev + 2 * F, (1 + 0.18 * pw,) * 2, E)
                L.key('scale', ev + 9 * F, (1.0, 1.0), EASE['out'])
            elif pre == 'shake':
                cx, cy = W / 2, H / 2
                for k, (dx, dy) in enumerate([(0, 0), (34, -22), (-28, 18), (20, -14), (-12, 9), (6, -4), (0, 0)]):
                    L.key('location', ev + (k - 1) * F if k else ev - F, (cx + dx * pw, cy + dy * pw, 0.0))
            elif pre == 'rgb':
                eid = 'com.alightcreative.effects.rgbsep'
                L.fx(eid, 'strength', 'float', ev - F, 0.0); L.fx(eid, 'strength', 'float', ev, 2.5 * pw, EASE['hold'])
                L.fx(eid, 'strength', 'float', ev + 4 * F, 0.0, EASE['out'])
                L.fx(eid, 'angle', 'float', None, None, static=fmt(0)); L.fx(eid, 'centerChannel', 'int', None, None, static='1')
                L.fx(eid, 'mode', 'int', None, None, static='1')
            elif pre == 'exposure':
                eid = 'com.alightcreative.effects.exposure'
                L.fx(eid, 'exposure', 'float', ev - F, 0.0); L.fx(eid, 'exposure', 'float', ev, 1.5 * pw, EASE['hold'])
                L.fx(eid, 'exposure', 'float', ev + 6 * F, 0.0, EASE['out'])
                L.fx(eid, 'gamma', 'float', None, None, static=fmt(1)); L.fx(eid, 'offset', 'float', None, None, static=fmt(0))
            elif pre == 'blur_in':
                eid = 'com.alightcreative.effects.gaussianblur'
                L.fx(eid, 'strength', 'float', ev, 3.0 * pw); L.fx(eid, 'strength', 'float', ev + 6 * F, 0.0, E)
            else:
                sys.exit(f'unknown preset {pre}')

    for t in plan.get('texts', []):
        nid += 1
        T = Layer('text', nid, t['text'], int(t.get('from', 0) * 1000), int(t.get('to', plan['duration']) * 1000))
        font = t.get('font', 'Unbounded').replace(' ', '+')
        T.attrs = {'fillType': 'color', 'size': fmt(t.get('size', 40)), 'font': f'googlefonts?name={font}&weight={t.get("weight", 800)}',
                   'wrapWidth': str(W - 120), 'align': 'center'}
        x, y = t.get('pos', [W / 2, H * 0.15])
        T.static = {'location': f'{fmt(x)},{fmt(y)},{fmt(0)}', 'scale': f'{fmt(1)},{fmt(1)}'}
        T.extra = f'    <fillColor value="{t.get("color", "#ffff1f3d")}" />\n    <content>{escape(t["text"])}</content>'
        overlays.append(T)

    attrs = {'title': plan.get('title', 'ERAJ EDITZ'), 'width': W, 'height': H, 'exportWidth': W, 'exportHeight': H,
             'precompose': 'dynamicResolution', 'bgcolor': '#ff000000', 'totalTime': dur, 'fps': fps, 'modifiedTime': 0,
             'amver': '43475', 'ffver': '105', 'am': 'com.alightcreative.motion/4.3.4', 'amplatform': 'android',
             'retime': 'freeze', 'retimeAdaptFPS': 'false'}
    if tmpl:
        import xml.etree.ElementTree as ET
        r = ET.parse(tmpl).getroot()
        for k in ('amver', 'ffver', 'am', 'amplatform'):
            if k in r.attrib:
                attrs[k] = r.attrib[k]
    mk = plan.get('markers', 'beats')
    marks = [x - t0 for x in amap.get(mk, [])] if mk != 'none' else []
    body = [f'<?xml version=\'1.0\' encoding=\'UTF-8\' ?><!--\nERAJ EDITZ / eraj-edits tools/am/am_build.py\n-->',
            '<scene ' + ' '.join(f'{k}={quoteattr(str(v))}' for k, v in attrs.items()) + '>']
    body += [f'  <bookmark t="{m}" />' for m in marks if 0 <= m <= dur]
    body += [L.xml() for L in layers + overlays]   # later layers draw on top
    body.append('</scene>\n')
    open(out, 'w', encoding='utf-8').write('\n'.join(body))
    r = subprocess.run([sys.executable, os.path.join(HERE, 'am_lint.py'), out], capture_output=True, text=True)
    print(f'{out}: {len(layers)} clips, {len(overlays)} overlays, {len(marks)} markers')
    print(r.stdout.strip())
    sys.exit(r.returncode)


if __name__ == '__main__':
    main()
