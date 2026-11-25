exec(open("icon.py").read().split("def full")[0])
WM=open("wordmark.d").read(); WW=float(open("wordmark.w").read())
NS='xmlns="http://www.w3.org/2000/svg"'
def defs(cy="#00E5FF",og="#FF9F0A"):
    return f'''<defs>
 <linearGradient id="chr" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#F2F4F7"/><stop offset=".28" stop-color="#9AA1AC"/><stop offset=".5" stop-color="#4A505A"/><stop offset=".62" stop-color="#B9BFC8"/><stop offset="1" stop-color="#3B4049"/></linearGradient>
 <linearGradient id="neo" gradientUnits="userSpaceOnUse" x1="28" y1="78" x2="88" y2="18"><stop offset="0" stop-color="{cy}"/><stop offset=".45" stop-color="{cy}"/><stop offset=".62" stop-color="{og}"/><stop offset="1" stop-color="{og}"/></linearGradient>
 <filter id="glow" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="2.2"/></filter></defs>'''
def art_full(gap="#0A0B0D"):
    return f'''<path d="{E}" fill="url(#chr)" stroke="#1B1E24" stroke-width="1.2" stroke-linejoin="round"/>
<path d="{E}" fill="none" stroke="#FFF" stroke-opacity=".35" stroke-width=".5" transform="translate(.6 .6) scale(.988)"/>
<path d="{CURVE}" fill="none" stroke="{gap}" stroke-width="7.5" stroke-linecap="round"/>
<path d="{ARROW}" fill="{gap}" stroke="{gap}" stroke-width="5" stroke-linejoin="round"/>
<g filter="url(#glow)" opacity=".9"><path d="{CURVE}" fill="none" stroke="url(#neo)" stroke-width="5.5" stroke-linecap="round"/><path d="{ARROW}" fill="#FF9F0A"/></g>
<path d="{CURVE}" fill="none" stroke="url(#neo)" stroke-width="4" stroke-linecap="round"/>
<path d="{CURVE}" fill="none" stroke="#FFF" stroke-opacity=".7" stroke-width="1" stroke-linecap="round"/>
<path d="{ARROW}" fill="#FF9F0A" stroke="#FF9F0A" stroke-width="1.5" stroke-linejoin="round"/>
<path d="M73 12L93 14L81 21Z" fill="#FFD08A" opacity=".55"/>'''
def art_flat(body, gap, neo="url(#neo)", arrow="#FF9F0A"):
    return f'''<path d="{E}" fill="{body}" stroke-linejoin="round"/>
<path d="{CURVE}" fill="none" stroke="{gap}" stroke-width="9" stroke-linecap="round"/>
<path d="{ARROW}" fill="{gap}" stroke="{gap}" stroke-width="6" stroke-linejoin="round"/>
<path d="{CURVE}" fill="none" stroke="{neo}" stroke-width="5" stroke-linecap="round"/>
<path d="{ARROW}" fill="{arrow}" stroke="{arrow}" stroke-width="1.5" stroke-linejoin="round"/>'''
def svg(vb, body, d=None): return f'<svg {NS} viewBox="{vb}">{d or defs()}{body}</svg>\n'
def appicon(art, bg="#15171C"):  # 512 icon, art scaled into safe zone
    return svg("0 0 512 512", f'<rect width="512" height="512" rx="116" fill="{bg}"/><g transform="translate(76 80) scale(3.6)">{art}</g>')
def lockup(art, txt, bg=None):
    s=0.72; w=118+WW*s+8
    r=f'<rect x="-14" y="-6" width="{w+28}" height="108" rx="18" fill="{bg}"/>' if bg else ""
    return svg(f"-14 -6 {w+28} 108", r+art+f'<path transform="translate(118 75) scale({s})" d="{WM}" fill="{txt}"/>')
files={
 "eframe-icon.svg": svg("0 0 100 100", art_full()),
 "eframe-icon-small.svg": svg("0 0 100 100", art_flat("#C9CED6","#15171C")),
 "eframe-app-icon.svg": appicon(art_full("#15171C")),
 "eframe-app-icon-small.svg": appicon(art_flat("#C9CED6","#15171C")),
 "eframe-logo-dark.svg": lockup(art_full(), "#F3F4F6", "#0A0B0D"),
 "eframe-logo-transparent.svg": lockup(art_full(), "#F3F4F6"),
 "eframe-logo-light.svg": svg("-14 -6 0 0","",None),
 "eframe-wordmark.svg": svg(f"0 -80 {WW} 100", f'<path d="{WM}" fill="#F3F4F6"/>'),
 "eframe-mono-white.svg": lockup(art_flat("#FFFFFF","#0A0B0D","#FFFFFF","#FFFFFF"), "#FFFFFF", "#0A0B0D"),
 "eframe-mono-black.svg": lockup(art_flat("#0A0B0D","#FFFFFF","#0A0B0D","#0A0B0D"), "#0A0B0D", "#FFFFFF"),
}
# light: dark graphite E, deeper cyan for contrast on white
lt=lockup(art_flat("#2A2E36","#F6F7F9"), "#0A0B0D", "#F6F7F9").replace(defs(), defs("#0096AD","#FF9F0A"))
files["eframe-logo-light.svg"]=lt
import os; os.makedirs("out",exist_ok=True)
for n,c in files.items(): open("out/"+n,"w").write(c)
print(len(files))
