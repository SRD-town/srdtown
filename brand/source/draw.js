const fs=require('fs'),path=require('path');
let uid=0;const id=p=>`${p}${++uid}`;
const f=n=>+(+n).toFixed(2);
const D={ground:'#160f0b',raised:'#261b15',line:'#4a382c',ink:'#fff6ec',muted:'#cdbcad',ember:'#ff6a2b',brass:'#f3c35c'};
const L={ground:'#fbf4ea',raised:'#f2e6d6',ink:'#22160f',muted:'#6b5547',ember:'#d9541a',brass:'#a06f12'};

function glyph(ch,{H,sw,style,W,dotR}){
  const h=sw/2,butt=style==='butt';const y0=butt?0:h,y1=butt?H:H-h;
  const ext=(a,b,e)=>{const dx=b[0]-a[0],dy=b[1]-a[1],l=Math.hypot(dx,dy);return [b[0]+dx/l*e,b[1]+dy/l*e]};
  const p=a=>`${f(a[0])},${f(a[1])}`;
  switch(ch){
  case 'K':{W=W??H*0.5;
    if(butt){const A=[h,0.62*H],B=[h+W,0],S=[A[0]+0.38*(B[0]-A[0]),A[1]+0.38*(B[1]-A[1])],C=[h+W*1.06,H];
      const B2=ext(A,B,sw),C2=ext(S,C,sw);const su=Math.abs(B[1]-A[1])/Math.hypot(B[0]-A[0],B[1]-A[1]),sv=Math.abs(C[1]-S[1])/Math.hypot(C[0]-S[0],C[1]-S[1]);
      const inkR=Math.max(B[0]+h/su,C[0]+h/sv);
      return {inkR,paths:[`M${h},0V${H}`,`M${p(A)}L${p(B2)}`,`M${p(S)}L${p(C2)}`],clip:[0,inkR],geo:{A,B,S,C}}}
    const A=[h,y0+0.6*(y1-y0)],B=[h+W,y0],S=[A[0]+0.36*(B[0]-A[0]),A[1]+0.36*(B[1]-A[1])],C=[h+W,y1];
    return {inkR:W+sw,paths:[`M${h},${y0}V${y1}`,`M${p(A)}L${p(B)}`,`M${p(S)}L${p(C)}`]}}
  case 'I':return {inkR:sw,paths:[`M${h},${y0}V${y1}`]};
  case 'T':W=W??H*0.6;return butt?{inkR:W+sw,paths:[`M0,${h}H${W+sw}`,`M${h+W/2},0V${H}`]}:{inkR:W+sw,paths:[`M${h},${y0}H${h+W}`,`M${h+W/2},${y0}V${y1}`]};
  case 'H':W=W??H*0.58;return {inkR:W+sw,paths:[`M${h},${y0}V${y1}`,`M${h+W},${y0}V${y1}`,`M${h},${f(H*0.49)}H${h+W}`]};
  case 'O':{W=W??H*0.8;const cx=h+W/2,rx=W/2,cy=H/2,ry=H/2-h;return {inkR:W+sw,paths:[`M${f(cx-rx)},${cy}A${rx},${ry} 0 1 0 ${f(cx+rx)},${cy}A${rx},${ry} 0 1 0 ${f(cx-rx)},${cy}Z`]}}
  case 'W':{W=W??H;
    if(butt){const sn=H/Math.hypot(W/4,H),X=h/sn;const P=[[X,0],[X+W*.25,H],[X+W*.5,0],[X+W*.75,H],[X+W,0]];
      const a=ext(P[1],P[0],sw),b=ext(P[3],P[4],sw);
      return {inkR:X+W+h/sn,paths:[`M${p(a)}L${P.map(p).join('L')}L${p(b)}`],clip:[0,X+W+h/sn],join:'miter',geo:{P}}}
    const P=[[h,y0],[h+W*.25,y1],[h+W*.5,y0],[h+W*.75,y1],[h+W,y0]];return {inkR:W+sw,paths:[`M${P.map(p).join('L')}`]}}
  case 'N':{W=W??H*0.58;
    if(butt){const a=ext([h+W,H],[h,0],sw),b=ext([h,0],[h+W,H],sw);return {inkR:W+sw,paths:[`M${h},0V${H}`,`M${h+W},0V${H}`,`M${p(a)}L${p(b)}`],clip:[0,W+sw]}}
    return {inkR:W+sw,paths:[`M${h},${y1}V${y0}L${h+W},${y1}V${y0}`]}}
  case 'P':{W=W??H*0.48;const r=(y1-y0)*0.27;return {inkR:W+sw,paths:[`M${h},${y0}V${y1}`,`M${h},${y0}H${f(h+W-r)}A${f(r)},${f(r)} 0 0 1 ${f(h+W-r)},${f(y0+2*r)}H${h}`]}}
  case '6':{W=W??H*0.5;const r=W/2,cy=y1-r;return {inkR:W+sw,paths:[`M${h},${f(cy)}a${r},${r} 0 1 0 ${W},0a${r},${r} 0 1 0 ${-W},0`,`M${f(h+W*0.85)},${y0+1}C${f(h+W*0.3)},${y0+1} ${h},${f(y0+(y1-y0)*0.3)} ${h},${f(cy)}`]}}
  case 'E':W=W??H*0.44;return {inkR:W+sw,paths:[`M${h+W},${y0}H${h}V${y1}H${h+W}`,`M${h},${f((y0+y1)/2)}H${f(h+W*.82)}`]};
  case 'L':W=W??H*0.4;return {inkR:W+sw,paths:[`M${h},${y0}V${y1}H${h+W}`]};
  case 'V':W=W??H*0.58;return {inkR:W+sw,paths:[`M${h},${y0}L${f(h+W/2)},${y1}L${h+W},${y0}`]};
  case 'A':{W=W??H*0.62;const by=y0+(y1-y0)*.68,dx=W/2*.68;return {inkR:W+sw,paths:[`M${h},${y1}L${f(h+W/2)},${y0}L${h+W},${y1}`,`M${f(h+W/2-dx)},${f(by)}H${f(h+W/2+dx)}`]}}
  case 'Y':{W=W??H*0.56;const my=y0+(y1-y0)*.52;return {inkR:W+sw,paths:[`M${h},${y0}L${f(h+W/2)},${f(my)}L${h+W},${y0}`,`M${f(h+W/2)},${f(my)}V${y1}`]}}
  case 'U':{W=W??H*0.5;const r=W/2;return {inkR:W+sw,paths:[`M${h},${y0}V${f(y1-r)}A${r},${r} 0 0 0 ${h+W},${f(y1-r)}V${y0}`]}}
  case 'R':{W=W??H*0.48;const r=(y1-y0)*0.27;return {inkR:W+sw,paths:[`M${h},${y0}V${y1}`,`M${h},${y0}H${f(h+W-r)}A${f(r)},${f(r)} 0 0 1 ${f(h+W-r)},${f(y0+2*r)}H${h}`,`M${f(h+W-r)},${f(y0+2*r)}L${h+W},${y1}`]}}
  case 'B':{W=W??H*0.48;const d=y1-y0,r1=d*.235,r2=d*.265,ym=y0+2*r1;return {inkR:W+sw,paths:[`M${h},${y0}V${y1}`,`M${h},${y0}H${f(h+W-r1-2)}A${f(r1)},${f(r1)} 0 0 1 ${f(h+W-r1-2)},${f(ym)}H${h}`,`M${h},${f(ym)}H${f(h+W-r2)}A${f(r2)},${f(r2)} 0 0 1 ${f(h+W-r2)},${y1}H${h}`]}}
  case 'S':{W=W??H*0.46;const r=(y1-y0)/4,rx=W/2,cx=h+rx;return {inkR:W+sw,paths:[`M${f(cx+rx*.87)},${f(y0+r*.5)}A${rx},${f(r)} 0 0 0 ${cx},${y0}A${rx},${f(r)} 0 0 0 ${cx},${f(y0+2*r)}A${rx},${f(r)} 0 0 1 ${cx},${y1}A${rx},${f(r)} 0 0 1 ${f(cx-rx*.87)},${f(y1-r*.5)}`]}}
  case '2':{W=W??H*0.46;const r=W/2,cx=h+r;return {inkR:W+sw,paths:[`M${h},${f(y0+r)}A${r},${r} 0 1 1 ${f(cx+r*.707)},${f(y0+r+r*.707)}L${h},${y1}H${h+W}`]}}
  case '0':{W=W??H*0.5;const cx=h+W/2,rx=W/2,cy=H/2,ry=H/2-h;return {inkR:W+sw,paths:[`M${f(cx-rx)},${cy}A${rx},${ry} 0 1 0 ${f(cx+rx)},${cy}A${rx},${ry} 0 1 0 ${f(cx-rx)},${cy}Z`]}}
  case '1':{W=W??H*0.24;return {inkR:W+sw,paths:[`M${h},${f(y0+W)}L${h+W},${y0}V${y1}`]}}
  case 'G':{W=W??H*0.64;const rx=W/2,ry=(y1-y0)/2,cx=h+rx,cy=(y0+y1)/2,a=40*Math.PI/180;return {inkR:W+sw,paths:[`M${f(cx+rx*Math.cos(a))},${f(cy-ry*Math.sin(a))}A${rx},${ry} 0 1 0 ${h+W},${f(cy+1)}H${f(cx+rx*.1)}`]}}
  case 'M':{W=W??H*0.74;return {inkR:W+sw,paths:[`M${h},${y1}V${y0}L${f(h+W/2)},${f(y0+(y1-y0)*.62)}L${h+W},${y0}V${y1}`]}}
  case '.':{const r=dotR??sw*0.62;return {inkR:2*r,paths:[],dots:[{cx:r,cy:H-r,r}]}}
  }
  throw new Error('no glyph '+ch);
}
function text(str,o){
  const {H,sw,style='butt',gap,widths={},kern={},space=H*0.45}=o;let x=0,prev='';const items=[];
  for(const ch of str){ if(ch===' '){x+=space;prev=' ';continue}
    const g=glyph(ch,{H,sw,style,W:widths[ch],dotR:o.dotR});
    if(items.length&&prev!==' ')x+=gap+(kern[prev+ch]||0);
    items.push({ch,x,g});x+=g.inkR;prev=ch}
  const cap=style==='butt'?'butt':'round';
  return {w:x,H,items,
    strokes(color){return `<g fill="none" stroke="${color}" stroke-width="${sw}" stroke-linecap="${cap}" stroke-miterlimit="12">`+items.map(({x,g})=>{
      if(!g.paths.length)return '';const join=g.join||(cap==='round'?'round':'miter');
      const inner=g.paths.map(d=>`<path d="${d}" stroke-linejoin="${join}"/>`).join('');
      if(g.clip){const c=id('c');return `<g transform="translate(${f(x)},0)"><clipPath id="${c}"><rect x="${f(g.clip[0])}" y="0" width="${f(g.clip[1]-g.clip[0])}" height="${H}"/></clipPath><g clip-path="url(#${c})">${inner}</g></g>`}
      return `<g transform="translate(${f(x)},0)">${inner}</g>`}).join('')+`</g>`},
    dots(color){return items.map(({x,g})=>(g.dots||[]).map(d=>`<circle cx="${f(x+d.cx)}" cy="${f(d.cy)}" r="${f(d.r)}" fill="${color}"/>`).join('')).join('')}};
}
const T=(x,y,s)=>`<g transform="translate(${f(x)},${f(y)})">${s}</g>`;

