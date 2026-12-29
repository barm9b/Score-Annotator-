/* Measure finder. Finds the lines of music and the barlines on one page of a score.
   Input: grey pixels of the page drawn 1500 pixels wide. Works in a page, a worker or Node. */
(function(root){
'use strict';
const BT=.8,WOB=.55,NS=24;
const rint=v=>{const f=Math.floor(v),d=v-f;return d<.5?f:d>.5?f+1:(f%2?f+1:f)};
const T=Math.trunc,clip=(v,a,b)=>v<a?a:v>b?b:v;
const median=q=>{if(!q.length)return NaN;const s=Array.from(q).sort((a,b)=>a-b),h=s.length>>1;return s.length%2?s[h]:(s[h-1]+s[h])/2};
const sum=q=>{let t=0;for(const v of q)t+=v;return t};
const diff=q=>q.slice(1).map((v,i)=>v-q[i]);

/* ---------- picture helpers ---------- */
const FILTERS={
  box:[.5,x=>x>-.5&&x<=.5?1:0],
  bilinear:[1,x=>{x=Math.abs(x);return x<1?1-x:0}],
  bicubic:[2,x=>{x=Math.abs(x);return x<1?(1.5*x-2.5)*x*x+1:x<2?(((x-5)*x+8)*x-4)*-.5:0}]
};
function weights(n,m,kind){
  const [sup0,fn]=FILTERS[kind],sc=n/m,fs=Math.max(sc,1),sup=sup0*fs,out=[];
  for(let i=0;i<m;i++){
    const c=(i+.5)*sc,lo=Math.max(0,T(c-sup+.5)),hi=Math.min(n,T(c+sup+.5)),w=[];let t=0;
    for(let x=lo;x<hi;x++){const v=fn((x-c+.5)/fs);w.push(v);t+=v}
    out.push([lo,Float64Array.from(w,v=>v/t)]);
  }
  return out;
}
function resize(src,W,H,w,h,kind){
  const wx=weights(W,w,kind),wy=weights(H,h,kind),mid=new Uint8ClampedArray(w*H),out=new Uint8ClampedArray(w*h),acc=new Float64Array(w);
  for(let y=0;y<H;y++){const o=y*W;for(let x=0;x<w;x++){const [lo,k]=wx[x];let t=0;for(let j=0;j<k.length;j++)t+=src[o+lo+j]*k[j];mid[y*w+x]=Math.floor(t+.5)}}
  for(let y=0;y<h;y++){const [lo,k]=wy[y];acc.fill(0);for(let j=0;j<k.length;j++){const o=(lo+j)*w,kj=k[j];for(let x=0;x<w;x++)acc[x]+=mid[o+x]*kj}
    for(let x=0;x<w;x++)out[y*w+x]=Math.floor(acc[x]+.5)}
  return out;
}
function rotMatrix(ang,W,H){
  const a=-ang*Math.PI/180,c=Math.cos(a),s=Math.sin(a),cx=W/2,cy=H/2;
  return [c,s,-c*cx-s*cy+cx,-s,c,s*cx-c*cy+cy];
}
function rotate(src,W,H,ang){
  const m=rotMatrix(ang,W,H),out=new Uint8ClampedArray(W*H);
  const cub=(a,b,c,d,t)=>b+t*((c-a)+t*((2*(a-b)+c-d)+t*(-a+b-c+d)));
  for(let y=0;y<H;y++)for(let x=0;x<W;x++){
    const xi=m[0]*(x+.5)+m[1]*(y+.5)+m[2],yi=m[3]*(x+.5)+m[4]*(y+.5)+m[5];
    if(xi<0||yi<0||xi>=W||yi>=H){out[y*W+x]=255;continue}
    const fx=xi-.5,fy=yi-.5,x0=Math.floor(fx),y0=Math.floor(fy),dx=fx-x0,dy=fy-y0;let v=[0,0,0,0];
    const a=clip(x0-1,0,W-1),b=clip(x0,0,W-1),c=clip(x0+1,0,W-1),d=clip(x0+2,0,W-1);
    for(let j=0;j<4;j++){const o=clip(y0-1+j,0,H-1)*W;v[j]=cub(src[o+a],src[o+b],src[o+c],src[o+d],dx)}
    out[y*W+x]=T(clip(cub(v[0],v[1],v[2],v[3],dy),0,255));
  }
  return out;
}
/* straighten a page that was scanned at a slight angle */
function deskew(g,W,H){
  const w=W>>1,h=H>>1,sm=resize(g,W,H,w,h,'bicubic'),dk=new Uint8Array(w*h);for(let i=0;i<dk.length;i++)dk[i]=sm[i]<170?1:0;
  let best=-1,ba=0;const v=new Float64Array(h);
  for(let k=0;k<31;k++){
    const ang=-1.5+k*.1,m=rotMatrix(ang,w,h);
    for(let y=0;y<h;y++){let n=0,xi=m[0]*.5+m[1]*(y+.5)+m[2],yi=m[3]*.5+m[4]*(y+.5)+m[5];
      for(let x=0;x<w;x++){if(xi>=0&&yi>=0&&xi<w&&yi<h)n+=dk[(yi|0)*w+(xi|0)];xi+=m[0];yi+=m[3]}
      v[y]=n}
    let q=0;for(let y=1;y<h;y++){const d=v[y]-v[y-1];q+=d*d}
    if(q>best*1.0001){best=q;ba=ang}
  }
  return Math.abs(ba)>.05?{img:rotate(g,W,H,ba),ang:ba}:{img:g,ang:0};
}
function blur(src,w,h){
  const r=2+5*(6-9)/(6*(3-9)),l=2,ww=1/(2*r+1),fw=(1-(2*l+1)*ww)/2;let a=Uint8ClampedArray.from(src);
  const pass=(n,get,set)=>{for(let i=0;i<n;i++){let t=0;for(let j=-l;j<=l;j++)t+=get(clip(i+j,0,n-1));set(i,Math.floor(t*ww+(get(clip(i-l-1,0,n-1))+get(clip(i+l+1,0,n-1)))*fw+.5))}};
  for(const dir of[0,1])for(let k=0;k<3;k++){const b=new Uint8ClampedArray(a.length);
    if(!dir)for(let y=0;y<h;y++)pass(w,i=>a[y*w+i],(i,v)=>{b[y*w+i]=v});
    else for(let x=0;x<w;x++)pass(h,i=>a[i*w+x],(i,v)=>{b[i*w+x]=v});
    a=b}
  return a;
}
/* dark compared with the paper just around it, so grey scans and thin lines survive */
function binar(g,W,H){
  const w=W>>3,h=H>>3,s=resize(g,W,H,w,h,'box'),mx=new Uint8ClampedArray(w*h);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){let v=0;for(let j=-2;j<3;j++){const o=clip(y+j,0,h-1)*w;for(let i=-2;i<3;i++){const q=s[o+clip(x+i,0,w-1)];if(q>v)v=q}}mx[y*w+x]=v}
  const b=resize(blur(mx,w,h),w,h,W,H,'bilinear'),a=new Uint8Array(W*H);
  for(let i=0;i<a.length;i++)a[i]=g[i]<b[i]*BT?1:0;
  return a;
}
function dil(b,W,H,n){
  const o=new Uint8Array(W*H);
  for(let y=0;y<H;y++){let last=-1e9;const r=y*W;for(let x=0;x<W;x++){if(b[r+x])last=x;if(x-last<=n)o[r+x]=1}last=1e9;for(let x=W-1;x>=0;x--){if(b[r+x])last=x;if(last-x<=n)o[r+x]=1}}
  return o;
}

/* ---------- staves ---------- */
function spacing(a,W,H){
  const h=new Float64Array(60);
  for(let x=T(W*.1);x<T(W*.95);x+=7){
    let p=-1;const d=[];
    for(let y=0;y<H-1;y++)if(a[(y+1)*W+x]&&!a[y*W+x]){if(p>=0){const q=y-p;if(q>4&&q<40)d.push(q)}p=y}
    if(d.length>2)for(let i=0;i<d.length-1;i++)if(Math.abs(d[i+1]-d[i])<=1)h[d[i]]++;
  }
  const s=Float64Array.from(h);for(let i=1;i<59;i++)s[i]=h[i-1]+h[i]+h[i+1];
  const t=Float64Array.from(s),mx=Math.max(...s),c=[];
  for(let k=0;k<2;k++){
    let i=0;for(let j=1;j<60;j++)if(t[j]>t[i])i=j;
    if(t[i]<mx*.15||t[i]<30)break;
    const lo=Math.max(1,i-1);let u=0,v=0;for(let j=lo;j<i+2&&j<60;j++){u+=j*h[j];v+=h[j]}
    c.push(u/Math.max(1,v));for(let j=Math.max(0,i-3);j<i+4&&j<60;j++)t[j]=0;
  }
  return c;
}
function interp(x,xp,fp){const n=xp.length;if(x<=xp[0])return fp[0];if(x>=xp[n-1])return fp[n-1];let i=1;while(xp[i]<x)i++;return fp[i-1]+(fp[i]-fp[i-1])*(x-xp[i-1])/(xp[i]-xp[i-1])}
function staves(a,W,H){
  const e=[],e0=T(W*.04),e1=T(W*.985);for(let i=0;i<=NS;i++)e.push(T(e0+(e1-e0)*i/NS));
  const M=[],mod=y=>((y%H)+H)%H,all=[];
  for(let i=0;i<NS;i++){const r=new Float64Array(H),m=new Float64Array(H),w=e[i+1]-e[i];
    for(let y=0;y<H;y++){let n=0;for(let x=e[i],o=y*W;x<e[i+1];x++)n+=a[o+x];r[y]=n/w}
    for(let y=0;y<H;y++)m[y]=Math.max(r[y],r[mod(y-1)],r[mod(y+1)]);M.push(m)}
  for(const sp of spacing(a,W,H)){
    const C=[],Z=[],sh=[0,1,2,3,4].map(k=>rint(k*sp)),u=rint(sp),dn=rint(5*sp),n=new Float64Array(H),cov=new Float64Array(H);
    for(let i=0;i<NS;i++){const c=new Float64Array(H),z=new Float64Array(H),m=M[i];
      for(let y=0;y<H;y++){let l1=9,l2=9,t=0;for(let k=0;k<5;k++){const v=m[mod(y+sh[k])];t+=v;if(v<l1){l2=l1;l1=v}else if(v<l2)l2=v}
        c[y]=l2;z[y]=t/5-.5*(m[mod(y-u)]+m[mod(y+dn)])}
      for(let y=0;y<H;y++){let g=0;for(let j=-2;j<3;j++)if(c[mod(y+j)]>.55){g=1;break}cov[y]+=g;n[y]+=g*.3+clip(z[y],0,1)}
      C.push(c);Z.push(z)}
    const used=new Uint8Array(H),ord=[];for(let y=0;y<H;y++)if(cov[y]>=NS*.42)ord.push(y);ord.sort((p,q)=>n[q]-n[p]||p-q);
    for(const y of ord){
      if(used[y]||y+4*sp>=H-2)continue;
      const ix=[],vy=[];
      for(let i=0;i<NS;i++){const lo=Math.max(0,y-3);let b=lo,cm=0;for(let q=lo;q<Math.min(H,y+4);q++){if(Z[i][q]>Z[i][b])b=q;if(C[i][q]>cm)cm=C[i][q]}if(cm>.55){ix.push(i);vy.push(b)}}
      if(!ix.length)continue;
      let Y=[];for(let i=0;i<NS;i++)Y.push(interp(i,ix,vy));
      Y=Y.map((_,i)=>median(Y.slice(Math.max(0,i-1),i+2)));
      for(let q=Math.max(0,T(y-5.2*sp));q<Math.min(H,T(y+5.2*sp)+1);q++)used[q]=1;
      all.push({y:median(vy),sp,Y,n:n[y]});
    }
  }
  all.sort((p,q)=>q.n-p.n);const keep=[];
  for(const s of all)if(keep.every(t=>s.y>t.y+4*t.sp+.5*s.sp||s.y+4*s.sp<t.y-.5*t.sp))keep.push(s);
  keep.sort((p,q)=>p.y-q.y);return{st:keep,e};
}

/* A second look without a black and white cut, so thin, pale or tightly set staff lines count too: each of five evenly spaced lines
   must be darker than the paper right above and below it, along most of the page. Also finds percussion staves with one line. */
function faint(g,W,H,known){
  const e0=T(W*.04),e1=T(W*.985),D=[],B=[];
  for(let i=0;i<NS;i++){const a=T(e0+(e1-e0)*i/NS),b=T(e0+(e1-e0)*(i+1)/NS),p=new Float64Array(H+2);B.push([a,b]);for(let y=0;y<H;y++){let n=0;for(let x=a,o=y*W;x<b;x++)n+=255-g[o+x];p[y]=n/(b-a)}D.push(p)}
  const at=(p,y)=>{if(y<0||y>=H-1)return 0;const f=T(y),t=y-f;return p[f]*(1-t)+p[f+1]*t};
  const resp=(p,y,sp)=>{let l1=1e9,l2=1e9;for(let k=0;k<5;k++){const c=at(p,y+k*sp),u=k?at(p,y+(k-.5)*sp):at(p,y-.5*sp),d=at(p,y+(k+.5)*sp),v=c-(k===0?u:k===4?d:Math.max(u,d));if(v<l1){l2=l1;l1=v}else if(v<l2)l2=v}return l2};
  const NQ=T(NS*.6),row=sp=>{const S=new Float64Array(H),q=new Float64Array(NS);for(let y=2;y<H-4*sp-2;y++){for(let i=0;i<NS;i++)q[i]=resp(D[i],y,sp);q.sort();S[y]=q[NS-1-NQ]}return S};
  const peaks=(S,sp,lo)=>{const o=[],P=[];for(let y=2;y<H-2;y++)if(S[y]>lo&&S[y]>=S[y-1]&&S[y]>S[y+1])o.push(y);o.sort((a,b)=>S[b]-S[a]);for(const y of o)if(P.every(z=>Math.abs(z-y)>5*sp))P.push(y);return P};
  const score=sp=>{const S=row(sp);return sum(peaks(S,sp,8).map(y=>S[y]))};
  // the distance between lines: around what the first look found, or the most common one on the page
  const sp0=median(known.map(s=>s.sp));let sp=sp0,bs=-1;for(let k=-8;k<=8;k++){const v=score(sp0*(1+k*.02));if(v>bs){bs=v;sp=sp0*(1+k*.02)}}
  const S=row(sp),P=peaks(S,sp,8);if(!P.length)return{sp,st:[],one:[]};
  // how unbroken a line is: words and beams are not, staff lines are
  const solid=(i,y,h)=>{const [a,b]=B[i],lim=.4*h;let n=0;for(let x=a;x<b;x++){let v=255;for(let d=-1;d<2;d++){const yy=rint(y)+d;if(yy>=0&&yy<H&&g[yy*W+x]<v)v=g[yy*W+x]}if(255-v>lim)n++}return n/(b-a)};
  const md=median(P.map(y=>S[y]).sort((a,b)=>b-a).slice(0,Math.max(3,P.length>>1))),st=[];
  for(const y of P){
    if(S[y]<Math.max(8,.22*md))continue;
    const ix=[],Y=[];for(let i=0;i<NS;i++){let b=y,bv=-1e9;for(let d=-.35*sp;d<=.35*sp;d+=.5){const v=resp(D[i],y+d,sp);if(v>bv){bv=v;b=y+d}}if(bv>=.5*S[y]){ix.push(i);Y.push(b)}}
    if(ix.length<NS*.42)continue;
    const so=ix.map((i,j)=>{const q=[0,1,2,3,4].map(k=>solid(i,Y[j]+k*sp,S[y])).sort((a,b)=>a-b);return q[1]});if(median(so)<.8)continue;
    let L=[];for(let i=0;i<NS;i++)L.push(interp(i,ix,Y));L=L.map((_,i)=>median(L.slice(Math.max(0,i-1),i+2)));
    st.push({y:median(Y),sp,Y:L,n:S[y],faint:true})}
  // where the five lines really are: every line dark and every gap light, tried a line or two up and down. Beams and ledger lines can look like the next line
  const fit=(Y,sp)=>{let t=0;for(let i=0;i<NS;i++){const p=D[i];let b=0;for(let d=-1;d<=1;d+=.5){let m=1e9;for(let k=0;k<5;k++){const y=Y[i]+d+k*sp,v=at(p,y)-Math.max(k?at(p,y-.5*sp):0,k<4?at(p,y+.5*sp):0);if(v<m)m=v}if(m>b)b=m}t+=b}return t/NS};
  const settle=s=>{let b=null;for(let d=-24;d<=24;d++){const m=d/8*s.sp;const Y=s.Y.map(v=>v+m),v=fit(Y,s.sp);if(!d)s.q0=v;if(!b||v>b.q)b={q:v,Y,m}}s.q=b.q;s.to=b;return s};
  const all=[...known.map(s=>({...s})),...st].map(settle),out=[];
  // the first look stays as it is unless another place fits far better
  for(const s of all){if(s.q>12&&s.q>2*s.q0+4&&Math.abs(s.to.m)>.3*s.sp||s.faint&&s.q>s.q0){s.y+=s.to.m;s.Y=s.to.Y;s.q0=s.q}}
  const hit=(s,t)=>Math.abs(s.y-t.y)<4.6*Math.max(s.sp,t.sp);
  for(const s of all.filter(s=>!s.faint).sort((a,b)=>b.q0-a.q0)){const o=out.find(t=>hit(s,t));if(o&&(s.q0<.4*o.q0||Math.abs(s.y-o.y)<2*s.sp))continue;out.push(s)}
  for(const s of all.filter(s=>s.faint))if(!out.some(t=>hit(s,t))&&s.q0>=.15*md&&s.q0>5){s.add=true;out.push(s)}
  st.length=0;st.push(...out.sort((a,b)=>a.y-b.y));
  // one line alone, in a gap between staves
  const one=[],V=new Float64Array(H),q=new Float64Array(NS);
  for(let y=T(2*sp);y<H-2*sp;y++){for(let i=0;i<NS;i++){const p=D[i];q[i]=at(p,y)-Math.max(at(p,y-.5*sp),at(p,y+.5*sp),.8*at(p,y-sp),.8*at(p,y+sp))}q.sort();V[y]=q[T(NS*.12)]}
  for(let j=0;j<st.length-1;j++){const t=st[j].y+4*sp+1.6*sp,b=st[j+1].y-1.6*sp;const c=[];for(let y=rint(t);y<b;y++)if(V[y]>.22*md&&V[y]>=V[y-1]&&V[y]>V[y+1])c.push(y);
    c.sort((a,b)=>V[b]-V[a]);const k=[];for(const y of c){let s=0;for(let i=0;i<NS;i++)if(solid(i,y,V[y])>.9)s++;if(s>=NS*.85&&k.every(z=>Math.abs(z-y)>2.5*sp))k.push(y)}one.push(...k)}
  return{sp,st,one:one.sort((a,b)=>a-b)}
}

/* ---------- one page ---------- */
function analyse(g,W,H){
  const {img,ang}=deskew(g,W,H),a=binar(img,W,H),S0=staves(a,W,H);let st=S0.st;const e=S0.e;
  if(!st.length)return{ang,res:[],allb:[],feats:[],rows:[]};
  const more=faint(img,W,H,st),one=more.one;st=more.st;
  const d1=dil(a,W,H,1),d3=dil(a,W,H,3),cx=[];for(let i=0;i<NS;i++)cx.push((e[i]+e[i+1])/2);
  const cs=new Int32Array((H+1)*W);for(let y=0;y<H;y++)for(let x=0,o=y*W;x<W;x++)cs[o+W+x]=cs[o+x]+d1[o+x];
  const lineOf=s=>{const t=new Float64Array(W);for(let x=0;x<W;x++)t[x]=interp(x,cx,s.Y);return t};
  let top=st.map(lineOf),bot=top.map((t,k)=>t.map(v=>v+4*st[k].sp));
  const geo={st,top,bot};
  const band=(t,b,dt,db)=>{const o=new Float64Array(W);for(let x=0;x<W;x++){const p=clip(rint(t[x]+dt),0,H-1),q=clip(rint(b[x]+db),0,H-1);o[x]=(cs[(q+1)*W+x]-cs[p*W+x])/Math.max(1,q-p+1)}return o};
  const rollmax=(f,r)=>{const o=new Float64Array(W);for(let x=0;x<W;x++){let v=0;for(let j=-r;j<=r;j++){const q=f[(x+j+W)%W];if(q>v)v=q}o[x]=v}return o};
  // average ink in a box; NaN when the box is empty
  const box=(A,y0,y1,x0,x1)=>{y0=Math.max(0,y0);x0=Math.max(0,x0);y1=Math.min(H,y1);x1=Math.min(W,x1);if(y1<=y0||x1<=x0)return NaN;let n=0;for(let y=y0;y<y1;y++)for(let x=x0,o=y*W;x<x1;x++)n+=A[o+x];return n/((y1-y0)*(x1-x0))};
  const colMax=(A,y0,y1,x0,x1)=>{let b=0;x0=Math.max(0,x0);x1=Math.min(W,x1);for(let x=x0;x<x1;x++){const v=box(A,y0,y1,x,x+1);if(v>b)b=v}return b};
  const near=(f,x,r=2)=>{let v=0;for(let q=Math.max(0,x-r);q<Math.min(W,x+r+1);q++)if(f[q]>v)v=f[q];return v};
  // how far a line runs past the outer staff line, following small drifts
  const ext=(x,y,d,sp)=>{let n=0,miss=0,yy=y;while(yy>0&&yy<H-1&&n<8*sp){yy+=d;let any=0;for(let q=Math.max(0,x-2);q<Math.min(W,x+3);q++)if(a[yy*W+q]){any=1;break}if(any){n+=1+miss;miss=0}else if(++miss>2)break}return n/sp};
  // thick solid ink spreading sideways from the line: a beam
  const beam=(x,y0,y1,sp)=>{
    let best=0;const L=T(1.3*sp);y0=Math.max(0,T(y0));y1=Math.min(H,T(y1));const h=y1-y0;if(h<=0)return 0;
    for(const sg of[-1,1]){const xa=sg>0?x:x-L,xb=Math.min(W,sg>0?x+L:x);if(xa<0||xb-xa<4)continue;const w=xb-xa;
      for(const s of[-.45,-.3,-.15,0,.15,.3,.45]){let r=0;const sh=[];for(let j=3;j<w;j++)sh.push(rint(s*j));
        for(let y=0;y<h;y++){let n=0;for(let j=3;j<w;j++)n+=a[(y0+((y+sh[j-3])%h+h)%h)*W+xa+j];
          if(n/(w-3)>.93){r++;if(r/sp>best)best=r/sp}else r=0}}}
    return best};
  const headsOf=(s,sp,stv,tp)=>x=>{let b=0;const h=Math.max(1,T(.18*sp)),p=T(.35*sp),q=T(sp);for(const k of s)for(let j=-1;j<5;j++){const y=T(tp[k][x]+(j+.5)*stv[k].sp);if(box(a,y-h,y+h+1,x-q,x-p)>.8)b++;if(box(a,y-h,y+h+1,x+p,x+q)>.8)b++}return b};
  const trace=(t,b,sp,x0)=>{
    if(b-t<4)return true;
    const lo0=Math.max(0,x0-T(4*sp)),hi0=Math.min(W,x0+T(2*sp)),w=hi0-lo0,n=b-t;if(w<=0)return false;
    const z=new Uint8Array(w*n);for(let y=0;y<n;y++)for(let x=0;x<w;x++)z[y*w+x]=a[(t+y)*W+lo0+x];
    const G=dil(z,w,n,1),hd=Math.min(n,Math.max(3,T(sp)));let best=0;
    for(let x=0;x<w;x++){let m=0;for(let y=0;y<hd;y++)m+=G[y*w+x];if(m/hd<=.6)continue;
      let hit=0,c=x;for(let y=0;y<n;y+=6){const y2=Math.min(n,y+6),lo=Math.max(0,c-1);let bv=-1,bj=lo;for(let q=lo;q<Math.min(w,c+2);q++){let v=0;for(let r=y;r<y2;r++)v+=G[r*w+q];if(v>bv){bv=v;bj=q}}hit+=bv;if(bv/(y2-y)>.5)c=bj}
      best=Math.max(best,hit/n)}
    return best>.86};
  // left and right edge of each staff
  const edges=k=>{const L=[],R=[];
    for(let j=0;j<5;j++){let n=0,f=-1,l=-1;const r=new Uint8Array(W);
      for(let x=0;x<W;x++){const y=clip(T(top[k][x]+j*st[k].sp),2,H-3);r[x]=a[(y-2)*W+x]|a[(y-1)*W+x]|a[y*W+x]|a[(y+1)*W+x]|a[(y+2)*W+x];n+=r[x];if(x>=60)n-=r[x-60];if(x>=59&&n>50){if(f<0)f=x-59;l=x}}
      if(f>=0){L.push(f);R.push(l)}}
    return L.length?[T(median(L)),T(median(R))]:[0,W-1]};
  let LR=st.map((_,k)=>edges(k));
  // thick beams stacked under the bass can look like another staff: right up against a real one and starting later
  if(st.length<=14){const ok=st.map((s,k)=>![k-1,k+1].some(j=>j>=0&&j<st.length&&Math.abs(s.y-st[j].y)<8.5*st[j].sp&&LR[k][0]>LR[j][0]+4*st[j].sp)),f=q=>q.filter((_,k)=>ok[k]);if(!ok.every(Boolean)){st=f(st);top=f(top);bot=f(bot);LR=f(LR)}}
  const F=st.map((_,k)=>band(top[k],bot[k],0,0)),G=st.slice(1).map((_,k)=>band(bot[k],top[k+1],2,-2));
  // a thin pale line at the left edge, seen against the paper beside it
  const thinLine=(t,b,xa,xb)=>{for(let x=Math.max(5,xa);x<Math.min(W-5,xb);x++){let n=0;for(let y=t;y<b;y++){const o=y*W+x,v=255-Math.min(img[o],img[o-1],img[o+1]);if(v-(255-Math.max(img[o-4],img[o+4]))>14)n++}if(n>=.93*(b-t))return true}return false};
  // staves joined at the left edge make one line of music
  const sy=[[0]],xm=T(median(LR.map(v=>v[0])));
  for(let k=1;k<st.length;k++){const x0=Math.min(LR[k-1][0],LR[k][0]),x=clip(x0,0,W-1),sp=st[k].sp,t=T(bot[k-1][x])+2,b=T(top[k][x])-1;
    if(b-t<45*sp&&(trace(t,b,sp,LR[k][0])||trace(t,b,sp,LR[k-1][0])||colMax(d3,t,b,x0-T(5*sp),x0+T(3*sp))>.9||more.st.some(s=>s.add)&&(thinLine(t,b,x0-T(3*sp),x0+T(3*sp))||thinLine(t,b,xm-T(3*sp),xm+T(3*sp)))))sy[sy.length-1].push(k);else sy.push([k])}
  if(sy.length>1){
    const inn=[];for(const s of sy)for(let i=0;i<s.length-1;i++)inn.push(st[s[i+1]].y-st[s[i]].y);
    const big=Math.max(...sy.map(s=>s.length));
    for(let i=0;i<sy.length-1;i++){const p=sy[i],q=sy[i+1],d=st[q[0]].y-st[p[p.length-1]].y,same=sy.filter(s=>s.length===big).length;
      if(inn.length&&big>1&&big<=4&&p.length+q.length===big&&same>=2&&d<=1.35*median(inn)){sy[i]=p.concat(q);sy.splice(i+1,1)}}
  }
  let res=[],allb=[],lastSp=1;const PT={};
  for(const ps of[0,1])for(const s of sy){
    const sp=median(s.map(k=>st[k].sp)),tol=Math.max(2,T(sp*.4)),x0=T(median(s.map(k=>LR[k][0]))),x1=T(median(s.map(k=>LR[k][1])));lastSp=sp;
    const f=s.map(k=>rollmax(F[k],tol)),g=s.slice(0,-1).map(k=>rollmax(G[k],tol)),n=s.length,lg=g.length;
    const cnt=new Float64Array(W),tot=new Float64Array(W),gc=new Float64Array(W),fmin=new Float64Array(W).fill(9);
    for(let x=0;x<W;x++){for(const v of f){if(v[x]>.85)cnt[x]++;tot[x]+=v[x];if(v[x]<fmin[x])fmin[x]=v[x]}for(const v of g){if(v[x]>.85)gc[x]++;tot[x]+=v[x]}}
    const inL=x0+(n>1?6.5:3.5)*sp,inR=x1+1.5*sp;
    const peaks=ok=>{const Q=[];for(let x=0;x<W;x++)if(x>inL&&x<inR&&ok(x)){const l=Q[Q.length-1];if(l&&x-l[l.length-1]<=sp*1.5)l.push(x);else Q.push([x])}
      return Q.map(q=>{let m=-1;for(const v of q)if(tot[v]>m)m=tot[v];const k=q.filter(v=>tot[v]>=m-1e-6);return T(sum(k)/k.length)})};
    // sure barlines first
    let sure=peaks(x=>cnt[x]>=Math.max(1,(n>4?.9:.99)*n));
    if(sure.length<2&&n>5)sure=peaks(x=>cnt[x]>=Math.max(3,.3*n)&&gc[x]>=.25*lg);
    const far=sure.filter(x=>x>x0+14*sp);if(far.length)sure=far;
    let act=new Array(n).fill(true),jn=new Array(lg).fill(false);const share=v=>sum(sure.map(x=>v[x]>.85?1:0))/sure.length;
    if(sure.length){act=f.map(v=>share(v)>=.5);if(act.filter(Boolean).length<Math.max(1,.25*n))act.fill(true);jn=g.map(v=>share(v)>.6)}
    // the closing barline shows which staves are joined
    if(lg){let xe=-1;for(let x=0;x<W;x++)if(x>x1-1.6*sp&&x<x1+1.6*sp&&cnt[x]>=.8*n&&(xe<0||tot[x]>tot[xe]))xe=x;
      if(xe>=0){const je=g.map(v=>near(v,xe)>.85);jn=n<=5?je:jn.map((v,i)=>v||je[i]&&(sure.length?share(g[i])>.4:true))}}
    if(!ps){if(jn.some(Boolean))(PT[n]=PT[n]||[]).push(jn);continue}
    if(!jn.some(Boolean)&&PT[n])jn=jn.map((_,i)=>sum(PT[n].map(q=>q[i]?1:0))/PT[n].length>=.5);
    const fa=f.filter((_,i)=>act[i]),gj=g.filter((_,i)=>jn[i]),na=fa.length,J=gj.length>0,nj=gj.length,ca=new Float64Array(W),ja=new Float64Array(W),fm=new Float64Array(W);
    for(let x=0;x<W;x++){let c=0,m=9;for(const v of fa){if(v[x]>.85)c++;if(v[x]<m)m=v[x]}ca[x]=c/na;fm[x]=m;if(J){let j=0;for(const v of gj)if(v[x]>.85)j++;ja[x]=j/nj}}
    let X;
    if(na<=2)X=peaks(x=>ca[x]>=.99&&(!J||ja[x]>=.99)||J&&ca[x]>=.5&&ja[x]>=.99&&fm[x]>.6);
    else if(na<=4)X=peaks(x=>ca[x]>=.99&&ja[x]>=(J?.49:0)||J&&ca[x]>=.7&&ja[x]>=.99||J&&ca[x]>=.5&&ja[x]>=.99&&fm[x]>=.8);
    else X=peaks(x=>ca[x]>=(na>=8?.9:.99)||ca[x]>=.85&&ja[x]>=(J?.5:0)||J&&ca[x]>=.72&&ja[x]>=.65||J&&ca[x]>=.6&&ja[x]>=.8);
    const T0=x=>T(top[s[0]][x]),B0=x=>T(bot[s[n-1]][x]),fnear=x=>Math.min(...f.map(v=>near(v,x))),ends=x=>Math.max(ext(x,T0(x),-1,sp),ext(x,B0(x),1,sp));
    if(n>1&&J){
      // a rolled-chord sign wobbles; a barline is one solid thin column between the staves
      const solid=x=>{const q=[],wb=[];
        for(let i=0;i<lg;i++)if(jn[i]){
          const k=s[i],t=T(bot[k][x])+3,b=T(top[k+1][x])-3,h=b-t;if(h<8)continue;
          const xa=Math.max(0,x-9),w=Math.min(W,x+10)-xa,at=(y,c)=>a[(t+y)*W+xa+c],md=[];
          for(let c=0;c<w;c++){let v=0;for(let y=0;y<h;y++)v+=at(y,c);md.push(v/h)}
          const run=c0=>{let hh=0,c=c0;for(let y=0;y<h;y+=8){const y2=Math.min(h,y+8),lo=Math.max(0,c-1);let bv=-1,bj=lo;for(let r=lo;r<Math.min(w,c+2);r++){let v=0;for(let p=y;p<y2;p++)v+=at(p,r);if(v>bv){bv=v;bj=r}}hh+=bv;c=bj}return hh/h};
          let c=0;for(let j=1;j<w;j++)if(md[j]>md[c])c=j;
          if(run(c)<=.9){const o=md.map((_,j)=>j).sort((p,r)=>md[r]-md[p]||p-r).slice(0,4);let bv=-1;for(const j of o){const v=run(j);if(v>bv){bv=v;c=j}}}
          let hh=0;for(let y=0;y<h;y+=8){const y2=Math.min(h,y+8);let bv=0;for(let r=Math.max(0,c-1);r<Math.min(w,c+2);r++){let v=0;for(let p=y;p<y2;p++)v+=at(p,r);if(v>bv)bv=v}hh+=bv}
          // sideways wobble of the stroke, after removing any lean
          const R=[],Yv=[],lo=Math.max(0,c-5);for(let y=0;y<h;y++){let m=0,v=0;for(let r=lo;r<Math.min(w,c+6);r++)if(at(y,r)){m++;v+=r-lo}if(m&&m<=9){R.push(v/m);Yv.push(y)}}
          let wob=0;if(R.length>12){const N=R.length,my=sum(Yv)/N,mr=sum(R)/N;let u=0,v=0;for(let j=0;j<N;j++){u+=(Yv[j]-my)*(R[j]-mr);v+=(Yv[j]-my)**2}const sl=u/v;wob=median(R.map((r,j)=>Math.abs(r-mr-sl*(Yv[j]-my))))}
          q.push(hh/h);wb.push(wob)}
        return[q.length?sum(q)/q.length:1,wb.length?median(wb):0]};
      X=X.filter(x=>{const [sv,wb]=solid(x),full=fnear(x)>.95,flat=()=>sv>.75&&full&&ends(x)<=.5;
        return(sv>(n<=5?.9:.6)||sv>.7&&(wb<.4||n<=4&&flat())&&full)&&(wb<WOB||wb<1.2&&n<=4&&flat())});
    }
    if(n===1)X=X.filter(x=>box(a,T(top[s[0]][x]-1.2*sp),T(top[s[0]][x]-.4*sp),x-2,x+3)<.3&&box(a,T(bot[s[0]][x]+.4*sp),T(bot[s[0]][x]+1.2*sp),x-2,x+3)<.3);
    // a barline ends at the outer staff lines; a stem runs past them or carries noteheads
    const over=x=>{let o=0;for(const [p,q] of[[top[s[0]][x]-1.6*sp,top[s[0]][x]-.45*sp],[bot[s[n-1]][x]+.45*sp,bot[s[n-1]][x]+1.6*sp]]){const y0=Math.max(0,T(p)),y1=Math.min(H,T(q));if(y1-y0>3&&colMax(a,y0,y1,x-3,x+4)>.92)o++}return o};
    const heads=headsOf(s,sp,st,top),wide=x=>beam(x,T0(x)-7*sp,B0(x)+7*sp,sp),inner=x=>x>x1-1.6*sp;
    if(n<=4){
      const stem=x=>{
        if(inner(x))return false;
        // nothing but a barline runs through all four staves of two pianos
        if(n>=4&&fnear(x)>.95&&nj>=2&&Math.min(...gj.map(v=>near(v,x)))>.95)return false;
        const e_=ends(x),b_=wide(x);
        return n===2&&heads(x)>=5||e_>=1&&b_>.6||b_>1.2||x-x0<9*sp||n===1&&(b_>.6||e_>=.8)};
      let Y=X.filter(x=>!stem(x));
      if(X.length-Y.length>=2)Y=Y.filter(x=>inner(x)||wide(x)<=.6&&ends(x)<1);
      X=Y;
      // words between the staves can interrupt a barline: exactly staff-high on every staff, no noteheads, is still one
      if(n>1)for(const x of peaks(x=>fmin[x]>=.97)){
        if(X.some(v=>Math.abs(x-v)<3*sp)||x>x1-2*sp||heads(x))continue;
        const pr=s.slice(1).map((q,i)=>[ext(x,T(bot[s[i]][x]),1,sp),ext(x,T(top[q][x]),-1,sp)]),i_=Math.min(...pr.map(p=>Math.max(...p))),j_=Math.min(...pr.map(p=>Math.min(...p)));
        if(ends(x)<=.5&&i_>=1.6&&i_<7&&j_>=.8&&beam(x,T0(x)-3*sp,B0(x)+3*sp,sp)<.45)X=X.concat(x).sort((p,q)=>p-q);
      }
      if(X.length>1){
        // stem-like lines go only when they also cut a measure unusually short
        let nd=0;
        while(X.length>2){
          const sg=diff([x0,...X,...(X[X.length-1]<x1-2.5*sp?[x1]:[])]),md=median(sg);let w=null;
          X.forEach((x,i)=>{if(inner(x))return;
            const last=i===X.length-1&&x1-x<14*sp&&ends(x)<=.5,mn=Math.min(sg[i],i+1<sg.length&&!last?sg[i+1]:1e9),h=heads(x),o=over(x);
            if(h>=1&&mn<.2*md||h>=2&&mn<(o||i===0&&x-x0<14*sp?.65:.45)*md){const v=mn-20*(h+3*o);if(!w||v<w[0])w=[v,x]}});
          if(!w)break;X=X.filter(x=>x!==w[1]);nd++;
        }
        if(nd>=2)X=X.filter(x=>inner(x)||!(heads(x)>=5&&wide(x)>.6));
      }
    }
    // a thick line straight after the clef and key is a repeat sign, not the end of a measure
    if(X.length>2){const x=X[0],r=T(sp),md=median(diff(X));let c=0;
      for(let q=Math.max(0,x-r);q<=Math.min(W-1,x+r);q++)if(sum(s.map(k=>box(a,T(top[k][x]),T(bot[k][x]),q,q+1)))/n>.9)c++;
      if(c>=.33*sp&&x-x0<18*sp&&x-x0<.8*md)X=X.slice(1)}
    const lx=X[X.length-1],tail=X.length?x1-lx:0,segs=diff([x0,...X,...(!X.length||tail>2.5*sp?[x1]:[])]);let N=segs.length;
    // after a closing double bar there may be only a warning clef, key or meter
    if(N>1&&tail>2.5*sp){const l=segs[N-1];if(l<14*sp&&l<.9*median(segs.slice(0,-1))){let any=false;if(n>5)for(let x=T(Math.max(lx+6*sp,x1-2*sp));x<Math.min(W,T(x1+sp));x++)if(ca[x]>=.6&&ja[x]>=.6){any=true;break}if(!any)N--}}
    res.push([n,N]);allb.push([x0,X,x1,st[s[0]].y,st[s[n-1]].y+4*st[s[n-1]].sp]);
  }
  // percussion on single lines can split a system: same barlines above and below, and ink running between them
  for(let i=0;i<res.length-1;){const A=allb[i],B=allb[i+1];
    if(A[1].length>1&&A[1].length===B[1].length&&Math.max(...A[1].map((p,j)=>Math.abs(p-B[1][j])))<=8){
      const t=T(A[4])+4,b=T(B[3])-4,g=b-t>8?sum(A[1].map(x=>colMax(d3,t,b,x-4,x+5)))/A[1].length:0;
      if(g>.35){res[i]=[res[i][0]+res[i+1][0],Math.max(res[i][1],res[i+1][1])];allb[i]=[A[0],A[1],A[2],A[3],B[4]];res.splice(i+1,1);allb.splice(i+1,1);continue}}
    i++}
  // manuscript full scores: each family is barred separately, so join blocks whose barlines line up all the way down
  if(res.length>=3&&sum(res.map(r=>r[0]))>=14&&Math.max(...res.map(r=>r[0]))>=5){
    let base=0;for(let i=1;i<res.length;i++){const d=allb[i][1].length-allb[base][1].length;if(d>0||d===0&&res[i][0]>res[base][0])base=i}
    const BX=allb[base][1],x1m=Math.max(...allb.filter((_,i)=>res[i][0]>=4).map(b=>b[2]));
    const fits=X=>X.length>=3&&BX.some(p=>{const sh=X[0]-p;return Math.abs(sh)<=18&&X.filter(x=>Math.min(...BX.map(q=>Math.abs(x-sh-q)))<=5).length>=Math.max(3,.99*X.length)});
    const ft=allb.map((b,i)=>i===base||fits(b[1]));
    if(ft.filter(Boolean).length>=2&&ft.every((v,i)=>v||!allb[i][1].length||res[i][0]<=2)){
      const N=BX.length+(x1m-BX[BX.length-1]>8*lastSp?1:0);res=[[sum(res.map(r=>r[0])),N]];allb=[[allb[base][0],BX,x1m,allb[0][3],allb[allb.length-1][4]]]}
  }
  // blank ruled staves on manuscript paper are not music
  if(Math.max(...res.map(r=>r[0]))>=3){const k=res.map((r,i)=>r[0]>1||allb[i][1].length>0);res=res.filter((_,i)=>k[i]);allb=allb.filter((_,i)=>k[i])}

  /* ---------- doubts about each line ---------- */
  const allw=[];for(const [x0,X,x1] of allb)allw.push(...diff([x0,...X,...(!X.length||x1-X[X.length-1]>30?[x1]:[])]));
  const pm=allw.length?median(allw):1,r2=v=>Math.round(v*100)/100;
  const feats=res.map(([n,N],i)=>{
    const [x0,X,x1,t0,b0]=allb[i],{st,top,bot}=geo,s=st.map((_,k)=>k).filter(k=>t0-3<=st[k].y&&st[k].y<=b0+3);
    if(!s.length)return{n,N,wide:0,narrow:1,pw:0,miss:[],weak:[]};
    const sp=median(s.map(k=>st[k].sp)),lx=X.length?X[X.length-1]:-1e9,open=!X.length||x1-lx>2.5*sp;
    // clef, key and meter take room in the first measure; a warning clef or key after the last barline is not a measure
    const w=diff([x0,...X,...(open?[x1]:[])]).slice(0,Math.max(1,N));w[0]-=Math.min(6*sp,.4*w[0]);
    const md=w.length>2?median(w):pm,o={n,N,wide:r2(Math.max(...w)/md),narrow:r2(Math.min(...w)/md),pw:r2(Math.max(...w)/pm)};
    const tail=X.length?x1-lx:1e3;o.tail=tail/sp;o.cut=tail>2.5*sp&&N===X.length;
    const f=s.map(k=>rollmax(band(top[k],bot[k],0,0),2)),ga=s.slice(1).map((k2,j)=>rollmax(band(bot[s[j]],top[k2],2,-2),2)),hw=T(.6*sp);
    const jn=ga.map(v=>X.length>0&&median(X.map(x=>{let m=0;for(let q=Math.max(0,T(x-.6*sp));q<=Math.min(W-1,T(x+.6*sp));q++)if(v[q]>m)m=v[q];return m}))>.85),gj=ga.filter((_,j)=>jn[j]);
    const heads=headsOf(s,sp,st,top),z=s[s.length-1];
    const info=x=>{const h=Math.max(2,hw),fx=f.map(v=>near(v,x,h)),gx=gj.length?gj.map(v=>near(v,x,h)):[1],t=T(top[s[0]][x]),b=T(bot[z][x]);
      return{x,f:r2(Math.min(...fx)),fa:r2(fx.filter(v=>v>.85).length/fx.length),g:r2(Math.min(...gx)),ga:r2(gx.filter(v=>v>.85).length/gx.length),h:heads(x),e:Math.round(Math.max(ext(x,t,-1,sp),ext(x,b,1,sp))*10)/10,b:r2(beam(x,t-7*sp,b+7*sp,sp))}};
    const Q=[];
    for(let x=0;x<W;x++){if(!(x>x0+5*sp&&x<x1-2*sp))continue;let c=0;for(const v of f)if(v[x]>.85)c++;if(c/f.length<(n<=4?.99:.8))continue;
      if(X.some(v=>x>=Math.max(0,T(v-1.6*sp))&&x<T(v+1.6*sp)))continue;
      const l=Q[Q.length-1];if(l&&x-l[l.length-1]<=.6*sp)l.push(x);else Q.push([x])}
    const tt=x=>sum(f.map(v=>v[x]))+sum(ga.map(v=>v[x]));
    o.miss=Q.map(q=>{let b=q[0],bv=-1;for(const v of q){const t=tt(v);if(t>bv){bv=t;b=v}}return b}).filter(x=>!X.some(v=>Math.abs(x-v)<2.6*sp)&&x>x0+(n>1?8:5)*sp).map(info);
    o.weak=X.filter(x=>x<x1-1.6*sp).map(info);
    return o});
  /* ---------- where each staff is, top to bottom: [y0,y1 at the left edge, y0,y1 at the right edge] ---------- */
  // a percussion line runs from the very left edge; a pedal line starts later
  const thin=(q,n=1)=>{q.thin=n;return q};
  const begins=(at,xa,sp)=>{let n=0,m=0,c=0;const h=Math.max(2,rint(sp*.5)),px=(x,y)=>255-img[clip(y,0,H-1)*W+x];for(let x=T(xa+2*sp);x<Math.min(W,xa+5.5*sp);x++){const y=rint(at(x));let v=0;for(let d=-2;d<3;d++)v=Math.max(v,px(x,y+d));m++;if(v-Math.min(px(x,y-h-1),px(x,y+h+1))>14)n++;for(let d=-2;d<3;d++)if(a[clip(y+d,0,H-1)*W+x]){c++;break}}return Math.max(n,c)>=.7*m};
  const rows=allb.map(([x0,,x1,t0,b0])=>{const {st,top,bot}=geo,xa=clip(T(x0),0,W-1),xb=clip(T(x1),0,W-1),L=st.map((_,k)=>k).filter(k=>t0-3<=st[k].y&&st[k].y<=b0+3),o=[],sp0=L.length?median(L.map(k=>st[k].sp)):1;
    L.forEach((k,j)=>{o.push([top[k][xa],bot[k][xa],top[k][xb],bot[k][xb]]);const q=L[j+1];if(q===undefined)return;
      // percussion on a single line, in a wide gap between two staves
      const sp=st[k].sp,gap=st[q].y-st[k].y-4*sp;if(L.length<4||gap<5*sp)return;
      const n=T(gap),v=new Float64Array(n),w=xb-xa;if(w<200)return;
      for(let y=0;y<n;y++){let c=0,m=0;for(let x=xa+T(8*sp);x<xb;x+=3){const yy=T(bot[k][x]+(top[q][x]-bot[k][x])*y/n);m++;if(yy>0&&yy<H-1&&(a[yy*W+x]||a[(yy-1)*W+x]||a[(yy+1)*W+x]))c++}v[y]=c/m}
      for(let y=T(2.2*sp);y<n-T(2.2*sp);y++){if(v[y]<.9)continue;let e=y;while(e<n&&v[e]>=.9)e++;const u=(y+e-1)/2;if(e-y<=5&&v[Math.max(0,T(u-sp))]<.6&&v[Math.min(n-1,T(u+sp))]<.6){const at=x=>bot[k][x]+(top[q][x]-bot[k][x])*u/n;if(!begins(at,xa,sp)){y=e;continue}o.push(thin([at(xa)-1.5*sp,at(xa)+1.5*sp,at(xb)-1.5*sp,at(xb)+1.5*sp]));y=e+T(4*sp)}else y=e}});
    if(L.length>4)for(const y of one)if(y>t0&&y<b0&&begins(()=>y,xa,sp0)&&o.every(q=>y<Math.min(q[0],q[2])-(q.thin?0:sp0)||y>Math.max(q[1],q[3])+(q.thin?0:sp0)))o.push(thin([y-1.5*sp0,y+1.5*sp0,y-1.5*sp0,y+1.5*sp0]));
    o.sort((p,q)=>p[0]-q[0]);
    // percussion on two or three lines set close together is one staff
    for(let i=0;i<o.length-1;){const p=o[i],q=o[i+1];if(p.thin&&q.thin&&q[0]-p[0]<4.6*sp0){o[i]=thin([p[0]+(p.thin>1?0:1.5*sp0),q[1]-1.5*sp0,p[2]+(p.thin>1?0:1.5*sp0),q[3]-1.5*sp0],2);o.splice(i+1,1);const r=o[i+1];if(!(r&&r.thin&&r[0]+1.5*sp0-o[i][1]<2.4*sp0))i++}else i++}
    return o});
  return{ang,res,allb,feats,rows};
}
const skipped=(q,n)=>q.f>=.9&&q.g>=.6&&q.h<=1&&q.e<=.5||q.g>=.95&&q.f>=.85&&n>=2;
function reasons(x){
  const r=[],m=x.miss,w=x.weak;
  if(x.wide>=1.9||x.N<=2&&x.pw>=2.2)r.push('wide');
  if(x.narrow<=.4)r.push('narrow');
  if(m.some(q=>skipped(q,x.n)))r.push('skipped');
  if(x.n<=4&&w.some(q=>(x.n<=2?q.f<.85:q.fa<.7)||q.ga<.6||q.e>=1&&q.b>.5||q.h>=4)||x.n>4&&w.some(q=>q.fa<.7||q.ga<.5))r.push('weak');
  if(x.cut&&x.tail>7.7)r.push('end');
  if(x.n===1)r.push('staff');
  return r;
}
/* the lines of music on a page; positions are shares of the page width and height */
function findPage(g,W,H){
  const r=analyse(g,W,H),a=-r.ang*Math.PI/180,c=Math.cos(a),s=Math.sin(a),R=v=>Math.round(v*1e5)/1e5;
  const pt=(x,t,b)=>[[x,t],[x,b]].flatMap(([p,q])=>{const dx=p-W/2,dy=q-H/2;return[R((W/2+c*dx+s*dy)/W),R((H/2-s*dx+c*dy)/H)]});
  return r.res.map(([n,N],i)=>{const [x0,X,x1,t,b]=r.allb[i];const F=r.feats[i];return{staves:n,count:N,left:pt(x0,t,b),right:pt(x1,t,b),bars:X.map(x=>pt(x,t,b)),rows:r.rows[i].map(q=>[pt(x0,q[0],q[1]),pt(x1,q[2],q[3])].flatMap(v=>[v[1],v[3]]).map(v=>Math.round(v*1e4)/1e4)),maybe:F.miss.filter(q=>skipped(q,n)).map(q=>pt(q.x,t,b)),flags:reasons(F)}});
}
/* five printed lines near a box [y0,y1 left, y0,y1 right] (shares of the height), or null: used when a staff is added by hand */
function snap(g,W,H,q){
  const e0=T(W*.12),e1=T(W*.95),n=16,h=(q[1]-q[0])*H,at=(x,y)=>{const f=T(y);if(f<0||f>=H-1)return 0;const t=y-f;return 255-(g[f*W+x]*(1-t)+g[(f+1)*W+x]*t)};let best=null;
  const line=(i,d,sp)=>{const a=T(e0+(e1-e0)*i/n),b=T(e0+(e1-e0)*(i+1)/n),c=[];for(let j=-1;j<10;j++){let v=0,m=0;for(let x=a;x<b;x+=3){const f=x/W,y=((q[0]+q[1])/2*(1-f)+(q[2]+q[3])/2*f)*H-2*sp+d+j*sp/2;v+=at(x,y);m++}c.push(v/m)}let lo=1e9;for(let k=0;k<5;k++)lo=Math.min(lo,c[2*k+1]-Math.max(k?c[2*k]:0,k<4?c[2*k+2]:0));return Math.max(0,lo)};
  for(const r of[.94,.97,1,1.03,1.06]){const sp=h/4*r;for(let d=-2.6*sp;d<=2.6*sp;d+=.5){let t=0;for(let i=0;i<n;i++)t+=line(i,d,sp);t/=n;if(t>8&&(!best||t>best.t))best={t,d,sp}}}
  if(!best)return null;const c0=(q[0]+q[1])/2+best.d/H,c1=(q[2]+q[3])/2+best.d/H,k=2*best.sp/H;return[c0-k,c0+k,c1-k,c1+k]}
const api={analyse,findPage,reasons,snap};
if(typeof module!=='undefined'&&module.exports)module.exports=api;
else if(typeof document==='undefined'&&typeof root.postMessage==='function')root.onmessage=e=>{const d=e.data;try{root.postMessage({id:d.id,lines:findPage(new Uint8Array(d.gray),d.W,d.H)})}catch(x){root.postMessage({id:d.id,error:String(x&&x.message||x)})}};
else root.MeasureFinder=api;
})(typeof self!=='undefined'?self:globalThis);
