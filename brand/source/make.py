"""Write brand/svg from the drawing. Run from anywhere:
    node brand/source/draw.js && python3 brand/source/make.py
needs: pip install skia-pathops fonttools"""
import json, os, pathops, sys, glob, subprocess
from outline import from_d, to_d, flatten
HERE=os.path.dirname(os.path.abspath(__file__)); H=HERE+'/.build'; OUT=os.path.join(HERE,'..','svg'); INK='#0a0b0c'; EMB='#0e0f10'
os.makedirs(H+'/flat',exist_ok=True)
for f in glob.glob(H+'/src/*.svg'):
    vb,paths=flatten(open(f).read()); json.dump({'viewBox':vb,'paths':paths},open(H+'/flat/'+os.path.basename(f)[:-4]+'.json','w'))
J=lambda n: json.load(open(f'{H}/flat/{n}.json'))
def union_all(paths):
    acc=None
    for d in paths:
        p=from_d(d); acc=p if acc is None else pathops.op(acc,p,pathops.PathOp.UNION)
    return to_d(acc)
TR={  # name: (ground, ink/plate/players, ember/GM, mono)
 'coal':('#160f0b','#fff6ec','#ff6a2b',False),'paper':('#fbf4ea','#22160f','#d9541a',False),
 'ember':('#ff6a2b','#160f0b','#fff6ec',False),'brass':('#31241c','#f3c35c',None,True),
 'black':('#ffffff','#000000',None,True),'white':('#160f0b','#ffffff',None,True)}
def svg(vb,body,title,bg=None,pad=0):
    x,y,w,h=[float(v) for v in vb.split()]
    vb2=f'{x-pad:g} {y-pad:g} {w+2*pad:g} {h+2*pad:g}'
    bgr=f'<rect x="{x-pad:g}" y="{y-pad:g}" width="{w+2*pad:g}" height="{h+2*pad:g}" fill="{bg}"/>' if bg else ''
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{vb2}" role="img" aria-label="{title}"><title>{title}</title>{bgr}{body}</svg>\n'
def w(n,s): open(f'{OUT}/{n}.svg','w').write(s)
files={}
for kind,title in (('mark','Kith.town'),('mark-small','Kith.town'),('wordmark','Kith.town'),('wordmark-small','Kith.town'),('stacked','Kith.town'),('wordmark-line','Kith.town'),('wordmark-small-line','Kith.town'),('stacked-line','Kith.town'),('icon','Kith.town'),('icon-frame','Kith.town')):
    col=J(kind); mono=J(kind+'-mono') if os.path.exists(f'{H}/flat/{kind}-mono.json') else None
    monod=mono['paths'][INK] if mono else union_all(col['paths'].values())
    vb=col['viewBox']
    for t,(bg,ink,emb,ismono) in TR.items():
        e=col['paths'].get(EMB)
        body=(f'<path fill="{ink}" fill-rule="evenodd" d="{monod}"/>' if ismono or not e else
              f'<path fill="{ink}" fill-rule="evenodd" d="{col["paths"][INK]}"/><path fill="{emb}" fill-rule="evenodd" d="{e}"/>')
        w(f'kith-{kind}-{t}',svg(vb,body,title))
    w(f'kith-{kind}-currentcolor',svg(vb,f'<path fill="currentColor" fill-rule="evenodd" d="{monod}"/>',title))
    files[kind]={'viewBox':vb,'mono':monod,'ink':col['paths'][INK],'ember':col['paths'].get(EMB,'')}