function mark({ink,ember,mono}){
  const e=mono?ink:ember;let s=`<circle cx="32" cy="32" r="8.3" fill="none" stroke="${e}" stroke-width="4.4"/>`;
  [-90,-30,30,90,150,210].forEach((a,i)=>{const r=x=>x*Math.PI/180,c=i===0?e:ink;
    const p=(R,d)=>`${f(32+R*Math.cos(r(d)))},${f(32+R*Math.sin(r(d)))}`;
    s+=`<path d="M${p(17,a-16)}A17,17 0 0 1 ${p(17,a+16)}" fill="none" stroke="${c}" stroke-width="4.4" stroke-linecap="round"/><circle cx="${f(32+25*Math.cos(r(a)))}" cy="${f(32+25*Math.sin(r(a)))}" r="4" fill="${c}"/>`});
  return {w:64,h:64,svg:s};
}

// ---------- round 8 ----------
function markParts(){const r=x=>x*Math.PI/180,pt=(R,d)=>`${f(32+R*Math.cos(r(d)))},${f(32+R*Math.sin(r(d)))}`;
  const seat=(a,c)=>`<path d="M${pt(17,a-16)}A17,17 0 0 1 ${pt(17,a+16)}" fill="none" stroke="${c}" stroke-width="4.4" stroke-linecap="round"/><circle cx="${f(32+25*Math.cos(r(a)))}" cy="${f(32+25*Math.sin(r(a)))}" r="4" fill="${c}"/>`;
  return {players:c=>[-30,30,90,150,210].map(a=>seat(a,c)).join(''),gm:c=>`<circle cx="32" cy="32" r="8.3" fill="none" stroke="${c}" stroke-width="4.4"/>`+seat(-90,c)}}
