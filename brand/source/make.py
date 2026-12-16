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
for kind,title in (('mark','Kith.town'),('mark-small','Kith.town'),('wordmark','Kith.town'),('wordmark-small','Kith.town'),('square','Kith.town')):
    col=J(kind); mono=J(kind+'-mono') if os.path.exists(f'{H}/flat/{kind}-mono.json') else None
    monod=mono['paths'][INK] if mono else union_all(col['paths'].values())
    vb=col['viewBox']
    for t,(bg,ink,emb,ismono) in TR.items():
        body=(f'<path fill="{ink}" fill-rule="evenodd" d="{monod}"/>' if ismono else
              f'<path fill="{ink}" fill-rule="evenodd" d="{col["paths"][INK]}"/><path fill="{emb}" fill-rule="evenodd" d="{col["paths"][EMB]}"/>')
        w(f'kith-{kind}-{t}',svg(vb,body,title))
    w(f'kith-{kind}-currentcolor',svg(vb,f'<path fill="currentColor" fill-rule="evenodd" d="{monod}"/>',title))
    files[kind]={'viewBox':vb,'mono':monod,'ink':col['paths'][INK],'ember':col['paths'][EMB]}
json.dump(files,open(f'{H}/brand.json','w'))  # the paths packages/ui/src/internal/kithtown-stamp-art.ts carries
# pattern tile: shared seats lattice, grey, one period (86.6025 x 50)
mk=files['mark']['mono']; Wt=86.6025; Ht=50
uses=''.join(f'<use href="#t" x="{x-32:.4f}" y="{y-32:.4f}"/>' for x,y in ((0,0),(Wt,0),(0,Ht),(Wt,Ht),(Wt/2,Ht/2)))
for n,(bg,grey) in {'coal':('#160f0b','#4a382c'),'paper':('#fbf4ea','#e3d1bc')}.items():
    open(f'{OUT}/kith-pattern-{n}.svg','w').write(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {Wt} {Ht}" width="{Wt}" height="{Ht}"><defs><path id="t" fill-rule="evenodd" d="{mk}"/></defs><rect width="100%" height="100%" fill="{bg}"/><g fill="{grey}">{uses}</g></svg>\n')
open(f'{OUT}/kith-pattern-tile.svg','w').write(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {Wt} {Ht}" width="{Wt}" height="{Ht}"><defs><path id="t" fill-rule="evenodd" d="{mk}"/></defs><g fill="#000">{uses}</g></svg>\n')
print(len(os.listdir(OUT)),'files')
