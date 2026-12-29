/* Lines a recording up with the notes of a score. Runs as a worker, and in Node for the tests.
   1. the recording becomes 88 pitches, 50 times a second (Sound)
   2. a rough match of the whole piece finds which part is played and which repeats are taken (rough)
   3. measure by measure with a sense of tempo: a measure is as long as its time signature and the tempo around it say,
      unless the music plainly says otherwise (walk)
   4. each line settles on the attack nearby (settle) */
(function(){
const MUTE=.45,FPS=50,HOP=441,SR=22050,STEP=5;
const BANDS=[[8192,21,52],[4096,52,70],[2048,70,109]];
function fft(N){const c=new Float32Array(N/2),s=new Float32Array(N/2),rev=new Uint32Array(N),b=Math.log2(N);for(let i=0;i<N/2;i++){c[i]=Math.cos(2*Math.PI*i/N);s[i]=-Math.sin(2*Math.PI*i/N)}
  for(let i=0;i<N;i++){let r=0;for(let k=0;k<b;k++)r|=(i>>k&1)<<(b-1-k);rev[i]=r}
  return(R,I)=>{for(let i=0;i<N;i++){const j=rev[i];if(j>i){let t=R[i];R[i]=R[j];R[j]=t;t=I[i];I[i]=I[j];I[j]=t}}
    for(let h=1;h<N;h*=2){const st=N/2/h;for(let j=0;j<h;j++){const wr=c[j*st],wi=s[j*st];for(let a=j;a<N;a+=2*h){const d=a+h,xr=R[d]*wr-I[d]*wi,xi=R[d]*wi+I[d]*wr;R[d]=R[a]-xr;I[d]=I[a]-xi;R[a]+=xr;I[a]+=xi}}}}}
/* sound comes in pieces, in order: put(first sample, samples) */
class Sound{
  constructor(secs){this.n=Math.max(1,1+Math.floor(secs*SR/HOP));this.P=new Float32Array(this.n*88);this.buf=new Float32Array(SR*90);this.o=-4096;this.end=0;this.f=0;
    this.B=BANDS.map(([N,lo,hi])=>{const w=new Float32Array(N);let t=0;for(let i=0;i<N;i++){w[i]=.5-.5*Math.cos(2*Math.PI*i/(N-1));t+=w[i]}for(let i=0;i<N;i++)w[i]/=t;const M=[];
      for(let m=lo;m<hi;m++){const L=[];let g=0,gd=1e9;for(let k=0;k<=N/2;k++){const mi=69+12*Math.log2(Math.max(k*SR/N,1)/440),d=Math.abs(mi-m),v=1-d/.6;if(d<gd){gd=d;g=k}if(v>0)L.push([k,v])}M.push(L.length?L:[[g,1]])}
      return{N,lo,w,M,F:fft(N),R:new Float32Array(N),I:new Float32Array(N)}})}
  put(at,x){let q=0;while(q<x.length){let p=at+q-this.o;if(p<0){q-=p;if(q>=x.length)break;p=0}
      if(p>=this.buf.length){this.run(false);this.slide();p=at+q-this.o;if(p>=this.buf.length){/* a hole in the sound: silence */this.end=Math.max(this.end,at+q);this.run(false);this.slide();p=at+q-this.o;if(p>=this.buf.length)return}}
      const n=Math.min(x.length-q,this.buf.length-p);this.buf.set(x.subarray(q,q+n),p);this.end=Math.max(this.end,at+q+n);q+=n}}
  slide(){const keep=Math.max(0,this.f*HOP-4096-this.o);if(!keep)return;this.buf.copyWithin(0,keep);this.buf.fill(0,this.buf.length-keep);this.o+=keep}
  run(all){while(this.f<this.n&&(all||(this.f+1)*HOP+4096<=this.end)){const two=this.f+1<this.n;if(all&&this.f*HOP+HOP+4096-this.o>this.buf.length)this.slide();
      for(const b of this.B){const {N,w,R,I,M,lo}=b,a=this.f*HOP-N/2-this.o,X=this.buf;for(let i=0;i<N;i++){const p=a+i;R[i]=p>=0?(X[p]||0)*w[i]:0;I[i]=two&&p+HOP>=0?(X[p+HOP]||0)*w[i]:0}b.F(R,I);
        for(let m=0;m<M.length;m++){let u=0,v=0;for(const [k,g] of M[m]){const z=(N-k)&(N-1),ar=R[k]+R[z],ai=I[k]-I[z],br=I[k]+I[z],bi=R[z]-R[k];u+=g*Math.sqrt(ar*ar+ai*ai)/2;v+=g*Math.sqrt(br*br+bi*bi)/2}
          const q=lo-21+m;this.P[this.f*88+q]=Math.log1p(1000*u);if(two)this.P[this.f*88+88+q]=Math.log1p(1000*v)}}
      this.f+=2}}
  done(){this.run(true);this.buf=null;return this.P}}
/* helpers; matrices are one after the other: 12 numbers for each moment */
const pct=(a,q)=>{const b=Float64Array.from(a).sort();if(!b.length)return 0;const p=(b.length-1)*q/100,i=Math.floor(p);return b[i]+((b[i+1]??b[i])-b[i])*(p-i)};
const med=a=>pct(a,50);
const norms=X=>{const n=X.length/12,o=new Float32Array(n);for(let i=0;i<n;i++){let s=0;for(let c=0;c<12;c++)s+=X[i*12+c]**2;o[i]=Math.sqrt(s)}return o};
function scale(X,lo){const n=norms(X),f=typeof lo==='number'?lo:lo(n);for(let i=0;i<n.length;i++){const d=Math.max(n[i],f)||1;for(let c=0;c<12;c++)X[i*12+c]/=d}return X}
function sharp(X){const n=X.length/12;for(let i=0;i<n;i++){let s=0;for(let c=0;c<12;c++)s+=X[i*12+c];s/=12;for(let c=0;c<12;c++)X[i*12+c]=Math.max(0,X[i*12+c]-s)}return scale(X,q=>.1*pct(q,90))}
function pool(X,k,C=12){const n=Math.floor(X.length/C/k),o=new Float32Array(n*C);for(let i=0;i<n;i++)for(let j=0;j<k;j++)for(let c=0;c<C;c++)o[i*C+c]+=X[(i*k+j)*C+c]/k;return o}
function feats(P){const n=P.length/88,C=new Float32Array(n*12),O=new Float32Array(n*12),e=new Float32Array(n),g=new Float32Array(n);
  for(let i=0;i<n;i++)for(let m=0;m<88;m++){const v=P[i*88+m],c=(m+21)%12;C[i*12+c]+=v;e[i]+=Math.expm1(v);if(i>0&&i<n-1){const d=P[i*88+88+m]-P[i*88-88+m];if(d>0){O[i*12+c]+=d;g[i]+=d}}}
  let mean=0;for(const v of g)mean+=v/n;const cs=new Float64Array(n+1);for(let i=0;i<n;i++)cs[i+1]=cs[i]+g[i];
  for(let i=0;i<n;i++){const l=(cs[Math.min(n,i+50)]-cs[Math.max(0,i-50)])/100+1e-3+mean*.3;for(let c=0;c<12;c++)O[i*12+c]/=l}
  const R=Float32Array.from(O);for(let k=1;k<6;k++)for(let i=k;i<n;i++)for(let c=0;c<12;c++){const v=O[(i-k)*12+c]*(1-k/6);if(v>R[i*12+c])R[i*12+c]=v}
  scale(C,q=>.15*pct(q,90));return{n,A:sharp(C),O:R,w:weight(e)}}
/* what it costs to pass over a moment: any sound counts, silence is free */
function weight(e0){const n=e0.length,e=new Float32Array(n);let s=0;for(let i=-7;i<=7;i++)s+=e0[Math.min(n-1,Math.abs(i))];for(let i=0;i<n;i++){e[i]=s/15;s+=e0[Math.min(n-1,i+8)]-e0[Math.max(0,i-7)]}
  const q=[];for(let i=0;i<n;i+=25)q.push(e[i]);const l=q.map((_,i)=>pct(q.slice(Math.max(0,i-30),i+31),80)),g=pct(e,60),w=new Float32Array(n);
  for(let i=0;i<n;i++){const p=i/25,a=Math.min(l.length-1,Math.floor(p)),b=Math.min(l.length-1,a+1),v=l[a]+(l[b]-l[a])*(p-a);let x=Math.min(1,e[i]/Math.max(v,.03*g,1e-9)/.5);if(x<.25)x*=.1;w[i]=x}return w}
const sums=w=>{const o=new Float64Array(w.length);let s=0;for(let i=0;i<w.length;i++)o[i]=s+=w[i];return o};
/* the score as it would sound: bars = [{len, notes:[[pitch,onset,length]]}] in quarter notes, spb = seconds a quarter note for each */
function render(bars,order,spb){const st=new Float64Array(order.length+1);order.forEach((k,i)=>st[i+1]=st[i]+bars[k].len*(spb.length?spb[i]:spb));const n=Math.floor(st[order.length]*FPS)+1,P=new Float32Array(n*88),Q=new Float32Array(n*12),V=new Float32Array(n*88);
  const D=[new Float32Array(3000),new Float32Array(3000)];for(let i=0;i<3000;i++){D[0][i]=Math.exp(-i/(FPS*1.2));D[1][i]=Math.exp(-i/(FPS*.8))}
  order.forEach((k,i)=>{const s=spb.length?spb[i]:spb;for(const [m,o,d] of bars[k].notes){if(m<21||m>=109)continue;const a=Math.floor((st[i]+o*s)*FPS),e=Math.min(n,a+Math.min(3000,Math.max(3,Math.floor(d*s*FPS))));if(a>=n)continue;
    for(const [h,w] of[[0,1],[12,.5],[19,.35],[24,.25],[28,.15]]){const p=m+h-21;if(p>=88)continue;const T=D[h?1:0];for(let t=a;t<e;t++){const v=w*T[t-a];if(v>P[t*88+p])P[t*88+p]=v}}
    for(let j=0;j<6&&a+j<n;j++)V[(a+j)*88+m-21]=Math.max(V[(a+j)*88+m-21],1-j/6)}});
  const C=new Float32Array(n*12);for(let t=0;t<n;t++)for(let m=0;m<88;m++){C[t*12+(m+21)%12]+=P[t*88+m];Q[t*12+(m+21)%12]+=V[t*88+m]}
  /* measures without a single note were not read, or rest: they fit any sound equally well */
  const mute=new Uint8Array(n);order.forEach((k,i)=>{if(!bars[k].notes.length)mute.fill(1,Math.round(st[i]*FPS),Math.round(st[i+1]*FPS))});
  scale(C,.3);const z=[...norms(Q)].filter(v=>v>0),h=Math.max(1e-6,med(z));for(let i=0;i<Q.length;i++)Q[i]/=h;return{n,S:sharp(C),O:Q,st,mute}}
/* time warping between lo[i] and hi[i]. skip = [[a,b]]: columns a to b-1 may be left out (a repeat not taken) */
function warp(A,O,S,Q,lo,hi,wo,pen,sk,{endfree=true,skip=[],ends=null,save=0,mute=null}={}){const n=lo.length,m=S.length/12;let W=0;for(let i=0;i<n;i++)W=Math.max(W,hi[i]-lo[i]);
  const B=new Uint8Array(n*W),inf=1e30;let D0=new Float64Array(W).fill(inf),D1=new Float64Array(W).fill(inf),D2=new Float64Array(W).fill(inf),X0=new Float32Array(W),X1=new Float32Array(W);
  const J={};for(const [a,b] of skip)if(a>0&&b<m)(J[b]=J[b]||[]).push([a-1,save*(b-a)]);const E=new Map();for(const e of ends||[m-1])E.set(e,[inf,-1]);const all=sk[n-1];
  for(let i=0;i<n;i++){const l0=lo[i],h0=hi[i],l1=i>0?lo[i-1]:0,h1=i>0?hi[i-1]:0,l2=i>1?lo[i-2]:0,h2=i>1?hi[i-2]:0,r=i*W;D0.fill(inf);
    for(let j=l0;j<h0;j++){let c=1;const a=i*12,b=j*12;if(mute&&mute[j])c=MUTE;else for(let u=0;u<12;u++)c-=A[a+u]*S[b+u];if(wo&&c!==MUTE){let o=0;for(let u=0;u<12;u++){const x=O[a+u]>2?2:O[a+u],y=Q[b+u]>2?2:Q[b+u];o+=(x-y)*(x-y)}c+=wo*Math.sqrt(o)}X0[j-l0]=c;
      if(!j){D0[j-l0]=c+(i?sk[i-1]:0);continue}let v,best=inf,bb=0;
      if(i>0&&j-1>=l1&&j-1<h1){v=D1[j-1-l1]+2*c;if(v<best){best=v;bb=1}}
      if(i>1&&j-1>=l2&&j-1<h2&&j>=l1&&j<h1){v=D2[j-1-l2]+2*X1[j-l1]+c+pen*.1;if(v<best){best=v;bb=2}}
      if(i>0&&j>1&&j-2>=l1&&j-2<h1&&j-1>=l0){v=D1[j-2-l1]+2*X0[j-1-l0]+c+pen*.1;if(v<best){best=v;bb=3}}
      if(i>0&&j>=l1&&j<h1){v=D1[j-l1]+c+pen;if(v<best){best=v;bb=4}}
      if(j-1>=l0){v=D0[j-1-l0]+c+pen;if(v<best){best=v;bb=5}}
      if(i>0&&J[j])J[j].forEach(([q,w],z)=>{if(q>=l1&&q<h1){const v=D1[q-l1]+2*c+w;if(v<best){best=v;bb=6+z}}});
      D0[j-l0]=best;B[r+j-l0]=bb}
    for(const [e,q] of E)if(e>=l0&&e<h0){const v=D0[e-l0]+all-sk[i];if((endfree||i===n-1)&&v<q[0]){q[0]=v;q[1]=i}}
    [D2,D1,D0]=[D1,D0,D2];[X1,X0]=[X0,X1]}
  let g=null;for(const [e,q] of E)if(q[1]>=0){const c=q[0]+save*(m-1-e);if(!g||c<g.c)g={c,t:q[0],j:e,i:q[1]}}if(!g)return null;let {i,j}=g,m0=j+1;const w0=g.c-g.t,p=[];
  for(;;){p.push([i,j]);const b=B[i*W+j-lo[i]];if(!b)break;if(b===1){i--;j--}else if(b===2){p.push([i-1,j]);i-=2;j--}else if(b===3){p.push([i,j-1]);i--;j-=2}else if(b===4)i--;else if(b===5)j--;else{m0-=j-J[j][b-6][0]-1;j=J[j][b-6][0];i--}}
  return{cost:(g.c-w0-save*(g.j+1-m0))/(n+m0),path:p.reverse()}}
/* where each column is first heard */
function firsts(path,cols){const m=new Map();for(const [i,j] of path)if(!m.has(j))m.set(j,i);return cols.map(c=>{if(m.has(c))return m.get(c);let b=path[0],d=1e9;for(const p of path){const q=Math.abs(p[1]-c);if(q<d){d=q;b=p}}return b[0]})}
/* notes as read, put into measures as long as their time signatures say. M = the measures of a notes file, L = lengths in quarter notes or null.
   Where the reading does not add up, a note's place on the page says when it comes */
function barsOf(M,L){const n=M.length,edge=i=>!i||M[i-1].end||M[i-1].re||M[i].rs||M[i].re||M[i].end||i===n-1;
  return M.map((m,i)=>{let l=L[i];if(!l){const r=M.slice(Math.max(0,i-8),i+9).map(x=>x.len).filter(Boolean);l=r.length?med(r):4}else if(m.len&&m.len<l-.2&&m.len>=.25&&edge(i))l=m.len;
    const good=m.len&&Math.abs(m.len-l)<.13*l,N=[];for(let k=0;k+3<m.n.length;k+=4)N.push([m.n[k],good?m.n[k+1]/48:m.n[k+3]/1000*l,Math.min(m.n[k+2]/48,l)]);return{len:l,notes:N}})}
/* every repeat written out: {order, skip, again}. again = [{after,a,b,v}]: after measure `after`, a to b may be played once more; v = where its first ending starts */
function again(M){const out=[];let s=0,top=0;M.forEach((m,i)=>{if(m.rs)s=i;if(m.re){let v=null;for(let k=s;k<=i;k++)if(M[k].v){v=k;break}out.push({after:i,a:s,b:v!=null&&v>s?v-1:i,...(v!=null&&v>s?{v}:{})});s=i+1}
    if(m.dc){let f=i;for(let k=top;k<=i;k++)if(M[k].fine)f=k;out.push({after:i,a:top,b:f});}if(m.end)top=s=i+1});return out}
/* use = for each of them true (played), false (not) or null (listen) */
function unroll(a,b,R,use=[]){const order=[],skip=[];for(let i=a;i<=b;i++){order.push(i);R.forEach((r,q)=>{if(r.after!==i||r.a<a||r.b>b&&r.b>i)return;const n=order.length;if(use[q]===false){if(r.v!=null)order.length=n-(i-r.v+1);return}const x=r.v!=null?n-(i-r.v+1):n;for(let k=r.a;k<=r.b;k++)order.push(k);if(use[q]==null)skip.push([x,order.length,q])})}return{order,skip}}
/* a rough match. fix = [[place in order, seconds]]: measures already set */
function rough(F,bars,order,{k=10,skip=[],fix=[],cells=3e7,once=false,spb=0}={}){let tot=0;for(const i of order)tot+=bars[i].len;const opt=skip.reduce((s,[a,b])=>s+order.slice(a,b).reduce((q,i)=>q+bars[i].len,0),0),guess=F.n/FPS/(tot-opt/2);own=!!spb;spb=spb||guess;tot*=spb/guess;
  for(let g=true;g;){g=false;for(const [a,b] of[...skip])for(const [c,d] of skip)if(b===c&&!skip.some(z=>z[0]===a&&z[1]===d)){skip=[...skip,[a,d]];g=true}}
  while(F.n/k*(F.n/k)*tot/(tot-opt/2)>cells)k++;const G=render(bars,order,spb),a=sharp(pool(F.A,k)),s=sharp(pool(G.S,k)),ao=pool(F.O,k),so=pool(G.O,k),/* with an own tempo the recording is expected to hold other music too, and leaving that out costs less */sk=sums(pool(F.w,k,1).map(v=>v*(own?.45:1))),N=a.length/12,M=s.length/12,at=q=>Math.min(M-1,Math.round(G.st[q]*FPS/k));
  const lo=new Int32Array(N),hi=new Int32Array(N).fill(M);if(fix.length)for(let i=0;i<N;i++){const t=i*k/FPS;for(const [q,x] of fix){if(t>=x+k/FPS)lo[i]=Math.max(lo[i],at(q));if(t<x-k/FPS)hi[i]=Math.min(hi[i],at(q)+1)}if(hi[i]<=lo[i])hi[i]=lo[i]+1}
  const mu=new Uint8Array(M);for(let j=0;j<M;j++)mu[j]=G.mute[Math.min(G.n-1,Math.round((j+.5)*k))];const go=save=>warp(a,ao,s,so,lo,hi,.2,.15,sk,{save,mute:mu,skip:skip.map(([x,y])=>[at(x),at(y)]),ends:[M-1,...skip.filter(x=>x[1]===order.length).map(x=>at(x[0])-1)]});let r=go(.3);if(!r)return null;
  /* leaving a repeat out has to pay for itself: it saves what matching that much music usually costs */
  if(skip.length&&!once)r=go(r.cost)||r;
  /* the measures it went through */
  const seen=new Set(r.path.map(p=>p[1])),keep=[];order.forEach((_,i)=>{const s=skip.filter(([x,y])=>i>=x&&i<y).sort((p,q)=>p[1]-p[0]-q[1]+q[0])[0];if(s){let h=0,c=0;for(let j=at(s[0]);j<at(s[1]);j++){c++;h+=seen.has(j)?1:0}if(h<c/2)return}keep.push(i)});
  const t=firsts(r.path,keep.map(at)).map(i=>i*k/FPS);return{cost:r.cost,keep,t,k}}
/* does the recording say the same thing twice? How alike d seconds from a are to what comes right after them, 0 to 1 */
function twice(F,a,d){const w=150,q=[];let lag=d*FPS;for(let u=0;u+w<=d*FPS;u+=w){let b=-1,bl=lag;const x=Math.round(a*FPS)+u,lo=u?lag-25:d*FPS*.88-50,hi=u?lag+25:d*FPS*1.12+50;for(let l=Math.round(lo);l<=hi;l+=2){if(x+l+w>F.n)break;let s=0;for(let i=0;i<w;i+=2){const p=(x+i)*12,z=(x+i+l)*12;for(let c=0;c<12;c++)s+=F.A[p+c]*F.A[z+c]}s/=w/2;if(s>b){b=s;bl=l}}lag=bl;q.push(b)}return med(q)}
/* a rough look settles each repeat: heard as such, or by comparing the recording with itself */
function hear(F,bars,u,R,use,spb){const r=rough(F,bars,u.order,{skip:u.skip,spb});if(!r)return null;const at=r.keep.map(i=>u.order[i]);
  return R.map((g,q)=>{if(use[q]!=null)return use[q];const s=u.skip.find(x=>x[2]===q);if(!s)return false;const on=r.keep.includes(s[1]-1);if(g.after!==g.b&&g.v==null)return on;
    const i=at.indexOf(g.a),z=at.findIndex((k,p)=>p>i&&k===g.b);if(i<0||z<0||z+1>=at.length)return on;const d=r.t[z+1]-r.t[i];if(d<6)return on;const v=twice(F,r.t[i],d);if(typeof process!=='undefined'&&process.env.DBG)console.log('repeat',JSON.stringify(g),on,d.toFixed(1),v.toFixed(2));return v>.75?true:v<.55?false:on})}
/* which movements a recording holds: every run of parts that could fit its length is tried. parts = [[first,last]] */
function choose(F,bars,parts,R,say,use){const secs=F.w.reduce((s,v)=>s+v,0)/FPS,all=[],more=[];for(let i=0;i<parts.length;i++)for(let j=i;j<parts.length;j++){const u=unroll(parts[i][0],parts[j][1],R,use),q=u.order.reduce((s,k)=>s+bars[k].len,0),o=u.skip.reduce((s,[a,b])=>s+u.order.slice(a,b).reduce((z,k)=>z+bars[k].len,0),0);const lo=secs/q,hi=secs/Math.max(1,q-o);if(hi<.18)continue;const c={a:parts[i][0],b:parts[j][1],i,j,u};if(lo<2.5)all.push({...c,spb:0});
    if(lo>1)for(const s of[.4,.65,1])if(s<lo*.8)more.push({...c,spb:s})}
  if(all.length===1&&!more.length)return all[0];const k=Math.max(25,Math.ceil(F.n/2000)),N=all.length+more.length;let x=0;const go=L=>{for(const c of L){const r=rough(F,bars,c.u.order,{k,skip:c.u.skip,once:true,spb:c.spb});c.cost=r?r.cost:9;say&&say(++x/N)}return L.sort((p,q)=>p.cost-q.cost)[0]};let c=go(all);
  /* no run of movements fits the whole recording: it may hold other music too, before or after */
  if(!c||c.cost>.42)c=go([...more,...(c?[c]:[])])||c;return c&&{...c,all:[...all,...more].map(c=>[c.i,c.j,c.spb,+(c.cost||0).toFixed(4)])}}
const PAR={lam:45,cap:35,gap:30,wo:.25,fine:10,rad:0};
/* measure by measure. cen = seconds where each is expected, own = null or the second it was set to */
function walk(F,G,L,cen,own,mid,par){const n=L.length,{lam,cap,gap,wo}=par,sk=sums(F.w),dur=L.map((l,i)=>l*mid[i]);
  const rad=par.rad||Math.round(Math.min(12,Math.max(6,3*med(dur)))*10),g2=2*rad+1,c0=cen.map(t=>Math.round(t*10)-rad),INF=1e18,end=Math.floor((F.n-1)/STEP);
  const tl=[],a=Math.log(Math.max(.05,pct(mid,2)/2.2)),z=Math.log(pct(mid,98)*2.6);for(let x=a;x<z;x+=.09)tl.push(x);const T=tl.length,taus=tl.map(Math.exp),turn=tl.map((_,d)=>Math.min(cap,lam*.09*d));
  const how=new Int16Array(n*g2*T),pg=new Int32Array((n+1)*g2).fill(-1),pq=new Int16Array((n+1)*g2),fg=new Int16Array(n*g2*T);/* how: -2 after a pause, else the tempo before; fg: where that measure began */
  let E=new Float64Array(g2*T).fill(INF),Eg=new Int16Array(g2*T),E0=new Float64Array(g2).fill(INF);for(let g=0;g<g2;g++){const t=(c0[0]+g)*STEP;if(t>=0&&t<F.n)E0[g]=t?sk[t-1]:0}
  let fin=INF,fgq=null;
  for(let i=0;i<n;i++){const s0=G.st[i]*FPS,w=(G.st[i+1]-G.st[i])*FPS,K=Math.max(6,Math.min(40,Math.floor(w/4))),pu=dur[i]*FPS,NE=new Float64Array(g2*T).fill(INF),NG=new Int16Array(g2*T),nc=i+1<n?c0[i+1]:0;
    const a0=Math.max(0,c0[i]*STEP),a1=Math.min(F.n,Math.ceil((c0[i]+g2)*STEP+L[i]*taus[T-1]*FPS)+2),wide=a1-a0,C=new Float32Array(Math.max(1,wide*K)).fill(-1);
    const at=(f,k)=>{const q=(f-a0)*K+k;let c=C[q];if(c>=0)return c;const x=f*12,j=Math.min(G.n-1,Math.floor(s0+(k+.5)/K*w)),y=j*12;if(G.mute[j])return C[q]=MUTE;c=1;let o=0;for(let u=0;u<12;u++){c-=F.A[x+u]*G.S[y+u];const r=Math.min(F.O[x+u],2)-Math.min(G.O[y+u],2);o+=r*r}return C[q]=Math.max(0,c+wo*Math.sqrt(o))};
    const early=[];
    for(let g=0;g<g2;g++){const h0=c0[i]+g,t=h0*STEP;if(t<0||t>=F.n)continue;if(own[i]!=null&&h0!==Math.min(end,Math.round(own[i]*10)))continue;
      for(let q=0;q<T;q++){let best=E0[g],bq=-2;for(let p=0;p<T;p++){const e=E[g*T+p];if(e<INF){const c=e+turn[p>q?p-q:q-p];if(c<best){best=c;bq=p}}}if(best>=INF)continue;
        const d=L[i]*taus[q]*FPS;if(d<4||t+d>=F.n+25)continue;let s=0;for(let k=0;k<K;k++)s+=at(Math.min(F.n-1,Math.floor(t+(k+.5)/K*d)),k);const v=best+s/K*(.5*d+.5*pu),x=(i*g2+g)*T+q;how[x]=bq;fg[x]=bq>=0?Eg[g*T+bq]:0;
        const h=Math.floor((t+d)/STEP+.5);
        if(i===n-1){const u=v+sk[F.n-1]-sk[Math.min(F.n-1,h*STEP)];if(u<fin){fin=u;fgq=[g,q]}continue}
        const m=h-nc;if(m<0)early.push([h,v,g,q]);else if(m<g2){const y=m*T+q;if(v<NE[y]){NE[y]=v;NG[y]=g}}}}
    if(i===n-1)break;
    /* a pause before the next measure, however long */
    E0=new Float64Array(g2).fill(INF);let run=INF,rg=0,rq=0;for(const [h,v,g,q] of early){const u=v-sk[Math.min(F.n-1,Math.max(0,h*STEP))];if(u<run){run=u;rg=g;rq=q}}
    for(let m=0;m<g2;m++){const t=(nc+m)*STEP;if(t<0||t>=F.n)continue;if(run<INF){E0[m]=run+sk[t]+gap;pg[(i+1)*g2+m]=rg;pq[(i+1)*g2+m]=rq}for(let q=0;q<T;q++)if(NE[m*T+q]<INF&&NE[m*T+q]-sk[t]<run){run=NE[m*T+q]-sk[t];rg=NG[m*T+q];rq=q}}
    E=NE;Eg=NG}
  if(!fgq)return null;const t=new Array(n),d=new Array(n),pause=new Array(n).fill(false);let [g,q]=fgq;
  for(let i=n-1;i>=0;i--){t[i]=(c0[i]+g)/10;d[i]=L[i]*taus[q];const x=(i*g2+g)*T+q,h=how[x];if(!i)break;if(h===-2){pause[i]=true;const y=i*g2+g;g=pg[y];q=pq[y]}else{g=fg[x];q=h}}
  return{t,d,pause,cost:fin}}
/* the old moment by moment match, held close to t */
function settle(F,G,t,d,own,r,wo){const n=t.length,x=[],y=[];for(let i=0;i<n;i++){x.push(t[i]*FPS,Math.min((t[i]+d[i])*FPS,(i+1<n?t[i+1]*FPS:F.n-1))-.5);y.push(G.st[i]*FPS,G.st[i+1]*FPS-.5)}for(let i=1;i<x.length;i++)x[i]=Math.max(x[i],x[i-1]);
  const a=Math.floor(Math.max(0,x[0]-r)),e=Math.floor(Math.min(F.n,x[x.length-1]+r)),N=e-a,M=G.n,lo=new Int32Array(N),hi=new Int32Array(N);let p=0;
  for(let i=0;i<N;i++){const v=a+i;while(p<x.length-2&&x[p+1]<=v)p++;const u=x[p+1]>x[p]?Math.min(1,Math.max(0,(v-x[p])/(x[p+1]-x[p]))):1,m=y[p]+(y[p+1]-y[p])*u;lo[i]=Math.min(M-1,Math.max(0,Math.trunc(m-r)));hi[i]=Math.min(M,Math.max(1,Math.trunc(m+r+1)))}
  for(let i=N-2;i>=0;i--)lo[i]=Math.min(lo[i],lo[i+1]);lo[0]=0;for(let i=1;i<N;i++){hi[i]=Math.max(hi[i],hi[i-1]);lo[i]=Math.max(lo[i],lo[i-1])}hi[N-1]=M;
  const z=warp(F.A.subarray(a*12,e*12),F.O.subarray(a*12,e*12),G.S,G.O,lo,hi,wo,.15,sums(F.w.subarray(a,e)),{endfree:false,mute:G.mute});if(!z)return t;
  const s=firsts(z.path,t.map((_,i)=>Math.round(G.st[i]*FPS))).map(i=>(i+a)/FPS);return s.map((v,i)=>own[i]!=null?own[i]:v)}
const local=(v,r)=>v.map((_,i)=>med(v.slice(Math.max(0,i-r),i+r+1)));
/* order = places in bars, in the order printed with every repeat written out; skip = [[a,b]] stretches of it that may not be played.
   own = {place in order: seconds} measures that stay where they are. Gives {order, t, odd, cost} */
function follow(F,bars,order,{skip=[],own={},par={},first=null,k=10,spb=0,say=()=>{}}={}){const o={...PAR,...par},fix=Object.keys(own).map(k=>[+k,own[k]]).sort((a,b)=>a[0]-b[0]);
  let r=first?{keep:order.map((_,i)=>i),t:first,cost:0}:rough(F,bars,order,{skip,fix,k,spb});if(!r)return null;say(.4);
  const ord=r.keep.map(i=>order[i]),L=ord.map(k=>bars[k].len),mine=r.keep.map(i=>own[i]??null);let t=r.t.map((v,i)=>mine[i]??v),w=null;const n=ord.length;
  if(n<2)return{order:ord,keep:r.keep,t,odd:[],cost:r.cost};
  for(let pass=0;pass<(o.pass||1);pass++){const s=L.slice(0,-1).map((l,i)=>Math.max(.02,(t[i+1]-t[i])/l)),mid=local([...s,s[s.length-1]],8),spb=med(s),G=render(bars,ord,spb);w=walk(F,G,L,t,mine,mid,o);if(!w)break;t=w.t;say(.4+.4*(pass+1)/(o.pass||1));
    if(pass===(o.pass||1)-1&&o.fine)t=settle(F,G,t,w.d,mine,o.fine,o.wo)}
  for(let i=0;i<n;i++)if(mine[i]!=null)t[i]=mine[i];
  for(let i=1;i<n;i++)if(t[i]<=t[i-1])t[i]=t[i-1]+.02;
  return{order:ord,keep:r.keep,t,d:w&&w.d,pause:w&&w.pause,cost:r.cost,ok:!!w}}
/* measures much longer or shorter than those around them */
function odd(t,L){const d=L.slice(0,-1).map((l,i)=>(t[i+1]-t[i])/l),m=local(d,5);return d.map((v,i)=>v>1.8*m[i]||v<m[i]/1.8)}
/* places worth a look: an uneven measure, or two other ways of listening that put it somewhere else */
function doubts(F,bars,r,own=[],say=()=>{}){const n=r.order.length;if(n<3)return r.order.map(()=>false);const L=r.order.map(k=>bars[k].len),D=[...odd(r.t,L),false],s=L.slice(0,-1).map((l,i)=>Math.max(.02,(r.t[i+1]-r.t[i])/l)),mid=local([...s,s[s.length-1]],8),G=render(bars,r.order,med(s)),V=new Uint8Array(n);
  [{lam:15,cap:15},{wo:1},{wo:.05}].forEach((p,z)=>{const w=walk(F,G,L,r.t,own,mid,{...PAR,rad:40,...p});if(w)for(let i=0;i<n;i++)if(Math.abs(w.t[i]-r.t[i])>.5)V[i]++;say((z+1)/3)});
  return D.map((v,i)=>own[i]==null&&(v||V[i]>1))}
const slice=(F,a,b)=>({n:b-a,A:F.A.subarray(a*12,b*12),O:F.O.subarray(a*12,b*12),w:F.w.subarray(a,b)});
/* one piece of work: j = {M,L,parts,again,use,a,b,own:[[measure,seconds]]} lines up a recording,
   j = {M,L,order,own:{place:seconds},from,to} lines up a stretch again, the seconds in between two measures that stay */
function work(F,j,say=()=>{}){const bars=barsOf(j.M,j.L);
  if(j.order){const a=Math.max(0,Math.floor((j.from||0)*FPS)),b=Math.min(F.n,Math.ceil((j.to??1e9)*FPS));if(b-a<10)return null;const own={};for(const k in j.own)own[k]=Math.max(0,j.own[k]-a/FPS);const X=slice(F,a,b),r=follow(X,bars,j.order,{own,k:4,say:v=>say(v*.6)});if(!r)return null;
    const q=doubts(X,bars,r,j.order.map((_,i)=>own[i]??null),v=>say(.6+.4*v));return{order:r.order,t:r.t.map((v,i)=>j.own[i]??v+a/FPS),q}}
  const c=choose(F,bars,j.a!=null?[[j.a,j.b]]:j.parts,j.again,v=>say(.25*v),j.use);if(!c)return null;let u=c.u;const spb=c.spb;if(typeof process!=='undefined'&&process.env.DBG)console.log(JSON.stringify(c.all),spb);
  if(u.skip.length){const use=hear(F,bars,u,j.again,j.use||[],spb);if(use)u=unroll(c.a,c.b,j.again,use)}say(.35);
  let r=follow(F,bars,u.order,{skip:u.skip,spb,say:v=>say(.35+.35*v)});if(!r)return null;let own=[];
  if(j.own&&j.own.length){own=new Array(r.order.length).fill(null);let last=-1,lt=-1;for(const [k,t] of j.own){let g=-1;r.order.forEach((x,i)=>{if(x===k&&i>last&&t>lt&&(g<0||Math.abs(r.t[i]-t)<Math.abs(r.t[g]-t)))g=i});if(g>=0){own[g]=t;last=g;lt=t}}
    const o={};own.forEach((v,i)=>{if(v!=null)o[i]=v});r=follow(F,bars,r.order,{own:o})||r}
  return{order:r.order,t:r.t,cost:r.cost,q:doubts(F,bars,r,own,v=>say(.7+.3*v)),played:j.again.map((g,q)=>r.order.some((k,i)=>i&&r.order[i-1]===g.after&&k===g.a))}}
/* messages: {op:'open',secs} {op:'sound',at,x} {op:'line',...job} */
function server(post){let S=null,F=null;return m=>{try{
    if(m.op==='open'){S=new Sound(m.secs);F=null;return post({id:m.id,ok:1})}
    if(m.op==='sound'){S.put(m.at,m.x);S.run(false);return post({id:m.id,ok:1})}
    if(m.op==='line'){if(!F){F=feats(S.done());S=null}return post({id:m.id,ok:1,out:work(F,m,v=>post({id:m.id,at:v}))})}}catch(e){post({id:m.id,error:String(e&&e.message||e)})}}}
if(typeof module!=='undefined')module.exports={Sound,feats,render,rough,follow,walk,settle,odd,doubts,work,server,barsOf,again,unroll,choose,PAR,med,pct,FPS,SR};
else if(typeof window==='undefined')self.onmessage=(f=>e=>f(e.data))(server(m=>postMessage(m)));
else window.ScoreFollower={server,again};
})();