const TS=(x,y,k,s)=>`<g transform="translate(${f(x)},${f(y)}) scale(${k})">${s}</g>`;
const rr=(x,y,w,h,r)=>`M${f(x+r)},${f(y)}H${f(x+w-r)}A${r},${r} 0 0 1 ${f(x+w)},${f(y+r)}V${f(y+h-r)}A${r},${r} 0 0 1 ${f(x+w-r)},${f(y+h)}H${f(x+r)}A${r},${r} 0 0 1 ${f(x)},${f(y+h-r)}V${f(y+r)}A${r},${r} 0 0 1 ${f(x+r)},${f(y)}Z`;
// scooped-corner plate, inset by d (arcs stay centred on the outer corners)
const scoop=(W,PH,r,d=0)=>{const R=r+d,k=Math.sqrt(R*R-d*d);return `M${f(k)},${d}H${f(W-k)}A${R},${R} 0 0 0 ${f(W-d)},${f(k)}V${f(PH-k)}A${R},${R} 0 0 0 ${f(W-k)},${f(PH-d)}H${f(k)}A${R},${R} 0 0 0 ${d},${f(PH-k)}V${f(k)}A${R},${R} 0 0 0 ${f(k)},${d}Z`};
function nameText(small,o={}){const H=small?54:70,sw=small?12.5:15;
  return text('KITH.TOWN',{H,sw,gap:small?9:12,widths:{K:H*.52,T:H*.6,H:H*.58,O:H*.76,W:H*.95,N:H*.6},kern:{'H.':-2,'.T':small?-18.2:-23,'TO':-5,'OW':-3},dotR:sw*.6,...o})}
