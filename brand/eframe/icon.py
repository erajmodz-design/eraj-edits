# Eframe icon v1: chrome E with neon curve (cyan->orange) ending in an arrow. 100x100 art box.
E = ("M34 12H76L71.5 25H40Q37 25 37 28V42H70L65.5 54H37V71H84L79.5 84H20V26Q20 12 34 12Z")
CURVE = "M76 77.5H34Q28.5 77.5 28.5 71Q28.5 52 46 48.5Q64 45 69 33Q71.5 26 77 22"
ARROW = "M73 12L93 14L80 30Z"
def full():
    return f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
<defs>
 <linearGradient id="chr" x1="0" y1="0" x2="0" y2="1">
  <stop offset="0" stop-color="#F2F4F7"/><stop offset=".28" stop-color="#9AA1AC"/>
  <stop offset=".5" stop-color="#4A505A"/><stop offset=".62" stop-color="#B9BFC8"/>
  <stop offset="1" stop-color="#3B4049"/></linearGradient>
 <linearGradient id="neo" gradientUnits="userSpaceOnUse" x1="28" y1="78" x2="88" y2="18">
  <stop offset="0" stop-color="#00E5FF"/><stop offset=".45" stop-color="#00E5FF"/>
  <stop offset=".62" stop-color="#FFB040"/><stop offset="1" stop-color="#FF9F0A"/></linearGradient>
 <filter id="glow" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="2.2"/></filter>
</defs>
<path d="{E}" fill="url(#chr)" stroke="#1B1E24" stroke-width="1.2" stroke-linejoin="round"/>
<path d="{E}" fill="none" stroke="#FFFFFF" stroke-opacity=".35" stroke-width=".5" transform="translate(.6 .6) scale(.988)"/>
<path d="{CURVE}" fill="none" stroke="#0A0B0D" stroke-width="7.5" stroke-linecap="round"/>
<path d="{ARROW}" fill="#0A0B0D" stroke="#0A0B0D" stroke-width="5" stroke-linejoin="round"/>
<g filter="url(#glow)" opacity=".9"><path d="{CURVE}" fill="none" stroke="url(#neo)" stroke-width="5.5" stroke-linecap="round"/><path d="{ARROW}" fill="#FF9F0A"/></g>
<path d="{CURVE}" fill="none" stroke="url(#neo)" stroke-width="4" stroke-linecap="round"/>
<path d="{CURVE}" fill="none" stroke="#FFFFFF" stroke-opacity=".7" stroke-width="1" stroke-linecap="round"/>
<path d="{ARROW}" fill="#FF9F0A" stroke="#FF9F0A" stroke-width="1.5" stroke-linejoin="round"/>
<path d="M73 12L93 14L81 21Z" fill="#FFD08A" opacity=".55"/>
</svg>'''
open("icon-full.svg","w").write(full())
open("view.html","w").write('<body style="margin:0;background:#0A0B0D;display:flex;gap:30px;padding:30px;align-items:center">'
 '<div style="width:420px;height:420px;border-radius:96px;background:#15171C;display:grid;place-items:center"><img src="icon-full.svg" width="300"></div>'
 '<div style="width:96px;height:96px;border-radius:22px;background:#15171C;display:grid;place-items:center"><img src="icon-full.svg" width="70"></div>'
 '<div style="width:48px;height:48px;border-radius:11px;background:#15171C;display:grid;place-items:center"><img src="icon-full.svg" width="35"></div></body>')
