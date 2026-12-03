const W=300,H=527,cx=150,cy=263.5;
let seed=11;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647;
const f=n=>(+n).toFixed(1);
const pt=(r,a)=>[cx+r*Math.cos(a),cy+r*Math.sin(a)];
function common(id,stops){ // stops: 5 colors light->dark
 return `<defs>
 <linearGradient id="foil${id}" x1="0" y1="0" x2="1" y2="1">
  <stop offset="0" stop-color="#8a6024"/><stop offset=".18" stop-color="#f6dc9a"/><stop offset=".34" stop-color="#c8963f"/>
  <stop offset=".5" stop-color="#fff3cf"/><stop offset=".68" stop-color="#b8862f"/><stop offset=".86" stop-color="#f1d384"/><stop offset="1" stop-color="#7a531c"/></linearGradient>
 <linearGradient id="foilL${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff4d2"/><stop offset="1" stop-color="#e2b866"/></linearGradient>
 <linearGradient id="foilD${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#c08a36"/><stop offset="1" stop-color="#6e4a17"/></linearGradient>
 <radialGradient id="gr${id}" cx=".5" cy=".42" r=".78">${stops.map((c,i)=>`<stop offset="${[0,.22,.45,.72,1][i]}" stop-color="${c}"/>`).join('')}</radialGradient>
 <radialGradient id="vig${id}" cx=".5" cy=".5" r=".72"><stop offset=".55" stop-color="#000" stop-opacity="0"/><stop offset=".8" stop-color="#000" stop-opacity=".18"/><stop offset="1" stop-color="#000" stop-opacity=".55"/></radialGradient>
 <radialGradient id="lit${id}" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#ffe9b0" stop-opacity=".22"/><stop offset=".4" stop-color="#ffe9b0" stop-opacity=".08"/><stop offset="1" stop-color="#ffe9b0" stop-opacity="0"/></radialGradient>
 <filter id="emb${id}" x="-10%" y="-10%" width="120%" height="120%">
  <feGaussianBlur in="SourceAlpha" stdDeviation="1.1" result="b"/>
  <feSpecularLighting in="b" surfaceScale="2.6" specularConstant=".85" specularExponent="22" lighting-color="#fff6da" result="s"><feDistantLight azimuth="235" elevation="48"/></feSpecularLighting>
  <feComposite in="s" in2="SourceAlpha" operator="in" result="s2"/>
  <feComposite in="SourceGraphic" in2="s2" operator="arithmetic" k1="0" k2="1" k3=".75" k4="0" result="lit"/>
  <feDropShadow in="lit" dx="0" dy="1.1" stdDeviation=".9" flood-color="#000" flood-opacity=".6"/>
 </filter>
 <filter id="grain${id}" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="2" seed="${id*7}" stitchTiles="stitch"/><feColorMatrix type="saturate" values="0"/><feComponentTransfer><feFuncA type="table" tableValues="0 .9"/></feComponentTransfer></filter>
 <filter id="glow${id}" x="-200%" y="-200%" width="500%" height="500%"><feGaussianBlur stdDeviation="2.2"/></filter>
 <filter id="soft${id}" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="18"/></filter>
 <clipPath id="clip${id}"><rect width="${W}" height="${H}" rx="14"/></clipPath>
 </defs>`;}
// bevelled star: light/dark facets
function bstar(id,x,y,R,n,inner,rot=0){let s='';for(let i=0;i<n;i++){const a=rot+i*2*Math.PI/n-Math.PI/2,a1=a-Math.PI/n,a2=a+Math.PI/n;
 const T=[x+R*Math.cos(a),y+R*Math.sin(a)],L=[x+R*inner*Math.cos(a1),y+R*inner*Math.sin(a1)],Rr=[x+R*inner*Math.cos(a2),y+R*inner*Math.sin(a2)];
 s+=`<polygon points="${x},${y} ${f(T[0])},${f(T[1])} ${f(L[0])},${f(L[1])}" fill="url(#foilL${id})"/><polygon points="${x},${y} ${f(T[0])},${f(T[1])} ${f(Rr[0])},${f(Rr[1])}" fill="url(#foilD${id})"/>`;}return s;}