const sub=(str,H,o={})=>text(str,{H,sw:f(H*.235),style:'round',gap:H*.34,space:H*.66,dotR:H*.14,widths:{O:H*.6,W:H*.9,T:H*.54,N:H*.52,H:H*.52,P:H*.44,I:0},...o});
function plate({W,PH,shape,cut,paint='',ink,y=0}){const m=id('m');
  return `<mask id="${m}" maskUnits="userSpaceOnUse" x="0" y="${y}" width="${f(W)}" height="${f(PH)}"><path d="${shape}" fill="#fff"/>${cut}</mask><rect y="${y}" width="${f(W)}" height="${f(PH)}" fill="${ink}" mask="url(#${m})"/>${paint}`}
const posts=(W,PH,ink,ks=[.2,.8],h=44)=>ks.map(k=>`<rect x="${f(W*k-7)}" y="${PH}" width="14" height="${h}" fill="${ink}"/>`).join('');
const border=(d)=>`<path d="${d}" fill="none" stroke="#000" stroke-width="3.2"/>`;

// A1 — City Limit
function A1({ink,ember,mono,small}){
  const t=nameText(small),pad=small?24:44,W=t.w+2*pad,PH=small?100:188,ty=small?23:36;
  let cut=T(pad,ty,t.strokes('#000')+(mono?t.dots('#000'):'')),paint=mono?'':T(pad,ty,t.dots(ember)),po='';
  if(!small){const s=sub('POP. YOUR TABLE',23),g=c=>T((W-s.w)/2,131,s.strokes(c)+s.dots(c));
    cut+=border(rr(9,9,W-18,PH-18,3));if(mono)cut+=g('#000');else paint+=g(ember);po=posts(W,PH,ink)}
  return {w:W,h:small?PH:PH+44,svg:plate({W,PH,shape:rr(0,0,W,PH,small?7:8),cut,paint,ink})+po};
}
// A2 — Enamel
function A2({ink,ember,mono,small}){
  const sw=small?12.5:15,dotR=small?sw*1.05:sw*1.1,t=nameText(small,{dotR,kern:{'H.':-1,'.T':-1,'TO':-5,'OW':-3}}),pad=small?26:70,W=t.w+2*pad,PH=small?100:172,ty=small?23:34;
  const dot=t.items.find(i=>i.ch==='.'),d=dot.g.dots[0],rsw=small?5.6:dotR*.42;
  const ring=c=>`<circle cx="${f(dot.x+d.cx)}" cy="${f(d.cy)}" r="${f(d.r-rsw/2)}" fill="none" stroke="${c}" stroke-width="${f(rsw)}"/>`;
  let cut=T(pad,ty,t.strokes('#000')+(mono?ring('#000'):'')),paint=mono?'':T(pad,ty,ring(ember));
  const r=small?13:22;
  if(!small){const s=sub('EST. 2026',22),g=c=>T((W-s.w)/2,122,s.strokes(c)+s.dots(c));
    cut+=border(scoop(W,PH,r,9))+[34,W-34].map(x=>`<circle cx="${f(x)}" cy="${PH/2}" r="6" fill="#000"/>`).join('');
    if(mono)cut+=g('#000');else paint+=g(ember)}
  return {w:W,h:PH,svg:plate({W,PH,shape:scoop(W,PH,r),cut,paint,ink})};
}
function fit(make,target){let lo=.4,hi=3;for(let i=0;i<40;i++){const m=(lo+hi)/2;make(m).w<target?lo=m:hi=m}return make((lo+hi)/2)}
// A3 — Highway (positive: letters on a bordered panel)
function A3({ink,ember,mono,small,raised}){
  const e=mono?ink:ember,fill=raised&&!mono?raised:'none';
  if(small){const t=nameText(true),pad=27,W=t.w+2*pad;
    return {w:W,h:100,svg:`<rect x="3.5" y="3.5" width="${f(W-7)}" height="93" rx="15" fill="${fill}" stroke="${ink}" stroke-width="7"/>`+T(pad,23,t.strokes(ink)+t.dots(e))}}
  const H=84,sw=18,pad=40,o={H,sw,gap:13,dotR:sw*.6};
  const l2=text('TOWN',{...o,widths:{T:H*.6,O:H*.76,W:H*.95,N:H*.6},kern:{TO:-5,OW:-3}});
  const l1=fit(m=>text('KITH.',{...o,widths:{K:H*.52*m,T:H*.6*m,H:H*.58*m},kern:{'H.':-2}}),l2.w);
  const W=l2.w+2*pad,y2=pad+H+18,yr=y2+H+24,ya=yr+22,yb=ya+22+15,PH=yb+22+36;
  const row=(a,b,y)=>{const A=sub(a,22),B=sub(b,22);return T(pad,y,A.strokes(e)+A.dots(e))+T(W-pad-B.w,y,B.strokes(e)+B.dots(e))};
  let s=`<rect x="3" y="3" width="${f(W-6)}" height="${f(PH-6)}" rx="20" fill="${fill}" stroke="${ink}" stroke-width="6"/>`
    +T(pad,pad,l1.strokes(ink)+l1.dots(e))+T(pad,y2,l2.strokes(ink))
    +`<path d="M${pad},${yr}H${f(W-pad)}" stroke="${ink}" stroke-width="3.2" stroke-linecap="round"/>`
    +row('POP','6',ya)+row('ELEV','LEVEL 1',yb)+`<rect x="${f(W/2-8)}" y="${PH}" width="16" height="52" fill="${ink}"/>`;
  return {w:W,h:PH+52,svg:s};
}
// A4 — Tavern (board hanging from a bracket)
function A4({ink,ember,mono,small}){
  const e=mono?ink:ember,t=nameText(small),st=c=>`fill="none" stroke="${c}" stroke-width="12" stroke-linecap="round"`;
  if(small){const pad=24,W=t.w+2*pad,PH=92,by=22;
    const cut=T(pad,by+19,t.strokes('#000')+(mono?t.dots('#000'):'')),paint=mono?'':T(pad,by+19,t.dots(ember));
    return {w:W,h:by+PH,svg:`<path d="M5,5H${f(W-5)}M44,5V${by+2}M${f(W-44)},5V${by+2}" ${st(ink)} stroke-linecap="round"/>`+plate({W,PH,y:by,shape:rr(0,by,W,PH,8),cut,paint,ink})}}
  const pad=40,W=t.w+2*pad,PH=178,bx=58,by=66,ay=19,ax=bx+W-66;
  const s=sub('GAME NIGHTS',22),g=c=>T(bx+(W-s.w)/2,by+124,s.strokes(c)+s.dots(c));
  let cut=T(bx+pad,by+34,t.strokes('#000')+(mono?t.dots('#000'):''))+`<g transform="translate(${bx},${by})">${border(rr(9,9,W-18,PH-18,5))}</g>`,paint=mono?'':T(bx+pad,by+34,t.dots(ember));
  if(mono)cut+=g('#000');else paint+=g(ember);
  const iron=`<path d="M8,8V${by+PH+26}M8,${ay}H${ax}M8,${ay+44}A44,44 0 0 0 52,${ay}M${bx+72},${ay}V${by+2}M${f(bx+W-72)},${ay}V${by+2}" ${st(ink)}/><circle cx="${f(ax+30)}" cy="${ay}" r="10.5" fill="${e}"/>`;
  const m=id('m');
  return {w:bx+W,h:by+PH+33,svg:iron+`<mask id="${m}" maskUnits="userSpaceOnUse" x="${bx}" y="${by}" width="${f(W)}" height="${PH}"><path d="${rr(bx,by,W,PH,10)}" fill="#fff"/>${cut}</mask><rect x="${bx}" y="${by}" width="${f(W)}" height="${PH}" fill="${ink}" mask="url(#${m})"/>${paint}`};
}
// A5 — Crest (the mark as the town emblem)
function A5({ink,ember,mono,small}){
  const t=nameText(small),mp=markParts(),PH=small?100:188,k=small?1.28:2.1,ms=64*k,mx=small?12:30,my=(PH-ms)/2;
  const nx=small?mx+ms+12:mx+ms+48,ty=small?23:36,W=nx+t.w+(small?24:44);
  let cut=T(nx,ty,t.strokes('#000')+(mono?t.dots('#000'):''))+TS(mx,my,k,mp.players('#000')+(mono?mp.gm('#000'):''));
  let paint=mono?'':T(nx,ty,t.dots(ember))+TS(mx,my,k,mp.gm(ember)),po='';
  if(!small){const s=sub('POP. 6',23),g=c=>T(nx,131,s.strokes(c)+s.dots(c));const dx=mx+ms+23;
    cut+=border(rr(9,9,W-18,PH-18,10))+`<path d="M${f(dx)},30V${PH-30}" stroke="#000" stroke-width="3.2" stroke-linecap="round"/>`;
    if(mono)cut+=g('#000');else paint+=g(ember);po=posts(W,PH,ink)}
  return {w:W,h:small?PH:PH+44,svg:plate({W,PH,shape:rr(0,0,W,PH,small?16:18),cut,paint,ink})+po};
}
// Lantern: heavy caps with an inline of light
function inlineOf(t,sw,isw,c){const e=sw/2,H=t.H,l=(a,b,k)=>`${f(a[0]+(b[0]-a[0])*k)},${f(a[1]+(b[1]-a[1])*k)}`;
  return `<g fill="none" stroke="${c}" stroke-width="${isw}" stroke-linecap="round" stroke-linejoin="round">`+t.items.map(({ch,x,g})=>{let d='';const R=g.inkR;
    if(ch==='K'){const {A,B,S,C}=g.geo;d=`M${e},${e}V${H-e}M${l(A,B,0)}L${l(A,B,.78)}M${l(S,C,0)}L${l(S,C,.82)}`}
    if(ch==='I')d=`M${e},${e}V${H-e}`;
    if(ch==='T')d=`M${e},${e}H${f(R-e)}M${f(R/2)},${e}V${H-e}`;
    if(ch==='H')d=`M${e},${e}V${H-e}M${f(R-e)},${e}V${H-e}M${e},${f(H*.49)}H${f(R-e)}`;
    if(ch==='O'){const cx=R/2,rx=R/2-e,ry=H/2-e;d=`M${f(cx-rx)},${H/2}A${f(rx)},${ry} 0 1 0 ${f(cx+rx)},${H/2}A${f(rx)},${ry} 0 1 0 ${f(cx-rx)},${H/2}Z`}
    if(ch==='W'){const P=g.geo.P,k=e/H;d=`M${l(P[0],P[1],k)}L${f(P[1][0])},${H-e}L${f(P[2][0])},${e}L${f(P[3][0])},${H-e}L${l(P[4],P[3],k)}`}
    if(ch==='N')d=`M${e},${H-e}V${e}L${f(R-e)},${H-e}V${e}`;
    return d?`<path transform="translate(${f(x)},0)" d="${d}"/>`:''}).join('')+'</g>'}