json.dump(files,open(f'{H}/brand.json','w'))  # the paths packages/ui/src/internal/kithtown-stamp-art.ts carries
# pattern tile: shared seats lattice, grey, one period (86.6025 x 50)
mk=files['mark']['mono']; Wt=86.6025; Ht=50
uses=''.join(f'<use href="#t" x="{x-32:.4f}" y="{y-32:.4f}"/>' for x,y in ((0,0),(Wt,0),(0,Ht),(Wt,Ht),(Wt/2,Ht/2)))
for n,(bg,grey) in {'coal':('#160f0b','#4a382c'),'paper':('#fbf4ea','#e3d1bc')}.items():
    open(f'{OUT}/kith-pattern-{n}.svg','w').write(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {Wt} {Ht}" width="{Wt}" height="{Ht}"><defs><path id="t" fill-rule="evenodd" d="{mk}"/></defs><rect width="100%" height="100%" fill="{bg}"/><g fill="{grey}">{uses}</g></svg>\n')
open(f'{OUT}/kith-pattern-tile.svg','w').write(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {Wt} {Ht}" width="{Wt}" height="{Ht}"><defs><path id="t" fill-rule="evenodd" d="{mk}"/></defs><g fill="#000">{uses}</g></svg>\n')
print(len(os.listdir(OUT)),'files')

# ---- adaptive files: coal colours, paper colours under prefers-color-scheme: light ----
AUTO=('<style>.i{fill:#fff6ec}.e{fill:#ff6a2b}@media (prefers-color-scheme:light){.i{fill:#22160f}.e{fill:#d9541a}}</style>')
for kind,v in files.items():
    body=AUTO+f'<path class="i" fill-rule="evenodd" d="{v["ink"]}"/>'+(f'<path class="e" fill-rule="evenodd" d="{v["ember"]}"/>' if v['ember'] else '')
    w(f'kith-{kind}-auto',svg(v['viewBox'],body,'Kith.town'))
# the lit table: a patch of the shared-seats lattice fading out round one lit table (GM north)
def lit_patch(name,style):
    R=150; cells=''
    for j in range(-8,9):
        for i in range(-5,6):
            for (ox,oy) in ((0,0),(Wt/2,Ht/2)):
                x=i*Wt+ox; y=j*Ht+oy
                if (x,y)==(0,0) or math.hypot(x,y)>R+40: continue
                cells+=f'<use href="#t" x="{x-32:.3f}" y="{y-32:.3f}"/>'
    lit=f'<path class="i" fill-rule="evenodd" d="{files["mark"]["ink"]}" transform="translate(-32 -32)"/><path class="e" fill-rule="evenodd" d="{files["mark"]["ember"]}" transform="translate(-32 -32)"/>'
    s=(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{-R} {-R} {2*R} {2*R}" role="img" aria-label="Kith.town"><title>Kith.town</title>{style}'
       f'<defs><path id="t" fill-rule="evenodd" d="{files["mark"]["mono"]}"/><radialGradient id="f"><stop offset=".35" stop-color="#fff"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>'
       f'<mask id="m"><rect x="{-R}" y="{-R}" width="{2*R}" height="{2*R}" fill="url(#f)"/></mask></defs>'
       f'<g class="g" mask="url(#m)">{cells}</g>{lit}</svg>\n')
    w(name,s)
import math
lit_patch('kith-lit-table-auto','<style>.g{fill:#4a382c}.i{fill:#fff6ec}.e{fill:#ff6a2b}@media (prefers-color-scheme:light){.g{fill:#e3d1bc}.i{fill:#22160f}.e{fill:#d9541a}}</style>')
lit_patch('kith-lit-table-coal','<style>.g{fill:#4a382c}.i{fill:#fff6ec}.e{fill:#ff6a2b}</style>')
lit_patch('kith-lit-table-paper','<style>.g{fill:#e3d1bc}.i{fill:#22160f}.e{fill:#d9541a}</style>')
# Kith's own public copy, so other sites can link the files at kith.town/brand/
import shutil
PUB=os.path.join(HERE,'..','..','apps','kith','public','brand'); os.makedirs(PUB,exist_ok=True)
for f in os.listdir(OUT): shutil.copy(os.path.join(OUT,f),PUB)
# app icons. kith-icon-<t>: no ground at all. kith-icon-plate-<t> (the default, Jrvs 12:35Z Dec 16): the
# ground fills the frame only, outside it is transparent. kith-icon-tile-<t>: full-bleed ground, for
# apple-touch-icon (iOS paints transparent corners black).
def scoop(W,r,d):
    R=r+d; k=math.sqrt(R*R-d*d); g=lambda v:f'{v:.3f}'.rstrip('0').rstrip('.')
    return (f'M{g(k)},{g(d)}H{g(W-k)}A{g(R)},{g(R)} 0 0 0 {g(W-d)},{g(k)}V{g(W-k)}A{g(R)},{g(R)} 0 0 0 {g(W-k)},{g(W-d)}'
            f'H{g(k)}A{g(R)},{g(R)} 0 0 0 {g(d)},{g(W-k)}V{g(k)}A{g(R)},{g(R)} 0 0 0 {g(k)},{g(d)}Z')
v=files['icon']
for n,(bg,ink,emb,_) in TR.items():
    if n not in ('coal','paper','ember'): continue
    art=f'<path fill="{ink}" fill-rule="evenodd" d="{v["ink"]}"/><path fill="{emb}" fill-rule="evenodd" d="{v["ember"]}"/>'
    w(f'kith-icon-tile-{n}',svg(v['viewBox'],f'<rect width="64" height="64" fill="{bg}"/>'+art,'Kith.town'))
    w(f'kith-icon-plate-{n}',svg(v['viewBox'],f'<path fill="{bg}" d="{scoop(64,9,2.8)}"/>'+art,'Kith.town'))
for f in os.listdir(OUT): shutil.copy(os.path.join(OUT,f),PUB)
print('auto + lit + public copy done')