function ticks(id,r1,r2,n,every=0,r3=0,op=.7){let s='';for(let i=0;i<n;i++){const a=i*2*Math.PI/n;const long=every&&i%every==0;const [x1,y1]=pt(r1,a),[x2,y2]=pt(long?r3:r2,a);s+=`<line x1="${f(x1)}" y1="${f(y1)}" x2="${f(x2)}" y2="${f(y2)}" stroke="url(#foil${id})" stroke-width="${long?1.1:.6}" opacity="${op}"/>`}return s;}
// ornate frame with corner flourishes
function frame(id){let s=`<rect x="8" y="8" width="284" height="511" rx="11" fill="none" stroke="url(#foil${id})" stroke-width="2.6"/>
 <rect x="15" y="15" width="270" height="497" rx="7" fill="none" stroke="url(#foil${id})" stroke-width=".8" opacity=".8"/>
 <rect x="20" y="20" width="260" height="487" rx="5" fill="none" stroke="url(#foil${id})" stroke-width="1.4" stroke-dasharray="0 6" stroke-linecap="round" opacity=".75"/>`;
 const corner=`<path d="M0 34 Q0 0 34 0" fill="none" stroke="url(#foil${id})" stroke-width="1.4"/><path d="M8 40 Q8 8 40 8" fill="none" stroke="url(#foil${id})" stroke-width=".7" opacity=".8"/>
 <path d="M14 14 l6 -6 l6 6 l-6 6z" fill="url(#foil${id})"/><path d="M30 6 q8 -6 14 2 q-6 -2 -9 3" fill="none" stroke="url(#foil${id})" stroke-width="1"/><path d="M6 30 q-6 8 2 14 q-2 -6 3 -9" fill="none" stroke="url(#foil${id})" stroke-width="1"/>
 <circle cx="48" cy="6" r="1.6" fill="url(#foil${id})"/><circle cx="6" cy="48" r="1.6" fill="url(#foil${id})"/>`;
 [[24,24,1,1],[276,24,-1,1],[24,503,1,-1],[276,503,-1,-1]].forEach(([x,y,sx,sy])=>s+=`<g transform="translate(${x} ${y}) scale(${sx} ${sy})">${corner}</g>`);
 // mid-edge jewels
 [[cx,15],[cx,512]].forEach(([x,y])=>s+=`<path d="M${x-9} ${y} L${x} ${y-5} L${x+9} ${y} L${x} ${y+5}Z" fill="url(#foil${id})"/>`);
 [[15,cy],[285,cy]].forEach(([x,y])=>s+=`<path d="M${x} ${y-9} L${x+4} ${y} L${x} ${y+9} L${x-4} ${y}Z" fill="url(#foil${id})"/>`);
 return `<g filter="url(#emb${id})">${s}</g>`;}
function wrap(id,stops,ground,art){return `<svg viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg">${common(id,stops)}<g clip-path="url(#clip${id})">
 <rect width="${W}" height="${H}" fill="url(#gr${id})"/>${ground}
 <rect width="${W}" height="${H}" filter="url(#grain${id})" opacity=".09" style="mix-blend-mode:overlay"/>
 <ellipse cx="${cx}" cy="${cy}" rx="150" ry="170" fill="url(#lit${id})"/>
 ${art}<rect width="${W}" height="${H}" fill="url(#vig${id})"/>${frame(id)}</g></svg>`;}
const sym=(pts)=>[...pts,...pts.map(([x,y,...r])=>[W-x,H-y,...r])];