function lit(t,sw,{ink,ember,mono,isw,noInline}){
  if(noInline)return t.strokes(ink)+t.dots(ink);
  if(mono){const m=id('m');return `<mask id="${m}" maskUnits="userSpaceOnUse" x="0" y="0" width="${f(t.w)}" height="${t.H}"><rect width="${f(t.w)}" height="${t.H}" fill="#fff"/>${inlineOf(t,sw,isw,'#000')}</mask><g mask="url(#${m})">${t.strokes(ink)}${t.dots(ink)}</g>`}
  return t.strokes(ink)+inlineOf(t,sw,isw,ember)+t.dots(ember)}
// D1 — Lantern, one line
function D1({ink,ember,mono,small}){
  const sw=28,t=text('KITH.TOWN',{H:100,sw,gap:10,widths:{K:52,T:58,H:54,O:72,W:122,N:58},kern:{KI:-2,'H.':-1,'.T':-1,TO:-7,OW:-5},dotR:14});
  return {w:t.w,h:100,svg:lit(t,sw,{ink,ember,mono,isw:small?7.5:5.5})};
}
// D2 — Lantern, stacked
function D2({ink,ember,mono,small}){
  const sw=28,o={H:100,sw,gap:10},lead=small?10:12;
  const b=text('TOWN',{...o,widths:{T:52,O:62,W:100,N:50},kern:{TO:-7,OW:-5}});
  const a=fit(m=>text('KITH',{...o,gap:15,widths:{K:52*m,T:58*m,H:54*m},kern:{KI:-2}}),b.w);
  const op={ink,ember,mono,isw:5.5,noInline:small};
  return {w:b.w,h:200+lead,svg:lit(a,sw,op)+T(0,100+lead,lit(b,sw,op))};
}
// ---------- round 8 ----------
function markSmall(){const r=x=>x*Math.PI/180;const head=(a,c)=>`<circle cx="${f(32+23*Math.cos(r(a)))}" cy="${f(32+23*Math.sin(r(a)))}" r="6.2" fill="${c}"/>`;
  return {players:c=>[-30,30,90,150,210].map(a=>head(a,c)).join(''),gm:c=>`<circle cx="32" cy="32" r="9" fill="none" stroke="${c}" stroke-width="6"/>`+head(-90,c)}}
