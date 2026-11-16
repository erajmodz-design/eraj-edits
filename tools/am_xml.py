"""Alight Motion project XML from an edit plan (the owner builds the edit in Alight Motion himself).

usage: am_xml.py plan.json out.xml

Every fact below was checked against real files, not guessed (notes/alight-motion-xml.md):
- format of real exports from AM 5.0.273 (andikachan/alight-web-editor presets): <scene> attributes, <shape s=".rect">,
  <property name="size" type="vec2"> holds HALF width/height, location "x,y,z", <bookmark t="ms"/>.
- <kf t> is the fraction 0..1 of the layer's duration; the easing `e` on a keyframe shapes the motion ARRIVING at that
  keyframe (AM code: KeyableKt uses keyframeClosestAfterTime.getEasing()).
- effect ids and parameter names come from the app's own effect definitions (assets/effects/*.xml in the APK).
Placeholders: each shot is a rectangle named SOURCE_NN filled with grey; in AM: tap the layer -> Fill -> Media -> pick the clip.
"""
import json, sys, time
from xml.sax.saxutils import escape, quoteattr

OUT_EASE = "cubicBezier 0.0 0.0 0.0 1.0"      # sharp start, long settle (most used in real presets)
IO_EASE = "cubicBezier 0.42 0.0 0.58 1.0"     # ease in-out

def f6(x): return f"{x:.6f}"