// 1 星图
function starmap(){const id=1;let g='';
 g+=`<g filter="url(#soft1)" opacity=".55"><ellipse cx="90" cy="150" rx="40" ry="130" fill="#5b7fd6" transform="rotate(-28 90 150)" opacity=".5"/><ellipse cx="210" cy="377" rx="40" ry="130" fill="#5b7fd6" transform="rotate(-28 210 377)" opacity=".5"/><ellipse cx="${cx}" cy="${cy}" rx="30" ry="120" fill="#c9a6ff" transform="rotate(-28 ${cx} ${cy})" opacity=".25"/></g>`;
 let st=[];for(let i=0;i<70;i++)st.push([24+rnd()*252,24+rnd()*(H/2-24),rnd()]);
 sym(st).forEach(([x,y,r])=>{if(Math.hypot(x-cx,y-cy)<92)return;const R=r*r*1.7+.35;g+=`<circle cx="${f(x)}" cy="${f(y)}" r="${R.toFixed(2)}" fill="${r>.85?'#fff3cf':'#e8ecff'}" opacity="${(.45+r*.5).toFixed(2)}"/>`;if(r>.9)g+=`<circle cx="${f(x)}" cy="${f(y)}" r="3" fill="#fff3cf" filter="url(#glow1)" opacity=".8"/>`;});
 let a='';const con=[[52,92],[84,120],[112,104],[136,138],[164,112],[196,130],[214,96],[246,84]];
 [con,con.map(([x,y])=>[W-x,H-y])].forEach(c=>{a+=`<polyline points="${c.map(p=>p.join(',')).join(' ')}" fill="none" stroke="url(#foil1)" stroke-width=".8" opacity=".75"/>`;c.forEach(([x,y],i)=>{a+=`<circle cx="${x}" cy="${y}" r="5" fill="#fff3cf" filter="url(#glow1)" opacity=".55"/><g filter="url(#emb1)">${bstar(1,x,y,i%3?3.6:5.2,4,.3)}</g>`})});
 a+=`<g filter="url(#emb1)"><circle cx="${cx}" cy="${cy}" r="78" fill="none" stroke="url(#foil1)" stroke-width="1"/>${ticks(1,72,76,72,6,68,.8)}<circle cx="${cx}" cy="${cy}" r="62" fill="#0b1236" fill-opacity=".55" stroke="url(#foil1)" stroke-width="2"/><circle cx="${cx}" cy="${cy}" r="56" fill="none" stroke="url(#foil1)" stroke-width=".6" stroke-dasharray="1 3"/>
 ${bstar(1,cx,cy,50,8,.22,Math.PI/8)}${bstar(1,cx,cy,40,4,.2)}<circle cx="${cx}" cy="${cy}" r="7" fill="#0b1236" stroke="url(#foil1)" stroke-width="1.5"/><circle cx="${cx}" cy="${cy}" r="2.4" fill="url(#foilL1)"/></g>`;
 return wrap(id,['#33479b','#223275','#16205a','#0c1238','#060820'],g,a);}

// 2 金色几何
function geo(){const id=2;let g='';
 for(let y=10;y<H;y+=18)for(let x=(y/18%2)*9;x<W;x+=18){g+=`<path d="M${x} ${y-5}L${x+5} ${y}L${x} ${y+5}L${x-5} ${y}Z" fill="none" stroke="#e8c37a" stroke-width=".5" opacity=".14"/>`;}
 let a='';const r=30;const C=[[0,0]];for(let i=0;i<6;i++)C.push([r*Math.cos(i*Math.PI/3-Math.PI/2),r*Math.sin(i*Math.PI/3-Math.PI/2)]);for(let i=0;i<6;i++)C.push([2*r*Math.cos(i*Math.PI/3-Math.PI/2),2*r*Math.sin(i*Math.PI/3-Math.PI/2)]);
 a+=`<circle cx="${cx}" cy="${cy}" r="108" fill="#1a0d2e" fill-opacity=".6"/>`;
 let m='';C.forEach(([x,y],i)=>{if(i<7)m+=`<circle cx="${f(cx+x)}" cy="${f(cy+y)}" r="${r}" fill="none" stroke="url(#foil2)" stroke-width="1"/>`;});
 // metatron lines among 13 points
 const P=C.map(([x,y])=>[cx+x,cy+y]);for(let i=0;i<P.length;i++)for(let j=i+1;j<P.length;j++)m+=`<line x1="${f(P[i][0])}" y1="${f(P[i][1])}" x2="${f(P[j][0])}" y2="${f(P[j][1])}" stroke="url(#foil2)" stroke-width=".4" opacity=".55"/>`;
 P.forEach(([x,y],i)=>m+=`<circle cx="${f(x)}" cy="${f(y)}" r="${i?3:4}" fill="url(#foil2)"/>`);
 a+=`<g filter="url(#emb2)">${m}<circle cx="${cx}" cy="${cy}" r="${2*r+r}" fill="none" stroke="url(#foil2)" stroke-width="2.2"/><circle cx="${cx}" cy="${cy}" r="${3*r+7}" fill="none" stroke="url(#foil2)" stroke-width=".8"/>${ticks(2,3*r+9,3*r+13,96,8,3*r+17,.85)}<circle cx="${cx}" cy="${cy}" r="${3*r+20}" fill="none" stroke="url(#foil2)" stroke-width="1.2"/>`;
 // pillars + alchemical triangles
 [[1,60],[-1,H-60]].forEach(([d,y])=>{a+=`<polygon points="${cx},${y-d*20} ${cx-18},${y+d*12} ${cx+18},${y+d*12}" fill="none" stroke="url(#foil2)" stroke-width="1.6"/><polygon points="${cx},${y+d*20} ${cx-18},${y-d*12} ${cx+18},${y-d*12}" fill="none" stroke="url(#foil2)" stroke-width=".8" opacity=".8"/><circle cx="${cx}" cy="${y}" r="4" fill="url(#foil2)"/>`;
  a+=`<line x1="${cx}" y1="${y+d*24}" x2="${cx}" y2="${cy-d*118}" stroke="url(#foil2)" stroke-width="1"/>`;
  [40,60,80].forEach((k,i)=>a+=`<circle cx="${cx}" cy="${y+d*(k+8)}" r="${2.4-i*.5}" fill="url(#foil2)"/>`);});
 a+=`</g>`;
 return wrap(id,['#4a2a6e','#38205a','#271544','#170b2c','#0b0517'],g,a);}