// logo placed so its visual box (size s) has its left edge at x, centre at cy
function logoAt(x,cy,s,small){const mp=small?markSmall():markParts(),ext=small?58.4:58,k=s/ext,ox=x-(32-ext/2)*k,oy=cy-32*k;
  return {players:c=>TS(ox,oy,k,mp.players(c)),gm:c=>TS(ox,oy,k,mp.gm(c))}}
const NW=H=>({K:H*.52,T:H*.6,H:H*.58,O:H*.76,W:H*.95,N:H*.6});
// KITH [logo] TOWN, logo size = m * cap height, dy shifts its centre (0 = mid cap)
function nameLogo(small,m,dy=0){const H=small?54:70,sw=small?12.5:15,o={H,sw,gap:small?9:12,widths:NW(H),kern:{TO:-5,OW:-3}};
  const a=text('KITH',o),b=text('TOWN',o),s=H*m,sm=small||s<40,wv=s*(sm?52.2/58.4:51.3/58),g=small?7:14,gr=small?4:6,lx=a.w+g,bx=lx+wv+gr;
  const lg=logoAt(lx-(s-wv)/2,H/2+dy*H,s,sm);
  return {w:bx+b.w,H,lift:Math.max(0,s/2-H/2-dy*H),drop:Math.max(0,s/2-H/2+dy*H),
    ink:c=>a.strokes(c)+T(bx,0,b.strokes(c))+lg.players(c),gm:c=>lg.gm(c)}}
