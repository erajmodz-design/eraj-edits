# Concept 1 "E из клипов", v2: the stem is a playhead (thin line + pentagon head that rises above the clips),
# three rounded clip bars hang off it like clips on a timeline; middle clip shorter. Grid unit 4.
CLIP_H=44; GAP=8
HEAD='M44 20H88V42L66 58L44 42Z'                 # playhead head (pentagon), 48 wide
LINE=(54,40,24,196)                              # x,y,w,h of playhead line (to y=240)
X0=LINE[0]+LINE[2]+GAP                           # clips start right of the line
YS=[64,128-CLIP_H/2+18,196-CLIP_H/2+16]          # top, middle, bottom clip tops
YS=[64,124,184]; ENDS=[220,180,220]
COLS=['#00E5FF','#FF9F0A','#EC6F63']
def body(stem,cols):
    return '<g transform="translate(-4 0)">'+_body(stem,cols)+'</g>'
def _body(stem,cols):
    s=f'<path d="{HEAD}" fill="{stem}"/><rect x="{LINE[0]}" y="{LINE[1]}" width="{LINE[2]}" height="{LINE[3]}" rx="12" fill="{stem}"/>'
    for y,e,c in zip(YS,ENDS,cols): s+=f'<rect x="{X0}" y="{y}" width="{e-X0}" height="{CLIP_H}" rx="{CLIP_H/2}" fill="{c}"/>'
    return s
svg=lambda vb,b:f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{vb}"><title>Eframe</title>{b}</svg>\n'
open('c1-symbol.svg','w').write(svg('0 0 256 256',body('#1E2328',COLS)))
open('c1-symbol-black.svg','w').write(svg('0 0 256 256',body('#000',['#000']*3)))
open('c1-symbol-white.svg','w').write(svg('0 0 256 256',body('#E6E9EE',COLS)))
WM=open('../logo-v2/wordmark.d').read(); WW=float(open('../logo-v2/wordmark.w').read())
open('c1-lockup.svg','w').write(svg(f'0 0 {256+56+WW:.0f} 256',body('#1E2328',COLS)+f'<path transform="translate(312 203)" fill="#1E2328" d="{WM}"/>'))
