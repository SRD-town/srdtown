"""Flatten a drawn SVG (strokes, masks, clips, transforms) into one filled path.
usage: outline.py in.svg  -> prints JSON {viewBox, d}"""
import sys, re, json, math, pathops
import xml.etree.ElementTree as ET
from fontTools.svgLib.path import parse_path
NS='{http://www.w3.org/2000/svg}'
def mat_mul(a,b):
    return (a[0]*b[0]+a[2]*b[1], a[1]*b[0]+a[3]*b[1], a[0]*b[2]+a[2]*b[3], a[1]*b[2]+a[3]*b[3], a[0]*b[4]+a[2]*b[5]+a[4], a[1]*b[4]+a[3]*b[5]+a[5])
I=(1,0,0,1,0,0)
def parse_tf(s):
    m=I
    for fn,args in re.findall(r'(\w+)\(([^)]*)\)',s or ''):
        v=[float(x) for x in re.split(r'[ ,]+',args.strip()) if x]
        if fn=='translate': t=(1,0,0,1,v[0],v[1] if len(v)>1 else 0)
        elif fn=='scale': t=(v[0],0,0,v[1] if len(v)>1 else v[0],0,0)
        else: raise ValueError(fn)
        m=mat_mul(m,t)
    return m
def xf(p,m):
    out=pathops.Path(); pen=out.getPen(); ap=lambda q:(m[0]*q[0]+m[2]*q[1]+m[4], m[1]*q[0]+m[3]*q[1]+m[5])
    p.convertConicsToQuads()
    for verb,pts in p:
        v=int(verb); pts=[ap(q) for q in pts]
        if v==0: pen.moveTo(*pts)
        elif v==1: pen.lineTo(*pts)
        elif v==2: pen.qCurveTo(*pts)
        elif v==4: pen.curveTo(*pts)
        elif v==5: pen.closePath()
    return out
def from_d(d):
    p=pathops.Path(); parse_path(d,p.getPen()); return p
def circ(cx,cy,r):
    k=0.5522847498*r; p=pathops.Path(); pen=p.getPen()
    pen.moveTo((cx+r,cy)); pen.curveTo((cx+r,cy+k),(cx+k,cy+r),(cx,cy+r)); pen.curveTo((cx-k,cy+r),(cx-r,cy+k),(cx-r,cy))
    pen.curveTo((cx-r,cy-k),(cx-k,cy-r),(cx,cy-r)); pen.curveTo((cx+k,cy-r),(cx+r,cy-k),(cx+r,cy)); pen.closePath(); return p
def rect(x,y,w,h):
    p=pathops.Path(); pen=p.getPen(); pen.moveTo((x,y)); pen.lineTo((x+w,y)); pen.lineTo((x+w,y+h)); pen.lineTo((x,y+h)); pen.closePath(); return p
def U(a,b):
    if a is None: return b
    if b is None: return a
    return pathops.op(a,b,pathops.PathOp.UNION)
CAP={'butt':pathops.LineCap.BUTT_CAP,'round':pathops.LineCap.ROUND_CAP,'square':pathops.LineCap.SQUARE_CAP}
JOIN={'miter':pathops.LineJoin.MITER_JOIN,'round':pathops.LineJoin.ROUND_JOIN,'bevel':pathops.LineJoin.BEVEL_JOIN}
def shape_of(el,st):
    tag=el.tag.replace(NS,'')
    if tag=='path': p=from_d(el.get('d'))
    elif tag=='circle': p=circ(float(el.get('cx',0)),float(el.get('cy',0)),float(el.get('r')))
    elif tag=='rect': p=rect(float(el.get('x',0)),float(el.get('y',0)),float(el.get('width')),float(el.get('height')))
    else: return None
    stroke=el.get('stroke',st.get('stroke')); fill=el.get('fill',st.get('fill','#000'))
    if stroke and stroke!='none':
        sw=float(el.get('stroke-width',st.get('stroke-width',1)))
        p.stroke(sw,CAP[el.get('stroke-linecap',st.get('stroke-linecap','butt'))],JOIN[el.get('stroke-linejoin',st.get('stroke-linejoin','miter'))],float(el.get('stroke-miterlimit',st.get('stroke-miterlimit',4))))
        col=stroke
    elif fill=='none': return None
    else: col=fill
    p.convertConicsToQuads(); p=pathops.op(p,p,pathops.PathOp.UNION)
    return p,col
class Flat:
    def __init__(s,root): s.ids={e.get('id'):e for e in root.iter() if e.get('id')}
    def walk(s,el,m,st,acc):
        """acc: dict colour->path (union). colours: white = keep, black = cut (inside masks)."""
        tag=el.tag.replace(NS,'')
        if tag in ('clipPath','mask','defs'): return
        st=dict(st)
        for k in ('stroke','fill','stroke-width','stroke-linecap','stroke-linejoin','stroke-miterlimit'):
            if el.get(k) is not None and tag=='g': st[k]=el.get(k)
        m=mat_mul(m,parse_tf(el.get('transform')))
        if tag=='g':
            cp=el.get('clip-path'); mk=el.get('mask')
            sub={}
            for c in el: s.walk(c,m,st,sub)
            if cp:
                clip=s.region(s.ids[re.search(r'#([^)]+)',cp).group(1)],m)
                sub={k:pathops.op(v,clip,pathops.PathOp.INTERSECTION) for k,v in sub.items()}
            if mk: sub=s.masked(sub,s.ids[re.search(r'#([^)]+)',mk).group(1)],m)
            for k,v in sub.items(): acc[k]=U(acc.get(k),v)
            return
        r=shape_of(el,st)
        if not r: return
        p,col=r; p=xf(p,m)
        mk=el.get('mask')
        if mk:
            sub=s.masked({col:p},s.ids[re.search(r'#([^)]+)',mk).group(1)],m); 
            for k,v in sub.items(): acc[k]=U(acc.get(k),v)
            return
        acc[col]=U(acc.get(col),p)
    def region(s,clip,m):
        acc={}
        for c in clip: s.walk(c,m,{},acc)
        out=None
        for v in acc.values(): out=U(out,v)
        return out
    def mask_region(s,mask,m):
        # paint order: later black cuts earlier white and vice versa
        keep=None
        for c in mask:
            acc={}; s.walk(c,m,{},acc)
            for col,v in acc.items():
                if col.lower() in ('#fff','#ffffff','white'): keep=U(keep,v)
                else: keep=pathops.op(keep,v,pathops.PathOp.DIFFERENCE) if keep else None
        return keep
    def masked(s,sub,mask,m):
        reg=s.mask_region(mask,I)  # mask units are user space of referencing element; our masks use userSpaceOnUse in same coords
        reg=xf(reg,m) if m!=I else reg
        return {k:pathops.op(v,reg,pathops.PathOp.INTERSECTION) for k,v in sub.items()}
def to_d(p,nd=2):
    f=lambda v:(('%.*f'%(nd,v)).rstrip('0').rstrip('.')) or '0'
    out=[]
    p.convertConicsToQuads()
    for verb,pts in p:
        c={0:'M',1:'L',2:'Q',4:'C',5:'Z'}[int(verb)]
        out.append(c+' '.join(f(x)+','+f(y) for x,y in pts))
    return ''.join(out)
def flatten(svgtext):
    root=ET.fromstring(svgtext); F=Flat(root); acc={}
    for c in root: F.walk(c,I,{},acc)
    return root.get('viewBox'),{k:to_d(v) for k,v in acc.items()}
if __name__=='__main__':
    vb,d=flatten(open(sys.argv[1]).read()); print(json.dumps({'viewBox':vb,'paths':d}))