// A1 — City Limit, no second line
function A1a({ink,ember,mono,small}){
  const t=nameText(small),pad=small?24:44,W=t.w+2*pad,PH=small?100:154,ty=(PH-t.H)/2;
  let cut=T(pad,ty,t.strokes('#000')+(mono?t.dots('#000'):'')),paint=mono?'':T(pad,ty,t.dots(ember)),po='';
  if(!small)cut+=border(rr(9,9,W-18,PH-18,3));
  return {w:W,h:PH,svg:plate({W,PH,shape:rr(0,0,W,PH,small?7:8),cut,paint,ink})+po}}
function A1b({ink,ember,mono,small}){
  const t=nameText(small),pad=small?24:40,W=t.w+2*pad,PH=small?100:150,ty=(PH-t.H)/2;
  let cut=T(pad,ty,t.strokes('#000')+(mono?t.dots('#000'):'')),paint=mono?'':T(pad,ty,t.dots(ember));
  if(!small)cut+=border(rr(10,10,W-20,PH-20,12))+border(rr(17,17,W-34,PH-34,6));
  return {w:W,h:PH,svg:plate({W,PH,shape:rr(0,0,W,PH,small?14:22),cut,paint,ink})}}
function A1c({ink,ember,mono,small}){
  const e=mono?ink:ember,t=nameText(small),pad=small?27:44,W=t.w+2*pad,PH=small?100:154,ty=(PH-t.H)/2,sw=small?7:6;
  let s=`<rect x="${sw/2}" y="${sw/2}" width="${f(W-sw)}" height="${f(PH-sw)}" rx="${small?14:10}" fill="none" stroke="${ink}" stroke-width="${sw}"/>`+T(pad,ty,t.strokes(ink)+t.dots(e));
  return {w:W,h:PH,svg:s}}