// 3 月相
function moon(){const id=3;let g='';
 for(let i=0;i<90;i++){const x=24+rnd()*252,y=24+rnd()*479;if(Math.abs(x-cx)<30)continue;const r=rnd();g+=`<circle cx="${f(x)}" cy="${f(y)}" r="${(r*r*1.3+.3).toFixed(2)}" fill="#f4ecff" opacity="${(.35+r*.5).toFixed(2)}"/>`;}
 let a='';
 a+=`<path d="M${cx} 40 C ${cx+60} 140, ${cx+60} 387, ${cx} 487" fill="none" stroke="url(#foil3)" stroke-width=".7" opacity=".5"/><path d="M${cx} 40 C ${cx-60} 140, ${cx-60} 387, ${cx} 487" fill="none" stroke="url(#foil3)" stroke-width=".7" opacity=".5"/>`;
 const cres=(x,y,R,off,dir,k)=>{const mid='mk'+k;return `<mask id="${mid}"><circle cx="${x}" cy="${y}" r="${R}" fill="#fff"/><circle cx="${f(x+dir*off*R)}" cy="${y}" r="${R*1.02}" fill="#000"/></mask><circle cx="${x}" cy="${y}" r="${R}" fill="#120c30" stroke="url(#foil3)" stroke-width=".5" opacity=".9"/><circle cx="${x}" cy="${y}" r="${R}" fill="url(#foil3)" mask="url(#${mid})"/>`};
 const ph=[[52,8,1.6],[86,11,1.25],[128,14,.8]];let m='';
 ph.forEach(([y,R,o],k)=>{m+=cres(cx,y,R,o,1,'t'+k)+cres(cx,H-y,R,o,-1,'b'+k);});
 // side half moons
 [[70,cy,-1],[230,cy,1]].forEach(([x,y,d],k)=>m+=cres(x,y,11,1,d,'s'+k));
 a+=`<circle cx="${cx}" cy="${cy}" r="58" fill="#fff0c4" filter="url(#soft3)" opacity=".35"/>`;
 m+=`<circle cx="${cx}" cy="${cy}" r="96" fill="none" stroke="url(#foil3)" stroke-width="1"/><circle cx="${cx}" cy="${cy}" r="90" fill="none" stroke="url(#foil3)" stroke-width=".5" stroke-dasharray="1 3"/>`;
 for(let i=0;i<32;i++){const t=i*Math.PI/16;const long=i%2==0;const [x1,y1]=pt(48,t),[x2,y2]=pt(long?80:64,t),w=long?3:1.8;const [lx,ly]=pt(48,t-w/48),[rx,ry]=pt(48,t+w/48);m+=`<polygon points="${f(lx)},${f(ly)} ${f(x2)},${f(y2)} ${f(rx)},${f(ry)}" fill="url(#${long?'foilL3':'foilD3'})" opacity="${long?1:.8}"/>`;}
 m+=`<circle cx="${cx}" cy="${cy}" r="42" fill="url(#foil3)"/>`;
 a+=`<g filter="url(#emb3)">${m}</g>`;
 a+=`<g opacity=".38"><circle cx="${cx-12}" cy="${cy-10}" r="8" fill="#6e4a17"/><circle cx="${cx+14}" cy="${cy+12}" r="10" fill="#6e4a17"/><circle cx="${cx+9}" cy="${cy-20}" r="4" fill="#6e4a17"/><circle cx="${cx-16}" cy="${cy+18}" r="3.5" fill="#6e4a17"/><circle cx="${cx+24}" cy="${cy-4}" r="3" fill="#6e4a17"/></g>`;
 a+=`<circle cx="${cx}" cy="${cy}" r="42" fill="none" stroke="#fff3cf" stroke-width="1" opacity=".8"/>`;
 return wrap(id,['#3b2d7a','#2a1f63','#1d1548','#110c2e','#08061a'],g,a);}