class Scene:
    def __init__(s, P):
        s.P = P; s.W, s.H = P["width"], P["height"]; s.fps = P.get("fps", 30); s.items = []; s.nid = 3000000000
    def id(s): s.nid += 1; return s.nid

    # ---------------------------------------------------------------- effects (verified ids and params)
    @staticmethod
    def effect(eid, props):
        out = [f'    <effect id="{eid}" locallyApplied="true">']
        for name, typ, v in props:
            if isinstance(v, list):                  # keyframes [(t, value, easing or None), ...]
                out.append(f'      <property name="{name}" type="{typ}">')
                for t, val, e in v: out.append(f'        <kf t="{f6(t)}" v="{val}"' + (f' e="{e}"' if e else "") + " />")
                out.append("      </property>")
            else: out.append(f'      <property name="{name}" type="{typ}" value="{v}" />')
        out.append("    </effect>"); return out

    def fx_for(s, kind, dur_ms):
        """effects per shot kind; frac(ms) turns a time inside the layer into the keyframe fraction."""
        frac = lambda ms: min(ms / max(dur_ms, 1), 1.0)
        fx = []
        if kind in ("hit", "drop"):
            fx += s.effect("com.alightcreative.effects.shake2", [
                ("mag", "float", [(0, f6(38 if kind == "drop" else 26), None), (frac(260), f6(0), OUT_EASE)]),
                ("freq", "float", f6(9)), ("evolution", "float", f6(0)), ("seed", "float", f6(0.3)),
                ("angle", "float", f6(45)), ("slack", "float", f6(0.6)), ("zshake", "float", f6(0))])
            fx += s.effect("com.alightcreative.effects.rgbsep", [
                ("strength", "float", [(0, f6(0.25 if kind == "drop" else 0.15), None), (frac(200), f6(0), OUT_EASE)]),
                ("angle", "float", f6(0)), ("centerChannel", "int", "1"), ("mode", "int", "2")])
        if kind == "drop":
            fx += s.effect("com.alightcreative.effects.zoomblur3", [
                ("strength", "float", [(0, f6(0.35), None), (frac(230), f6(0), OUT_EASE)]),
                ("radius", "float", f6(0.15)), ("cx", "float", f6(0.5)), ("cy", "float", f6(0.5)), ("adaptive", "bool", "true")])
        if kind == "whip":                            # directional smear in and out (build-up only)
            fx += s.effect("com.alightcreative.effects.dblur", [
                ("strength", "float", [(0, f6(0.3), None), (frac(100), f6(0), OUT_EASE), (max(0, 1 - frac(100)), f6(0), None), (1, f6(0.3), IO_EASE)]),
                ("angle", "float", f6(0))])
        if kind in ("hit", "drop", "beat", "whip"):
            fx += s.effect("com.alightcreative.effects.motionblur4", [("tune", "float", f6(1)), ("usePos", "bool", "true"),
                                                                   ("useScale", "bool", "true"), ("useAngle", "bool", "true")])
        return fx

    def scale_kfs(s, kind, dur_ms):
        frac = lambda ms: min(ms / max(dur_ms, 1), 1.0)
        if kind in ("hit", "drop"):                   # punch: starts zoomed, settles fast
            z = 1.22 if kind == "drop" else 1.15
            return [(0, z, None), (frac(220), 1.0, OUT_EASE), (1, 1.04, None)]
        if kind == "whip": return [(0, 1.08, None), (frac(180), 1.0, OUT_EASE), (1, 1.03, None)]
        if kind == "beat": return [(0, 1.0, None), (1, 1.06, None)]
        if kind == "story": return [(0, 1.0, None), (1, 1.08, IO_EASE)]
        if kind == "final": return [(0, 1.0, None), (1, 1.15, IO_EASE)]
        return None

    # ---------------------------------------------------------------- layers
    def source(s, n, a, b, label, kind):
        dur = b - a; L = [f'  <shape id="{s.id()}" label={quoteattr(f"SOURCE_{n:02d} · {label}")} startTime="{a}" endTime="{b}" fillType="color" mediaFillMode="fill" s=".rect">',
                          "    <transform>", f'      <location value="{f6(s.W / 2)},{f6(s.H / 2)},{f6(0)}" />']
        kf = s.scale_kfs(kind, dur)
        if kf:
            L.append("      <scale>")
            for t, z, e in kf: L.append(f'        <kf t="{f6(t)}" v="{f6(z)},{f6(z)}"' + (f' e="{e}"' if e else "") + " />")
            L.append("      </scale>")
        L.append("    </transform>")
        grey = 0x40 + (n * 23) % 0x50
        L.append(f'    <fillColor value="#ff{grey:02x}{grey:02x}{grey + 0x10:02x}" />')
        L += s.fx_for(kind, dur)
        L.append(f'    <property name="size" type="vec2" value="{f6(s.W / 2)},{f6(s.H / 2)}" />'); L.append("  </shape>")
        s.items.append(L)

    def flash(s, a, b, color="#ffffffff", peak=1.0):
        """full-frame colour solid that fades out (white flash on drops, black for the fade-out)."""
        L = [f'  <shape id="{s.id()}" label="FLASH" startTime="{a}" endTime="{b}" fillType="color" mediaFillMode="fill" s=".rect">',
             "    <transform>", f'      <location value="{f6(s.W / 2)},{f6(s.H / 2)},{f6(0)}" />', "      <opacity>",
             f'        <kf t="0.000000" v="{f6(peak)}" />', f'        <kf t="1.000000" v="0.000000" e="{OUT_EASE}" />',
             "      </opacity>", "    </transform>", f'    <fillColor value="{color}" />',
             f'    <property name="size" type="vec2" value="{f6(s.W / 2)},{f6(s.H / 2)}" />', "  </shape>"]
        s.items.append(L)

    def fade_to(s, a, b, color="#ff000000"):
        L = [f'  <shape id="{s.id()}" label="FADE OUT" startTime="{a}" endTime="{b}" fillType="color" mediaFillMode="fill" s=".rect">',
             "    <transform>", f'      <location value="{f6(s.W / 2)},{f6(s.H / 2)},{f6(0)}" />', "      <opacity>",
             '        <kf t="0.000000" v="0.000000" />', f'        <kf t="1.000000" v="1.000000" e="{IO_EASE}" />',
             "      </opacity>", "    </transform>", f'    <fillColor value="{color}" />',
             f'    <property name="size" type="vec2" value="{f6(s.W / 2)},{f6(s.H / 2)}" />', "  </shape>"]
        s.items.append(L)

    def subtitle(s, end, words, cfg):
        """word-by-word: one text layer per state of the phrase (each new word pops in), the full phrase holds to `end`."""
        size = cfg.get("size", 60); font = cfg.get("font", "Montserrat"); weight = cfg.get("weight", 800); y = s.H * cfg.get("y", 0.86)
        for k, (w, t) in enumerate(words):
            a = int(t * 1000); b = int(words[k + 1][1] * 1000) if k + 1 < len(words) else int(end * 1000)
            if b - a < 30: continue
            txt = " ".join(x for x, _ in words[:k + 1]); pop = min(120 / max(b - a, 1), 1.0)
            L = [f'  <text id="{s.id()}" label={quoteattr("SUB · " + txt)} startTime="{a}" endTime="{b}" fillType="color" mediaFillMode="fill" '
                 f'size="{f6(size)}" font={quoteattr(f"googlefonts?name={font}&weight={weight}")} wrapWidth="{int(s.W * 0.86)}" align="center">',
                 "    <transform>", f'      <location value="{f6(s.W / 2)},{f6(y)},{f6(0)}" />', "      <scale>",
                 f'        <kf t="0.000000" v="1.080000,1.080000" />', f'        <kf t="{f6(pop)}" v="1.000000,1.000000" e="{OUT_EASE}" />',
                 "      </scale>", "    </transform>", f'    <fillColor value="{cfg.get("color", "#ffffffff")}" />']
            L += s.effect("com.alightcreative.effects.shadow", [("radius", "float", f6(6)), ("sdx", "float", f6(0)), ("sdy", "float", f6(4))])
            L += [f"    <content>{escape(txt)}</content>", "  </text>"]
            s.items.append(L)

    def xml(s, total_ms, marks):
        now = int(time.time() * 1000)
        head = ["<?xml version='1.0' encoding='UTF-8' ?><!--", "Created for Alight Motion by tools/am_xml.py (ERAJ EDITZ)", "-->",
                f'<scene title={quoteattr(s.P["title"])} width="{s.W}" height="{s.H}" exportWidth="{s.W}" exportHeight="{s.H}" '
                f'precompose="dynamicResolution" bgcolor="#ff000000" totalTime="{total_ms}" fps="{s.fps}" modifiedTime="{now}" '
                f'amver="1028425" ffver="106" am="com.alightcreative.motion/5.0.273.1028425" amplatform="android" retime="freeze" retimeAdaptFPS="false">']
        body = [f'  <bookmark t="{m}" />' for m in marks]
        for L in s.items: body += L
        return "\n".join(head + body + ["</scene>"]) + "\n"

def main():
    P = json.load(open(sys.argv[1])); S = Scene(P); ms = lambda x: int(round(x * 1000))
    for n, sh in enumerate(P["shots"], 1): S.source(n, ms(sh["a"]), ms(sh["b"]), sh["label"], sh["kind"])
    for fl in P.get("flashes", []): S.flash(ms(fl[0]), ms(fl[0] + fl[1]), fl[2] if len(fl) > 2 else "#ffffffff")
    if "fade_out" in P: S.fade_to(ms(P["fade_out"][0]), ms(P["fade_out"][1]))
    for sub in P.get("subs", []): S.subtitle(sub["end"], sub["words"], P.get("sub_style", {}))
    total = ms(P["total"]); marks = sorted({ms(x) for x in P.get("bookmarks", [])})
    open(sys.argv[2], "w", encoding="utf-8").write(S.xml(total, marks))
    print(f"{sys.argv[2]}: {len(P['shots'])} SOURCE layers, {len(P.get('flashes', []))} flashes, {sum(len(x['words']) for x in P.get('subs', []))} subtitle words, {len(marks)} beat bookmarks")

if __name__ == "__main__": main()