// A2 — Enamel, the logo is the dot
// line: no plate. The sign's border, screws, letters and table are drawn in ink on the ground they sit
// on, so the plate takes the colour of whatever is behind it (Jrvs 12:05Z Dec 16: the header's colour).
const lineOf=(cut,ink)=>cut.replace(/#000/g,ink);
function enamel(m,dy){return function({ink,ember,mono,small,line}){
  const t=nameLogo(small,m,dy),pad=small?26:74,W=t.w+2*pad,PH=small?100:Math.max(150,t.H+2*Math.max(t.lift,t.drop)+80),ty=(PH-t.H)/2,r=small?13:22;
  let cut=T(pad,ty,t.ink('#000')+(mono?t.gm('#000'):'')),paint=mono?'':T(pad,ty,t.gm(ember));
  if(!small)cut+=border(scoop(W,PH,r,9))+[36,W-36].map(x=>`<circle cx="${f(x)}" cy="${f(PH/2)}" r="6" fill="#000"/>`).join('');
  else if(line)cut+=`<path d="${scoop(W,PH,r,3)}" fill="none" stroke="#000" stroke-width="5"/>`;
  if(line)return {w:W,h:PH,svg:lineOf(cut,ink)+paint};
  return {w:W,h:PH,svg:plate({W,PH,shape:scoop(W,PH,r),cut,paint,ink})}}}
const A2a=enamel(1,0),A2b=enamel(1.3,0),A2c=enamel(.62,.19);
// A3 — Highway, stacked, no ledger
function stack(){const H=84,sw=18,o={H,sw,gap:13,dotR:sw*.6};
  const l2=text('TOWN',{...o,widths:{T:H*.6,O:H*.76,W:H*.95,N:H*.6},kern:{TO:-5,OW:-3}});
  const l1=fit(m=>text('KITH.',{...o,widths:{K:H*.52*m,T:H*.6*m,H:H*.58*m},kern:{'H.':-2}}),l2.w);return {l1,l2,H}}
function A3a({ink,ember,mono,small,raised},post=false){
  if(small)return A3({ink,ember,mono,small,raised});
  const e=mono?ink:ember,fill=raised&&!mono?raised:'none',{l1,l2,H}=stack(),pad=44,W=l2.w+2*pad,y2=pad+H+20,PH=y2+H+pad;
  let s=`<rect x="3" y="3" width="${f(W-6)}" height="${f(PH-6)}" rx="20" fill="${fill}" stroke="${ink}" stroke-width="6"/>`+T(pad,pad,l1.strokes(ink)+l1.dots(e))+T(pad,y2,l2.strokes(ink));
  if(post)s+=`<rect x="${f(W/2-8)}" y="${PH}" width="16" height="52" fill="${ink}"/>`;
  return {w:W,h:post?PH+52:PH,svg:s}}
function A3b({ink,ember,mono,small}){
  if(small)return A1a({ink,ember,mono,small});
  const {l1,l2,H}=stack(),pad=44,W=l2.w+2*pad,y2=pad+H+20,PH=y2+H+pad;
  const cut=T(pad,pad,l1.strokes('#000')+(mono?l1.dots('#000'):''))+T(pad,y2,l2.strokes('#000'))+border(rr(10,10,W-20,PH-20,12)),paint=mono?'':T(pad,pad,l1.dots(ember));
  return {w:W,h:PH,svg:plate({W,PH,shape:rr(0,0,W,PH,20),cut,paint,ink})}}
const A3c=o=>A3a(o,false);



// ---------- final brand sources (placeholder colours, flattened later) ----------
// The stacked sign (Jrvs 12:02Z Dec 16): the table on the left, KITH. stacked over TOWN beside it.
// In the signs the table is one colour, punched through like the letters (Jrvs 12:02Z), for legibility.
function SQ({ink,ember,mono,line}){
  const {l1,l2,H}=stack(),lead=20,sh=2*H+lead,pad=56,ls=sh,lw=ls*51.3/58,gap=44;
  const W=pad+lw+gap+l2.w+pad,PH=sh+2*pad,r=22,tx=pad+lw+gap;
  const lg=logoAt(pad-(ls-lw)/2,PH/2,ls,false);
  let cut=lg.players('#000')+lg.gm('#000')+T(tx,pad,l1.strokes('#000')+(mono?l1.dots('#000'):''))+T(tx,pad+H+lead,l2.strokes('#000'))+border(scoop(W,PH,r,9));
  let paint=mono?'':T(tx,pad,l1.dots(ember));
  if(line)return {w:W,h:PH,svg:lineOf(cut,ink)+paint};
  return {w:W,h:PH,svg:plate({W,PH,shape:scoop(W,PH,r),cut,paint,ink})}}
const INK='#0a0b0c',EMB='#0e0f10',out=path.join(__dirname,'.build','src');fs.mkdirSync(out,{recursive:true});
const w=(n,d)=>fs.writeFileSync(path.join(out,n+'.svg'),`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${f(d.w)} ${f(d.h)}">${d.svg}</svg>`);
const mp=markParts(),ms=markSmall();
w('mark',{w:64,h:64,svg:mp.players(INK)+mp.gm(EMB)});
w('mark-small',{w:64,h:64,svg:ms.players(INK)+ms.gm(EMB)});
w('wordmark',A2b({ink:INK,mono:true}));w('wordmark-mono',A2b({ink:INK,mono:true}));
w('wordmark-small',A2b({ink:INK,mono:true,small:true}));w('wordmark-small-mono',A2b({ink:INK,mono:true,small:true}));
w('stacked',SQ({ink:INK,ember:EMB}));w('stacked-mono',SQ({ink:INK,mono:true}));
w('wordmark-line',A2b({ink:INK,mono:true,line:true}));w('wordmark-line-mono',A2b({ink:INK,mono:true,line:true}));
w('wordmark-small-line',A2b({ink:INK,mono:true,small:true,line:true}));w('wordmark-small-line-mono',A2b({ink:INK,mono:true,small:true,line:true}));
w('stacked-line',SQ({ink:INK,ember:EMB,line:true}));w('stacked-line-mono',SQ({ink:INK,mono:true,line:true}));
// The app icon (Jrvs 12:04Z Dec 16): the sign's frame, line style, round the table. The frame alone
// (icon-frame) is the shared piece game sites put their own mark inside.
function iconFrame(){const W=64,r=9;return `<path d="${scoop(W,W,r,4)}" fill="none" stroke="#000" stroke-width="2.4"/>`+[9.6,W-9.6].map(x=>`<circle cx="${f(x)}" cy="32" r="1.7" fill="#000"/>`).join('')}
const ik=.6,io=32-32*ik;
w('icon',{w:64,h:64,svg:lineOf(iconFrame(),INK)+TS(io,io,ik,mp.players(INK)+mp.gm(EMB))});
w('icon-mono',{w:64,h:64,svg:lineOf(iconFrame(),INK)+TS(io,io,ik,mp.players(INK)+mp.gm(INK))});
w('icon-frame',{w:64,h:64,svg:lineOf(iconFrame(),INK)});w('icon-frame-mono',{w:64,h:64,svg:lineOf(iconFrame(),INK)});
console.log('ok')