// 4 极简酒红
function plain(){const id=4;let g='';
 // tone-on-tone damask-ish quatrefoils
 for(let y=0;y<H+30;y+=30)for(let x=((y/30)%2)*15;x<W+15;x+=30){g+=`<g opacity=".09" fill="none" stroke="#ffcfa8" stroke-width=".7"><circle cx="${x-4}" cy="${y}" r="4"/><circle cx="${x+4}" cy="${y}" r="4"/><circle cx="${x}" cy="${y-4}" r="4"/><circle cx="${x}" cy="${y+4}" r="4"/></g>`;}
 let a=`<rect x="44" y="64" width="212" height="399" rx="106" fill="#2a0a18" fill-opacity=".55"/>`;
 let m=`<rect x="44" y="64" width="212" height="399" rx="106" fill="none" stroke="url(#foil4)" stroke-width="1.6"/><rect x="51" y="71" width="198" height="385" rx="99" fill="none" stroke="url(#foil4)" stroke-width=".6"/>`;
 m+=`<circle cx="${cx}" cy="${cy}" r="30" fill="none" stroke="url(#foil4)" stroke-width="1.2"/>${bstar(4,cx,cy,26,8,.38,Math.PI/8)}<circle cx="${cx}" cy="${cy}" r="5" fill="#2a0a18" stroke="url(#foil4)"/>`;
 [[-1],[1]].forEach(([d])=>{m+=`<line x1="${cx}" y1="${cy+d*38}" x2="${cx}" y2="${cy+d*150}" stroke="url(#foil4)" stroke-width="1"/>`;[60,95,130].forEach((k,i)=>m+=`<path d="M${cx-4+i} ${cy+d*k}L${cx} ${cy+d*k-5+i}L${cx+4-i} ${cy+d*k}L${cx} ${cy+d*k+5-i}Z" fill="url(#foil4)"/>`);
  m+=`<path d="M${cx-20} ${cy+d*160} Q${cx} ${cy+d*146} ${cx+20} ${cy+d*160}" fill="none" stroke="url(#foil4)" stroke-width="1.2"/><circle cx="${cx}" cy="${cy+d*166}" r="3" fill="url(#foil4)"/>`;});
 a+=`<g filter="url(#emb4)">${m}</g>`;
 return wrap(id,['#7a2a48','#5e1d38','#46132a','#2e0b1c','#17040d'],g,a);}

// 5 太阳罗盘
function compass(){const id=5;let g='';
 for(let i=0;i<5;i++){g+=`<circle cx="${cx}" cy="${cy}" r="${140+i*36}" fill="none" stroke="#9fe0d6" stroke-width=".5" opacity="${.12-i*.015}"/>`;}
 let m='';
 for(let i=0;i<64;i++){const t=i*Math.PI/32;const [x2,y2]=pt(i%4==0?125:i%2==0?108:96,t);m+=`<line x1="${cx}" y1="${cy}" x2="${f(x2)}" y2="${f(y2)}" stroke="url(#foil5)" stroke-width="${i%4==0?.9:.4}" opacity="${i%4==0?.7:.35}"/>`;}
 m+=`<circle cx="${cx}" cy="${cy}" r="118" fill="none" stroke="url(#foil5)" stroke-width="1.6"/>${ticks(5,110,114,120,10,104,.85)}<circle cx="${cx}" cy="${cy}" r="100" fill="none" stroke="url(#foil5)" stroke-width=".6"/>`;
 m+=bstar(5,cx,cy,72,8,.2,Math.PI/8)+bstar(5,cx,cy,112,4,.13);
 m+=`<circle cx="${cx}" cy="${cy}" r="20" fill="#0a2a30" stroke="url(#foil5)" stroke-width="2"/><circle cx="${cx}" cy="${cy}" r="13" fill="none" stroke="url(#foil5)" stroke-width=".6"/>${bstar(5,cx,cy,11,8,.45)}`;
 [[cx,52],[cx,H-52]].forEach(([x,y])=>m+=bstar(5,x,y,14,4,.28)+`<circle cx="${x}" cy="${y}" r="20" fill="none" stroke="url(#foil5)" stroke-width=".7"/>`);
 let a=`<circle cx="${cx}" cy="${cy}" r="120" fill="#04161a" fill-opacity=".35"/><g filter="url(#emb5)">${m}</g>`;
 return wrap(id,['#1f6a72','#16525a','#0f3c44','#08262c','#041417'],g,a);}

// Original card-back designs, drawn in code (no third-party artwork).
// Every design is symmetric under a 180° turn, so a reversed card can't be told apart from the back.
module.exports={
 stars:starmap(),
 geometry:geo(),
 moon:moon(),
 velvet:plain(),
 compass:compass(),
};
