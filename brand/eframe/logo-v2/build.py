# Eframe logo v2 concepts (black first). Symbols in a 256 box; lockups height 256 with the Source Serif wordmark.
WM=open('wordmark.d').read(); WW=float(open('wordmark.w').read())
def svg(vb,body): return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{vb}">{body}</svg>\n'
A=('<path fill-rule="evenodd" d="M60 40H196V72H92V112H120V144H92V184H196V216H60Z"/>'
   '<path d="M152 94L186 128L152 162L118 128Z"/>')                       # E whose middle arm ends in a keyframe diamond
B=('<rect x="30" y="30" width="196" height="196" rx="48" fill="none" stroke="#000" stroke-width="20"/>'
   '<path d="M76 180C150 180 106 76 180 76" fill="none" stroke="#000" stroke-width="18" stroke-linecap="round"/>'
   '<path d="M76 162L94 180L76 198L58 180Z"/><path d="M180 58L198 76L180 94L162 76Z"/>')   # easing curve between two keys, in a frame
C=('<path d="M40 104V40H104V64H64V104Z"/><path d="M216 152V216H152V192H192V152Z"/>'
   '<path d="M106 36H150V66L138 80V220H118V80L106 66Z"/>')                 # crop corners + playhead
for n,b in (('a','') ,):pass
syms={'a':A,'b':B,'c':C}
for k,b in syms.items():
    open(f'{k}-symbol.svg','w').write(svg('0 0 256 256',b))
    # lockup: symbol 256 + gap 56 + wordmark with cap height 150, baseline at 203 (caps centred on the symbol)
    open(f'{k}-lockup.svg','w').write(svg(f'0 0 {256+56+WW:.0f} 256', b+f'<path transform="translate(312 203)" d="{WM}"/>'))
open('wordmark.svg','w').write(svg(f'0 -165 {WW:.0f} 215', f'<path d="{WM}"/>'))
