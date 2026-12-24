/* Score Annotator: basic notation editor for analysis figures.
   Renders with VexFlow 4 (global Vex). Keyboard entry modelled on Dorico. */
(function(){
const VF=()=>window.Vex&&window.Vex.Flow;
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const clone=o=>JSON.parse(JSON.stringify(o));
const LET='cdefgab',SEMI=[0,2,4,5,7,9,11],SHARPS='fcgdaeb',FLATS='beadgcf';
const KEYS=[['C',0,'C major'],['G',1,'G major'],['D',2,'D major'],['A',3,'A major'],['E',4,'E major'],['B',5,'B major'],['F#',6,'F♯ major'],['C#',7,'C♯ major'],['F',-1,'F major'],['Bb',-2,'B♭ major'],['Eb',-3,'E♭ major'],['Ab',-4,'A♭ major'],['Db',-5,'D♭ major'],['Gb',-6,'G♭ major'],['Cb',-7,'C♭ major'],
 ['Am',0,'A minor'],['Em',1,'E minor'],['Bm',2,'B minor'],['F#m',3,'F♯ minor'],['C#m',4,'C♯ minor'],['G#m',5,'G♯ minor'],['D#m',6,'D♯ minor'],['Dm',-1,'D minor'],['Gm',-2,'G minor'],['Cm',-3,'C minor'],['Fm',-4,'F minor'],['Bbm',-5,'B♭ minor'],['Ebm',-6,'E♭ minor']];
const TIMES=['4/4','3/4','2/4','2/2','6/8','3/8','9/8','12/8','5/4','6/4'];
const DURS={'w':4,'h':2,'q':1,'8':.5,'16':.25,'32':.125};
const DKEY={'7':'w','6':'h','5':'q','4':'8','3':'16','2':'32'};
const DNAME={'w':'Whole','h':'Half','q':'Quarter','8':'Eighth','16':'16th','32':'32nd'};
const fifthsOf=k=>(KEYS.find(x=>x[0]===k)||KEYS[0])[1];
function defAcc(l,f){if(f>0&&SHARPS.slice(0,f).includes(l))return'#';if(f<0&&FLATS.slice(0,-f).includes(l))return'b';return''}
function pk(k){const m=k.match(/^([a-g])(##|bb|#|b|n)?\/(-?\d)$/);return m?{l:m[1],a:m[2]==='n'?'':(m[2]||''),o:+m[3]}:{l:'c',a:'',o:4}}
const mk=p=>p.l+p.a+'/'+p.o;
const dia=p=>p.o*7+LET.indexOf(p.l);
const fromDia=(d,f)=>{const o=Math.floor(d/7),l=LET[((d%7)+7)%7];return{l,a:defAcc(l,f),o}};
const midi=p=>12*(p.o+1)+SEMI[LET.indexOf(p.l)]+({'#':1,'b':-1,'##':2,'bb':-2}[p.a]||0);
const qlen=e=>DURS[e.d]*(e.dot?1.5:1)*(e.tp?e.tp[1]/e.tp[0]:1);
const blen=e=>DURS[e.d]*(e.dot?1.5:1);
const CLEFS={treble:{top:38,rest:'b/4',sign:'G',line:2},bass:{top:26,rest:'d/3',sign:'F',line:4},alto:{top:32,rest:'c/4',sign:'C',line:3},tenor:{top:30,rest:'a/3',sign:'C',line:4}};
const clefOf=st=>CLEFS[st.clef]||CLEFS.treble;
const ARTS={'a>':'accent','a.':'staccato','a^':'strong-accent','a-':'tenuto'};
const DYNG={pppp:.12,ppp:.18,pp:.25,p:.35,mp:.45,mf:.55,f:.68,ff:.8,fff:.9,ffff:1};
const DYNX=['sfz','sffz','sf','fz','rfz','fp','sfp','rf'];
/* tuplet groups: consecutive events sharing tg, chunked every n units; returns [{lo,hi,tp}] */
function tupGroups(ns){const out=[];let g=null,acc=0;
  ns.forEach((e,i)=>{if(!e.tp){g=null;return}
    const full=e.tp[0]*DURS[e.tu||e.d];
    if(!g||g.tg!==e.tg||acc>=full-1e-6){g={lo:i,hi:i,tp:e.tp,tg:e.tg};out.push(g);acc=0}
    g.hi=i;acc+=blen(e)});
  return out}
/* playback level per event from dynamics + accents */
function levels(st){let lv=.55;return st.notes.map(e=>{if(e.dyn&&DYNG[e.dyn]!=null)lv=DYNG[e.dyn];let v=lv/.55;
  if(e.dyn&&DYNX.includes(e.dyn))v*=1.5;const a=e.art||[];if(a.includes('a>'))v*=1.3;if(a.includes('a^'))v*=1.45;return Math.min(1.8,v)})}
const sortKeys=keys=>keys.slice().sort((a,b)=>midi(pk(a))-midi(pk(b)));

function newFigure(name,layout,key,time){
  return{id:'f_'+Math.random().toString(36).slice(2,9)+Date.now().toString(36).slice(-4),type:'fig',name:name||'Figure',key:key||'C',time:time||'4/4',tempo:72,
    staves:layout==='grand'?[{clef:'treble',notes:[]},{clef:'bass',notes:[]}]:[{clef:layout==='bass'?'bass':'treble',notes:[]}]};
}
function tsAt(fig,k){let t=fig.time;const c=fig.tsc||{};for(const kk of Object.keys(c).map(Number).sort((a,b)=>a-b))if(kk<=k)t=c[kk];return t}
function keyAt(fig,k){let t=fig.key;const c=fig.ksc||{};for(const kk of Object.keys(c).map(Number).sort((a,b)=>a-b))if(kk<=k)t=c[kk];return t}
function cleanChanges(F,prop,baseOf){const c=F[prop]||{};for(const kk of Object.keys(c).map(Number).sort((a,b)=>a-b)){const v=c[kk];delete c[kk];if(baseOf(F,kk)!==v)c[kk]=v}if(!Object.keys(c).length)delete F[prop]}
function measureLen(fig,k=0){const [n,d]=tsAt(fig,k).split('/').map(Number);return n*4/d}
const RV=[['w',0,4],['h',1,3],['h',0,2],['q',1,1.5],['q',0,1],['8',1,.75],['8',0,.5],['16',1,.375],['16',0,.25],['32',0,.125]];
function restsFor(q){const out=[];for(const [d,dot,v] of RV)while(q>=v-1e-6){out.push({k:[],d,dot,r:true});q-=v}return out}
/* after changing the length of event j by delta quarters, take it out of following rests (delta>0) or pad with rests (delta<0) */
function fitRests(F,s,j,delta){const ns=F.staves[s].notes;
  if(delta<-1e-6){ns.splice(j+1,0,...restsFor(-delta));return}
  while(delta>1e-6&&ns[j+1]&&ns[j+1].r){const q=qlen(ns[j+1]);if(q<=delta+1e-6){ns.splice(j+1,1);delta-=q}else{ns.splice(j+1,1,...restsFor(q-delta));delta=0}}}
/* overwrite (default input): the new material replaces whatever follows, notes included; insert mode pushes it later */
function consume(ns,j,delta){while(delta>1e-6&&ns[j+1]){const x=ns[j+1],q=qlen(x);ns.splice(j+1,1);
  if(q>delta+1e-6){const f=x.tp?x.tp[0]/x.tp[1]:1;ns.splice(j+1,0,...restsFor((q-delta)*f).map(r=>x.tp?Object.assign(r,{tp:x.tp,tg:x.tg,tu:x.tu}):r));delta=0}else delta-=q}}
function fitIn(F,s,j,delta){if(E&&E.ins)return;consume(F.staves[s].notes,j,delta)}
/* split a staff's events into measures; returns array of arrays of {e,i,t} (t = start time in quarters) */
function measures(fig,staff){
  let L=measureLen(fig,0);const out=[[]];let acc=0,t=0;const nx=()=>{out.push([]);acc=0;L=measureLen(fig,out.length-1)};
  staff.notes.forEach((e,i)=>{const q=qlen(e);if(acc>0&&acc+q>L+1e-6)nx();
    out[out.length-1].push({e,i,t});acc+=q;t+=q;if(acc>=L-1e-6)nx()});
  if(out.length>1&&!out[out.length-1].length)out.pop();
  return out;
}

/* ---------- audio ---------- */
let AC=null,playing=null;
function ac(){if(!AC){const C=window.AudioContext||window.webkitAudioContext;if(!C)return null;AC=new C()}if(AC.state==='suspended')AC.resume();return AC}
const NAMES=['C','Db','D','Eb','E','F','Gb','G','Ab','A','Bb','B'];
let fontP=null;const bufs={},bufP={};
function loadFont(){if(fontP)return fontP;fontP=new Promise(res=>{if(window.MIDI&&MIDI.Soundfont&&MIDI.Soundfont.acoustic_grand_piano)return res(true);
  const sc=document.createElement('script');sc.src='piano.js';sc.onload=()=>res(!!(window.MIDI&&MIDI.Soundfont&&MIDI.Soundfont.acoustic_grand_piano));sc.onerror=()=>res(false);document.head.appendChild(sc)});return fontP}
function getBuf(ctx,m){
  if(bufs[m])return Promise.resolve(bufs[m]);if(bufP[m])return bufP[m];
  const f=window.MIDI&&MIDI.Soundfont&&MIDI.Soundfont.acoustic_grand_piano;const name=NAMES[m%12]+(Math.floor(m/12)-1);
  if(!f||!f[name])return Promise.resolve(null);
  const b64=f[name].split(',')[1];const bin=atob(b64);const u=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)u[i]=bin.charCodeAt(i);
  bufP[m]=new Promise(res=>{try{ctx.decodeAudioData(u.buffer,b=>{bufs[m]=b;res(b)},()=>res(null))}catch(e){res(null)}});return bufP[m];
}
function sampleNote(ctx,out,buf,t0,dur,v=1){
  const src=ctx.createBufferSource();src.buffer=buf;const g=ctx.createGain();
  const off=t0+Math.max(dur,.12);g.gain.setValueAtTime(.9*v,t0);g.gain.setValueAtTime(.9*v,off);g.gain.exponentialRampToValueAtTime(.001,off+.35);
  src.connect(g);g.connect(out);src.start(t0);src.stop(off+.4);
}
async function playNotes(ctx,out,list){ // list: [{m,t,d}] with absolute times
  const ok=await loadFont();
  if(ok){const ms=[...new Set(list.map(x=>x.m))];await Promise.all(ms.map(m=>getBuf(ctx,m)))}
  const now=ctx.currentTime+.05;
  for(const x of list){const b=ok&&bufs[x.m];if(b)sampleNote(ctx,out,b,now+x.t,x.d,x.v||1);else pianoNote(ctx,out,x.m,now+x.t,x.d,x.v||1)}
  return now;
}
function pianoNote(ctx,out,m,t0,dur,v=1){
  const f=440*Math.pow(2,(m-69)/12),g=ctx.createGain(),o1=ctx.createOscillator(),o2=ctx.createOscillator(),g2=ctx.createGain(),lp=ctx.createBiquadFilter();
  o1.type='triangle';o2.type='sine';o1.frequency.value=f;o2.frequency.value=f*2;g2.gain.value=.25;
  lp.type='lowpass';lp.frequency.setValueAtTime(Math.min(9000,f*8),t0);lp.frequency.exponentialRampToValueAtTime(Math.max(300,f*2),t0+1.2);
  const len=Math.min(Math.max(dur,.25)+.5,3);
  g.gain.setValueAtTime(0,t0);g.gain.linearRampToValueAtTime(.5*v,t0+.008);g.gain.exponentialRampToValueAtTime(.18*v,t0+.25);g.gain.exponentialRampToValueAtTime(.0008,t0+len);
  o1.connect(lp);o2.connect(g2);g2.connect(lp);lp.connect(g);g.connect(out);
  o1.start(t0);o2.start(t0);o1.stop(t0+len+.05);o2.stop(t0+len+.05);
}

/* ---------- MusicXML ---------- */
const TYPE={'w':'whole','h':'half','q':'quarter','8':'eighth','16':'16th','32':'32nd'};
const HKIND=[[/^(maj7|M7|Δ7|Δ|ma7)$/,'major-seventh'],[/^(m7b5|ø7?|min7b5|-7b5)$/,'half-diminished'],[/^(dim7|°7|o7)$/,'diminished-seventh'],[/^(dim|°|o)$/,'diminished'],[/^(m7|min7|-7)$/,'minor-seventh'],[/^(mM7|m\(maj7\)|-maj7)$/,'major-minor'],[/^(m6|min6|-6)$/,'minor-sixth'],[/^(m9|min9|-9)$/,'minor-ninth'],[/^(m|min|-)$/,'minor'],[/^(aug|\+)$/,'augmented'],[/^7$/,'dominant'],[/^9$/,'dominant-ninth'],[/^11$/,'dominant-11th'],[/^13$/,'dominant-13th'],[/^(maj9|M9|Δ9)$/,'major-ninth'],[/^6$/,'major-sixth'],[/^sus4?$/,'suspended-fourth'],[/^sus2$/,'suspended-second'],[/^7sus4?$/,'suspended-fourth'],[/^(5)$/,'power'],[/^(maj|M|)$/,'major']];
function harmonyXML(ch,stf){const m=String(ch).trim().match(/^([A-Ga-g])([#b♯♭]?)(.*?)(?:\/([A-Ga-g])([#b♯♭]?))?$/);
  const alt=a=>({'#':1,'♯':1,'b':-1,'♭':-1}[a]||0);
  if(!m)return null;const kind=(HKIND.find(([re])=>re.test(m[3]))||[0,null])[1];if(!kind)return null;
  return `<harmony><root><root-step>${m[1].toUpperCase()}</root-step>${alt(m[2])?`<root-alter>${alt(m[2])}</root-alter>`:''}</root><kind text="${esc(m[3])}">${kind}</kind>${m[4]?`<bass><bass-step>${m[4].toUpperCase()}</bass-step>${alt(m[5])?`<bass-alter>${alt(m[5])}</bass-alter>`:''}</bass>`:''}${stf}</harmony>`}
function toMusicXML(fig){
  const DIV=1680,ms=fig.staves.map(s=>measures(fig,s)),N=Math.max(1,...ms.map(m=>m.length));
  const [bn,bd]=fig.time.split('/');const fifths=fifthsOf(fig.key),mode=/m$/.test(fig.key)?'minor':'major';
  let x=`<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE score-partwise PUBLIC "-//Recordare//DTD MusicXML 4.0 Partwise//EN" "http://www.musicxml.org/dtds/partwise.dtd">\n<score-partwise version="4.0"><work><work-title>${esc(fig.name)}</work-title></work><part-list><score-part id="P1"><part-name>Piano</part-name></score-part></part-list><part id="P1">`;
  for(let k=0;k<N;k++){
    x+=`<measure number="${k+1}">`;const L=measureLen(fig,k);
    {const kc=k>0&&keyAt(fig,k)!==keyAt(fig,k-1),tc=k>0&&tsAt(fig,k)!==tsAt(fig,k-1);
     if(kc||tc){const [tn,td]=tsAt(fig,k).split('/');const kk=keyAt(fig,k);x+=`<attributes>${kc?`<key><fifths>${fifthsOf(kk)}</fifths><mode>${/m$/.test(kk)?'minor':'major'}</mode></key>`:''}${tc?`<time><beats>${tn}</beats><beat-type>${td}</beat-type></time>`:''}</attributes>`}}
    if(k===0){x+=`<attributes><divisions>${DIV}</divisions><key><fifths>${fifths}</fifths><mode>${mode}</mode></key><time><beats>${bn}</beats><beat-type>${bd}</beat-type></time>${fig.staves.length>1?`<staves>${fig.staves.length}</staves>`:''}${fig.staves.map((s,i)=>`<clef${fig.staves.length>1?` number="${i+1}"`:''}><sign>${clefOf(s).sign}</sign><line>${clefOf(s).line}</line></clef>`).join('')}</attributes>`;
      if(fig.tempoTxt)x+=`<direction placement="above"><direction-type><words font-weight="bold">${esc(fig.tempoTxt)}</words></direction-type></direction>`;
      x+=`<direction placement="above"><direction-type><metronome><beat-unit>quarter</beat-unit><per-minute>${fig.tempo||72}</per-minute></metronome></direction-type><sound tempo="${fig.tempo||72}"/></direction>`}
    fig.staves.forEach((s,si)=>{
      if(si>0)x+=`<backup><duration>${Math.round(L*DIV)}</duration></backup>`;
      const evs=(ms[si][k]||[]);let used=0;
      const stf=fig.staves.length>1?`<staff>${si+1}</staff>`:'';
      if(!evs.length){x+=`<note><rest measure="yes"/><duration>${Math.round(L*DIV)}</duration><voice>${si+1}</voice>${stf}</note>`;return}
      const tg=tupGroups(s.notes);
      for(const {e,i} of evs){const dur=Math.round(qlen(e)*DIV);used+=dur;
        const tail=`<duration>${dur}</duration>`;
        if(e.ch){const h=harmonyXML(e.ch,stf);x+=h||`<direction placement="above"><direction-type><words>${esc(e.ch)}</words></direction-type>${stf}</direction>`}
        if(e.ta)x+=`<direction placement="above"><direction-type><words>${esc(e.ta)}</words></direction-type>${stf}</direction>`;
        if(e.dyn)x+=`<direction placement="below"><direction-type><dynamics>${/^[a-z]+$/.test(e.dyn)&&(DYNG[e.dyn]!=null||DYNX.includes(e.dyn))?`<${e.dyn}/>`:`<other-dynamics>${esc(e.dyn)}</other-dynamics>`}</dynamics></direction-type>${stf}</direction>`;
        const g=e.tp&&tg.find(g=>i>=g.lo&&i<=g.hi);
        const tm=e.tp?`<time-modification><actual-notes>${e.tp[0]}</actual-notes><normal-notes>${e.tp[1]}</normal-notes></time-modification>`:'';
        const tn=g?(g.lo===i?'<tuplet type="start" bracket="yes"/>':'')+(g.hi===i?'<tuplet type="stop"/>':''):'';
        if(e.r){x+=`<note><rest/>${tail}<voice>${si+1}</voice><type>${TYPE[e.d]}</type>${e.dot?'<dot/>':''}${tm}${stf}${tn?`<notations>${tn}</notations>`:''}</note>`;continue}
        const arts=(e.art||[]).filter(a=>ARTS[a]).map(a=>a==='a^'?'<strong-accent type="up"/>':`<${ARTS[a]}/>`).join('');
        sortKeys(e.k).forEach((kk,j)=>{const p=pk(kk);const alt={'#':1,'b':-1,'##':2,'bb':-2}[p.a]||0;
          const nt=(e.tieIn?'<tied type="stop"/>':'')+(e.tie?'<tied type="start"/>':'')+(j===0?(e.slE?'<slur type="stop" number="1"/>':'')+(e.slS?'<slur type="start" number="1"/>':'')+tn+(arts?`<articulations>${arts}</articulations>`:''):'');
          x+=`<note>${j?'<chord/>':''}<pitch><step>${p.l.toUpperCase()}</step>${alt?`<alter>${alt}</alter>`:''}<octave>${p.o}</octave></pitch>${tail}${e.tie?'<tie type="start"/>':''}${e.tieIn?'<tie type="stop"/>':''}<voice>${si+1}</voice><type>${TYPE[e.d]}</type>${e.dot?'<dot/>':''}${tm}${stf}${nt?`<notations>${nt}</notations>`:''}${(j===0&&e.txt)?`<lyric placement="below"><text>${esc(e.txt)}</text></lyric>`:''}</note>`})}
      const rest=Math.round(L*DIV)-used;if(rest>0)x+=`<forward><duration>${rest}</duration></forward>`;
    });
    x+=`</measure>`;
  }
  return x+`</part></score-partwise>`;
}
function markTieIns(fig){for(const s of fig.staves)s.notes.forEach((e,i)=>{const p=s.notes[i-1];if(p&&p.tie&&!p.r&&!e.r)e.tieIn=true;else delete e.tieIn})}

/* ---------- MIDI ---------- */
function toMIDI(fig){
  const TPQ=480,ev=[];
  fig.staves.forEach(s=>{let t=0;const lv=levels(s);s.notes.forEach((e,i)=>{const q=qlen(e);
    if(!e.r&&!(s.notes[i-1]&&s.notes[i-1].tie)){let len=q,j=i;while(s.notes[j]&&s.notes[j].tie&&s.notes[j+1]&&!s.notes[j+1].r){len+=qlen(s.notes[j+1]);j++}
      if((e.art||[]).includes('a.'))len=q*.5;const vel=Math.max(10,Math.min(127,Math.round(72*lv[i])));
      for(const kk of e.k){const m=midi(pk(kk));ev.push([Math.round(t*TPQ),0x90,m,vel]);ev.push([Math.round((t+len)*TPQ)-1,0x80,m,0])}}
    t+=q})});
  ev.sort((a,b)=>a[0]-b[0]||a[1]-b[1]);
  const vlq=n=>{const b=[n&0x7f];while(n>>=7)b.unshift((n&0x7f)|0x80);return b};
  const tempo=Math.round(60000000/(fig.tempo||72));
  let trk=[0,0xff,0x51,3,(tempo>>16)&255,(tempo>>8)&255,tempo&255];
  let last=0;for(const [t,st,m,v] of ev){trk.push(...vlq(Math.max(0,t-last)),st,m,v);last=Math.max(last,t)}
  trk.push(0,0xff,0x2f,0);
  const len=trk.length;
  return new Uint8Array([0x4d,0x54,0x68,0x64,0,0,0,6,0,0,0,1,(TPQ>>8)&255,TPQ&255,0x4d,0x54,0x72,0x6b,(len>>>24)&255,(len>>16)&255,(len>>8)&255,len&255,...trk]);
}

/* ---------- editor ---------- */
let E=null;
let NCLIP=(()=>{try{return JSON.parse(localStorage.getItem('sa_nclip')||'null')}catch(e){return null}})();
function selRange(){const a=E.anchor??E.sel.i;return[Math.max(0,Math.min(a,E.sel.i)),Math.max(a,E.sel.i)]}
function copyNotes(cut){const [lo,hi]=selRange();const ns=E.fig.staves[E.sel.s].notes;if(E.sel.i<0||!ns[lo])return;
  NCLIP=JSON.parse(JSON.stringify(ns.slice(lo,hi+1)));try{localStorage.setItem('sa_nclip',JSON.stringify(NCLIP))}catch(e){}
  if(cut){change(F=>{for(let j=lo;j<=hi;j++){const e=F.staves[E.sel.s].notes[j];e.k=[];e.r=true;delete e.tie;delete e.txt}});E.anchor=null;render()}
  else E.opts.flash&&E.opts.flash(hi>lo?`Copied ${hi-lo+1} notes`:'Copied')}
function pasteNotes(){if(!NCLIP||!NCLIP.length)return;const {s,i}=E.sel;const blk=JSON.parse(JSON.stringify(NCLIP));const q=blk.reduce((a,e)=>a+qlen(e),0);
  change(F=>{F.staves[s].notes.splice(i+1,0,...blk);fitIn(F,s,i+blk.length,q)});E.anchor=i+1;E.sel={s,i:i+blk.length,k:null};render()}
const HELP=[['N / Esc','Note input on / off'],['Click (input on)','Place a note at that pitch'],['A to G','Enter a note (nearest octave)'],['2 3 4 5 6 7','32nd, 16th, eighth, quarter, half, whole'],['.','Dotted'],['0  -  =','Sharp, flat, natural'],[',','Rest'],['Space','Advance the caret (adds a rest at the end)'],['Q','Chord input: letters stack until Space'],['Alt + Shift + A to G','Add that note to the chord'],['Alt + 2 to 8','Add an interval above'],['Alt + Shift + 2 to 8','Add an interval below'],['I','Insert (pushes music later) / overwrite'],[';','Tuplet (type 3, 3:2, 5:4…)'],[':','End the tuplet'],['T','Tie'],['S / Shift + S','Slur start (or over a selection) / end'],['[  ]','Accent, staccato'],["'  \\",'Marcato, tenuto'],['Shift + D','Dynamic (p, mf, sfz…)'],['Shift + X','Text above'],['Shift + Q','Chord symbol (Cm7, F/A…)'],['Shift + L','Text below (numerals, labels)'],['Shift + K','Key (G, Bb, f# = minor)'],['Shift + M','Time signature (3/4, 6/8, C)'],['Shift + T','Tempo (Allegro 132)'],['Shift + C','Clef (treble, bass, alto, tenor)'],['R','Repeat the selection'],['↑ ↓','Move a step'],['Ctrl/Cmd + ↑ ↓','Move an octave'],['← →','Previous / next'],['Shift + ← →','Select several notes'],['Ctrl/Cmd + A','Select the whole staff'],['Tab','Switch staff'],['Ctrl/Cmd + C  X  V','Copy, cut, paste'],['Backspace','Delete (leaves a rest)'],['Ctrl/Cmd + Backspace','Delete and close the gap'],['Alt + ↑ ↓','Select a note inside a chord'],['P','Play from the selection'],['Ctrl/Cmd + Z','Undo']];

function open(host,fig,opts){
  close();
  E={host,fig,opts,sel:{s:0,i:fig.staves[0].notes.length-1,k:null},mode:'write',dur:'q',dot:0,ins:false,chord:false,chordNew:true,tup:null,pop:null,undo:[],redo:[],boxes:[],geo:[],ids:{}};loadFont();
  host.innerHTML=`<div class="nbar">
   <div class="ngrp nmode"><button data-mode="write" title="Write mode (N)">Write</button><button data-mode="select" title="Select mode (Esc)">Select</button></div>
   <div class="ngrp" id="ndur">${['32','16','8','q','h','w'].map(d=>`<button data-d="${d}" title="${DNAME[d]} (${Object.keys(DKEY).find(k=>DKEY[k]===d)})">${{'32':'𝅘𝅥𝅰','16':'𝅘𝅥𝅯','8':'♪','q':'♩','h':'𝅗𝅥','w':'𝅝'}[d]}<small>${Object.keys(DKEY).find(k=>DKEY[k]===d)}</small></button>`).join('')}<button data-dot title="Dotted (.)">·<small>.</small></button></div>
   <div class="ngrp"><button data-acc="#" title="Sharp (0)">♯</button><button data-acc="b" title="Flat (-)">♭</button><button data-acc="" title="Natural (=)">♮</button><button data-rest title="Rest (,)">Rest</button><button data-tie title="Tie (T)">Tie</button><button data-slur title="Slur: start (S) or over a selection; end with Shift+S">⌒</button></div>
   <div class="ngrp"><button data-chord title="Chord input: letters stack into one chord until Space (Q)">Chord<small>Q</small></button><button data-ins title="Insert: new notes push the music later instead of overwriting (I)">Ins<small>I</small></button><button data-tup title="Tuplet: type 3 or 5:4, then enter notes; end with : (;)">3:2<small>;</small></button></div>
   <div class="ngrp"><button data-art="a>" title="Accent ([)">&gt;</button><button data-art="a." title="Staccato (])">·</button><button data-art="a-" title="Tenuto (\\)">–</button><button data-art="a^" title="Marcato (')">^</button><button data-pop="D" title="Dynamic: p, mf, sfz… (Shift+D)"><i>mf</i></button><button data-pop="X" title="Text above (Shift+X)">Abc</button><button data-pop="Q" title="Chord symbol: Cm7, F/A… (Shift+Q)">C7</button><button data-pop="L" title="Text below: numerals, labels (Shift+L)">Text</button></div>
   <span class="nstat"></span>
   <div class="ngrp"><button data-play class="pri" title="Play or stop (P)">▶ Play</button><label class="small">Tempo <input type="number" id="ntempo" min="30" max="240" value="${fig.tempo||72}"></label></div>
   <div class="ngrp"><label class="small">Key <select id="nkey">${KEYS.map(k=>`<option value="${k[0]}">${k[2]}</option>`).join('')}</select></label><label class="small" id="ntimel">Time <select id="ntime">${TIMES.map(t=>`<option>${t}</option>`).join('')}</select></label></div>
   <div class="ngrp"><button data-set>Setup</button><button data-xml title="MusicXML for Dorico, Sibelius, MuseScore">MusicXML</button><button data-midi>MIDI</button><button data-help>Keys</button></div>
  </div>
  <div class="nhelp" hidden>${HELP.map(([k,v])=>`<div><kbd>${esc(k)}</kbd><span>${esc(v)}</span></div>`).join('')}<p class="small mute">Piano: FluidR3 GM soundfont, CC BY 3.0.</p></div>
  <div class="npaper"><h2 class="ntitle"></h2><div class="nscore" tabindex="0" aria-label="Notation"></div></div>`;
  host.querySelector('.nbar').addEventListener('click',barClick);
  host.querySelector('#nkey').addEventListener('change',e=>{setKeyAt(e.target.value);host.querySelector('.nscore').focus()});
  host.querySelector('#ntime').addEventListener('change',e=>{setTimeAt(e.target.value);host.querySelector('.nscore').focus()});
  host.querySelector('#ntempo').addEventListener('change',e=>{const v=Math.max(30,Math.min(240,+e.target.value||72));change(f=>f.tempo=v,false)});
  const sc=host.querySelector('.nscore');sc.addEventListener('pointerdown',scoreClick);sc.addEventListener('pointermove',hover);sc.addEventListener('pointerleave',()=>{const g=sc.querySelector('.nghost');if(g)g.remove()});
  document.addEventListener('keydown',keydown,true);
  E.ro=new ResizeObserver(()=>render());E.ro.observe(host);
  render();setTimeout(()=>host.querySelector('.nscore').focus(),50);
}
function close(){if(!E)return;stop();closePop(false);document.removeEventListener('keydown',keydown,true);E.ro&&E.ro.disconnect();E.host.innerHTML='';E=null}
function change(fn,snap=true){if(snap){E.undo.push(clone(E.fig));if(E.undo.length>200)E.undo.shift();E.redo=[]}fn(E.fig);markTieIns(E.fig);E.opts.onChange&&E.opts.onChange(E.fig);render()}
function undo(back){const from=back?E.undo:E.redo,to=back?E.redo:E.undo;const st=from.pop();if(!st)return;to.push(clone(E.fig));
  for(const k of Object.keys(E.fig))delete E.fig[k];Object.assign(E.fig,st);const s=E.fig.staves[E.sel.s]?E.sel.s:0;E.sel={s,i:Math.min(E.sel.i,E.fig.staves[s].notes.length-1)};E.opts.onChange&&E.opts.onChange(E.fig);render()}
const cur=()=>E.fig.staves[E.sel.s].notes[E.sel.i];
const selKeys=e=>{const ks=sortKeys(e.k);return E.sel.k!=null&&ks[E.sel.k]?[ks[E.sel.k]]:ks};
function setMode(m){E.mode=m;if(m==='write'){E.sel.k=null}else E.tup=null;E.chordNew=true;render()}
function setKeyAt(v){const k=selMeasure();change(F=>{if(k===0)F.key=v;else{F.ksc=F.ksc||{};F.ksc[k]=v}cleanChanges(F,'ksc',(G,kk)=>keyAt(G,kk))})}
function setTimeAt(v){const k=selMeasure();change(F=>{if(k===0)F.time=v;else{F.tsc=F.tsc||{};F.tsc[k]=v}cleanChanges(F,'tsc',(G,kk)=>tsAt(G,kk))})}
const range=()=>E.anchor!=null&&E.anchor!==E.sel.i?selRange():(E.sel.i>=0?[E.sel.i,E.sel.i]:null);
/* ---------- popovers (Dorico-style: Shift+letter, type, Enter) ---------- */
function closePop(focus=true){if(E&&E.pop){const d=E.pop;E.pop=null;d.remove();if(focus){const sc=E.host.querySelector('.nscore');sc&&sc.focus()}}}
function popover(label,val,cb){closePop(false);const paper=E.host.querySelector('.npaper'),svg=E.host.querySelector('.nscore svg');if(!paper)return;
  const b=E.boxes.find(b=>b.s===E.sel.s&&b.i===E.sel.i);const pr=paper.getBoundingClientRect(),sr=svg?svg.getBoundingClientRect():pr;
  const x=(b?b.x:((E.geo[0]&&E.geo[0].x0)||0)+60)+sr.left-pr.left,y=(b?b.y-40:sr.top-pr.top+10)+(b?sr.top-pr.top:0);
  const d=document.createElement('div');d.className='npop';d.style.left=Math.max(0,x)+'px';d.style.top=Math.max(0,y)+'px';
  d.innerHTML=`<span>${esc(label)}</span><input value="${esc(val||'')}" spellcheck="false" autocomplete="off" autocapitalize="off">`;
  paper.appendChild(d);E.pop=d;const inp=d.querySelector('input');inp.focus();inp.select();
  inp.addEventListener('keydown',ev=>{ev.stopPropagation();if(ev.key==='Enter'){ev.preventDefault();const v=inp.value.trim();closePop();cb(v)}else if(ev.key==='Escape'){ev.preventDefault();closePop()}});
  inp.addEventListener('blur',()=>setTimeout(()=>{if(E&&E.pop===d)closePop(false)},120))}
function parseKey(v){const m=v.replace(/♯/g,'#').replace(/♭/g,'b').trim().match(/^([a-gA-G])\s*(#|b|sharp|flat)?\s*(minor|min|m|major|maj|M)?$/);if(!m)return null;
  const acc=m[2]==='sharp'?'#':m[2]==='flat'?'b':(m[2]||'');const minor=m[3]?/^m(in|inor)?$/.test(m[3])&&m[3]!=='M':m[1]===m[1].toLowerCase();
  const name=m[1].toUpperCase()+acc+(minor?'m':'');return KEYS.find(k=>k[0]===name)?name:null}
function parseTime(v){v=v.trim().toLowerCase();if(v==='c')return'4/4';if(v==='cut'||v==='¢')return'2/2';const m=v.match(/^(\d{1,2})\s*\/\s*(1|2|4|8|16|32)$/);return m&&+m[1]>0?m[1]+'/'+m[2]:null}
function parseTup(v){const m=String(v).trim().match(/^(\d{1,2})(?:\s*:\s*(\d{1,2}))?$/);if(!m)return null;const n=+m[1];if(n<2)return null;let of=m[2]?+m[2]:1;if(!m[2])while(of*2<n)of*=2;return[n,of]}
const curNote=()=>{const e=cur();return e?e:null};
function setEv(prop,v){const r=range();if(!r)return;change(F=>{const x=F.staves[E.sel.s].notes[r[0]];if(v)x[prop]=v;else delete x[prop]})}
function pop(kind){const e=curNote(),f=E.fig;
  if(kind==='K')return popover('Key',keyAt(f,selMeasure()),v=>{if(!v)return;const k=parseKey(v);if(k)setKeyAt(k);else flash('Key not recognized')});
  if(kind==='M')return popover('Time',tsAt(f,selMeasure()),v=>{if(!v)return;const t=parseTime(v);if(t)setTimeAt(t);else flash('Time signature not recognized')});
  if(kind==='T')return popover('Tempo',(f.tempoTxt?f.tempoTxt+' ':'')+(f.tempo||72),v=>{const m=v.match(/^(.*?)\s*(?:[q♩]\s*=\s*)?(\d{2,3})\s*$/);const txt=(m?m[1]:v).replace(/[=\s]+$/,'').trim();
    change(F=>{if(m)F.tempo=Math.max(30,Math.min(240,+m[2]));if(txt)F.tempoTxt=txt;else delete F.tempoTxt;F.tempoMark=!!v})});
  if(kind==='C')return popover('Clef',f.staves[E.sel.s].clef,v=>{const c={g:'treble',treble:'treble',f:'bass',bass:'bass',alto:'alto',c:'alto',tenor:'tenor'}[v.toLowerCase()];if(c)change(F=>{F.staves[E.sel.s].clef=c});else if(v)flash('Clef not recognized')});
  if(kind==='Tup')return popover('Tuplet',E.tup?E.tup.n+':'+E.tup.of:'3',v=>{const t=parseTup(v||'3');if(!t){flash('Tuplet not recognized');return}startTuplet(t)});
  if(!e)return;
  if(kind==='D')return popover('Dynamic',e.dyn,v=>{v=v.toLowerCase().replace(/\s+/g,'');if(v&&DYNG[v]==null&&!DYNX.includes(v)){flash('Dynamic not recognized');return}setEv('dyn',v)});
  if(kind==='X')return popover('Text above',e.ta,v=>setEv('ta',v));
  if(kind==='Q')return popover('Chord symbol',e.ch,v=>setEv('ch',v));
  if(kind==='L')return popover('Text below',e.txt,v=>setEv('txt',v));
}
function flash(m){E.opts.flash&&E.opts.flash(m)}
function startTuplet([n,of]){const r=E.anchor!=null&&E.anchor!==E.sel.i?selRange():null;
  if(r||E.mode==='select'){const [lo,hi]=r||[E.sel.i,E.sel.i];if(lo<0)return;const id='t'+Date.now().toString(36);
    change(F=>{const ns=F.staves[E.sel.s].notes;let before=0,after=0;const u=ns.slice(lo,hi+1).reduce((a,e)=>DURS[e.d]<DURS[a]?e.d:a,'w');
      for(let j=lo;j<=hi;j++){before+=qlen(ns[j]);ns[j].tp=[n,of];ns[j].tg=id;ns[j].tu=u;after+=qlen(ns[j])}fitRests(F,E.sel.s,hi,after-before)});return}
  E.tup={n,of,u:E.dur,id:'t'+Date.now().toString(36)};if(E.mode!=='write')E.mode='write';render()}
function endTuplet(){E.tup=null;render()}
function toggleArt(a){const r=range();if(!r)return;change(F=>{const ns=F.staves[E.sel.s].notes;const on=!(ns[r[0]].art||[]).includes(a);
  for(let j=r[0];j<=r[1];j++){const x=ns[j];if(x.r)continue;let l=(x.art||[]).filter(y=>y!==a&&!(on&&((a==='a.'&&y==='a-')&&false)));if(on)l.push(a);if(l.length)x.art=l;else delete x.art}})}
function slur(end){const ns=E.fig.staves[E.sel.s].notes;const r=E.anchor!=null&&E.anchor!==E.sel.i?selRange():null;
  if(r){change(F=>{const n2=F.staves[E.sel.s].notes;const on=!(n2[r[0]].slS&&n2[r[1]].slE);if(on){n2[r[0]].slS=1;n2[r[1]].slE=1}else{delete n2[r[0]].slS;delete n2[r[1]].slE}});return}
  if(E.sel.i<0||!ns[E.sel.i])return;
  change(F=>{const x=F.staves[E.sel.s].notes[E.sel.i];if(end){if(x.slE)delete x.slE;else x.slE=1}else{if(x.slS)delete x.slS;else x.slS=1}})}
function addInterval(n,below){const e=cur();if(!e||e.r||n<2)return;const f=fifthsOf(keyAt(E.fig,selMeasure()));const ks=sortKeys(e.k);const ref=pk(below?ks[0]:ks[ks.length-1]);
  const np=mk(fromDia(dia(ref)+(below?-(n-1):(n-1)),f));if(e.k.includes(np))return;change(F=>{F.staves[E.sel.s].notes[E.sel.i].k.push(np)});playKeys([np])}
function repeatSel(){const r=range();if(!r)return;const {s}=E.sel;const ns=E.fig.staves[s].notes;const blk=clone(ns.slice(r[0],r[1]+1)).map(e=>{if(e.tg)e.tg+='r'+Date.now().toString(36);return e});const q=blk.reduce((a,e)=>a+qlen(e),0);
  change(F=>{F.staves[s].notes.splice(r[1]+1,0,...blk);fitIn(F,s,r[1]+blk.length,q)});E.anchor=r[1]+1;E.sel={s,i:r[1]+blk.length,k:null};if(blk.length===1)E.anchor=null;render()}
function selectAll(){const n=E.fig.staves[E.sel.s].notes.length;if(!n)return;E.mode='select';E.anchor=0;E.sel={s:E.sel.s,i:n-1,k:null};render()}

function prevPitch(s,i){const ns=E.fig.staves[s].notes;for(let j=i;j>=0;j--)if(ns[j]&&!ns[j].r)return pk(sortKeys(ns[j].k)[0]);return pk(clefOf(E.fig.staves[s]).rest)}
function enterNote(l,addChord){
  const f=fifthsOf(keyAt(E.fig,selMeasure())),{s,i}=E.sel;
  if(!addChord&&E.chord&&!E.chordNew&&cur()&&!cur().r)addChord=true;
  if(addChord){const e=cur();if(!e||e.r)return;const top=pk(sortKeys(e.k).slice(-1)[0]);const li=LET.indexOf(l);let o=top.o;if(o*7+li<=dia(top))o++;
    change(F=>{const ee=F.staves[s].notes[i];const nk=mk({l,a:defAcc(l,f),o});if(!ee.k.includes(nk))ee.k.push(nk)});playKeys([mk({l,a:defAcc(l,f),o})]);return}
  const P=prevPitch(s,i),li=LET.indexOf(l),o=Math.round((dia(P)-li)/7);
  const p={l,a:defAcc(l,f),o};
  insertEv(s,i,{k:[mk(p)],d:E.dur,dot:E.dot});playKeys([mk(p)]);E.chordNew=false;
}
function insertEv(s,i,ev){if(E.tup&&!ev.tp){ev.tp=[E.tup.n,E.tup.of];ev.tg=E.tup.id;ev.tu=E.tup.u}change(F=>{F.staves[s].notes.splice(i+1,0,ev);fitIn(F,s,i+1,qlen(ev))});E.sel={s,i:i+1,k:null};render()}
function enterRest(){const {s,i}=E.sel;insertEv(s,i,{k:[],d:E.dur,dot:E.dot,r:true});E.chordNew=true}
function relen(fn){const {s,i}=E.sel;change(F=>{const e=F.staves[s].notes[i];const q0=qlen(e);fn(e);fitRests(F,s,i,q0-qlen(e)<0?qlen(e)-q0:-(q0-qlen(e)))})}
function setDur(d){E.dur=d;if(E.mode==='select'&&cur())relen(e=>{e.d=d});else render()}
function toggleDot(){E.dot=E.dot?0:1;if(E.mode==='select'&&cur())relen(e=>{e.dot=e.dot?0:1});else render()}
function editKeys(fn){const e=cur();if(!e||e.r)return;const n=e.k.length;
  const idx=E.mode==='select'?(E.sel.k!=null&&E.sel.k<n?[E.sel.k]:[...Array(n).keys()]):[n-1];
  let nk=null;
  change(F=>{const ee=F.staves[E.sel.s].notes[E.sel.i];const items=sortKeys(ee.k).map((k,j)=>({k,on:idx.includes(j)}));
    for(const it of items)if(it.on)it.k=fn(pk(it.k));
    items.sort((a,b)=>midi(pk(a.k))-midi(pk(b.k)));ee.k=items.map(x=>x.k);
    if(E.sel.k!=null)nk=items.findIndex(x=>x.on)});
  if(nk!=null&&nk>=0){E.sel.k=nk;render()}
  playKeys(E.mode==='select'?selKeys(cur()):cur().k)}
function setAcc(a){editKeys(p=>{p.a=a;return mk(p)})}
function moveStep(dir,oct){const f=fifthsOf(keyAt(E.fig,selMeasure()));const e=cur();if(!e||e.r)return;
  if(E.mode==='write'&&!oct){change(F=>{const ee=F.staves[E.sel.s].notes[E.sel.i];ee.k=ee.k.map(k=>mk(fromDia(dia(pk(k))+dir,f)))});playKeys(cur().k);return}
  editKeys(p=>{if(oct){p.o+=dir;return mk(p)}return mk(fromDia(dia(p)+dir,f))})}
function del(){const {s,i}=E.sel;if(i<0)return;const e=cur();
  if(E.mode==='select'&&e&&!e.r&&E.sel.k!=null&&e.k.length>1){const kj=E.sel.k;change(F=>{const ee=F.staves[s].notes[i];const ks=sortKeys(ee.k);ks.splice(kj,1);ee.k=ks});E.sel.k=null;render();return}
  const last=i===E.fig.staves[s].notes.length-1;
  if(e&&e.r){if(last){change(F=>F.staves[s].notes.splice(i,1));E.sel={s,i:i-1,k:null};render()}return}
  change(F=>{const ee=F.staves[s].notes[i];ee.k=[];ee.r=true;for(const p of ['tie','txt','art','slS','slE','dyn','ch','ta'])delete ee[p]});
  E.sel={s,i:E.mode==='write'?i-1:i,k:null};render()}
function closeGap(){const {s,i}=E.sel;if(i<0||!cur())return;const [lo,hi]=E.anchor!=null?selRange():[i,i];change(F=>F.staves[s].notes.splice(lo,hi-lo+1));E.anchor=null;E.sel={s,i:lo-1,k:null};render()}
function toggleTie(){const e=cur();if(!e||e.r)return;change(F=>{const ee=F.staves[E.sel.s].notes[E.sel.i];ee.tie=!ee.tie})}
function addText(){pop('L')}
async function setup(){
  const f=E.fig;const lay=f.staves.length>1?'grand':f.staves[0].clef;
  const v=await E.opts.dialog({title:'Figure setup',fields:[{id:'name',label:'Name',value:f.name},{id:'lay',label:'Staves',type:'select',value:lay,options:[{v:'treble',t:'One staff, treble clef'},{v:'bass',t:'One staff, bass clef'},{v:'grand',t:'Piano (treble and bass)'}]},
    {id:'key',label:'Key',type:'select',value:f.key,options:KEYS.map(k=>({v:k[0],t:k[2]}))},{id:'time',label:'Time signature',type:'select',value:f.time,options:TIMES.map(t=>({v:t,t}))}]});
  if(!v)return;
  change(F=>{F.name=v.name.trim()||F.name;F.key=v.key;F.time=v.time;
    if(v.lay==='grand'){if(F.staves.length===1){F.staves[0].clef='treble';F.staves.push({clef:'bass',notes:[]})}}
    else{F.staves=[F.staves[0]];F.staves[0].clef=v.lay}});
  E.sel={s:0,i:Math.min(E.sel.i,E.fig.staves[0].notes.length-1),k:null};render();E.opts.onRename&&E.opts.onRename();
}
function playKeys(keys){const c=ac();if(!c||!keys||!keys.length)return;const out=c.createGain();out.gain.value=.55;out.connect(c.destination);playNotes(c,out,keys.map(k=>({m:midi(pk(k)),t:0,d:.5})))}
function stop(){if(playing){playing.timers.forEach(clearTimeout);try{playing.out.disconnect()}catch(e){}playing=null;if(E){E.playIdx=null;render()}}}
async function play(){
  if(playing){stop();return}
  const c=ac();if(!c)return;const f=E.fig,spq=60/(f.tempo||72);const out=c.createGain();out.gain.value=.55;out.connect(c.destination);
  // start at the selected note
  let start=0;const ss=f.staves[E.sel.s];if(ss&&E.sel.i>=0){for(let j=0;j<E.sel.i;j++)start+=qlen(ss.notes[j])}
  const list=[],cues=[];let end=start;
  f.staves.forEach((s,si)=>{let t=0;const lv=levels(s);s.notes.forEach((e,i)=>{const q=qlen(e);
    if(t>=start-1e-6&&!e.r&&!(s.notes[i-1]&&s.notes[i-1].tie&&t>start+1e-6)){let len=q,j=i;while(s.notes[j]&&s.notes[j].tie&&s.notes[j+1]&&!s.notes[j+1].r){len+=qlen(s.notes[j+1]);j++}
      if((e.art||[]).includes('a.'))len=q*.45;else if((e.art||[]).includes('a-'))len=q*1.02;
      for(const k of e.k)list.push({m:midi(pk(k)),t:(t-start)*spq,d:len*spq,v:lv[i]})}
    if(t>=start-1e-6&&si===E.sel.s)cues.push({t:(t-start)*spq,i,s:si});
    t+=q;end=Math.max(end,t)})});
  if(!list.length&&!cues.length)return;
  playing={timers:[],out};render();
  await playNotes(c,out,list);
  if(!playing||playing.out!==out)return;
  for(const q of cues)playing.timers.push(setTimeout(()=>{if(E){E.playIdx={s:q.s,i:q.i};render()}},q.t*1000+50));
  playing.timers.push(setTimeout(()=>{playing=null;if(E){E.playIdx=null;render()}},((end-start)*spq+.6)*1000));
}
async function exportFile(kind){
  markTieIns(E.fig);
  const base=(E.fig.name||'figure').replace(/[^\w\- ]+/g,'').trim()||'figure';
  const data=kind==='xml'?toMusicXML(E.fig):toMIDI(E.fig);
  const filename=base+(kind==='xml'?'.musicxml':'.mid');
  const ok=await (E.opts.download?E.opts.download(filename,data,kind==='xml'?'application/vnd.recordare.musicxml+xml':'audio/midi'):Promise.resolve(false));
  if(!ok&&kind==='xml'&&navigator.clipboard){try{await navigator.clipboard.writeText(data);E.opts.flash&&E.opts.flash('MusicXML copied. Paste it into a .musicxml file to open in Dorico.')}catch(e){}}
}
function barClick(e){const b=e.target.closest('button');if(!b)return;
  if(b.dataset.mode){setMode(b.dataset.mode);return}
  if(b.dataset.d){setDur(b.dataset.d);return}
  if(b.hasAttribute('data-dot')){toggleDot();return}
  if(b.dataset.acc!=null){setAcc(b.dataset.acc);return}
  if(b.hasAttribute('data-rest')){enterRest();return}
  if(b.hasAttribute('data-tie')){toggleTie();return}
  if(b.hasAttribute('data-slur')){slur(false);return}
  if(b.hasAttribute('data-chord')){E.chord=!E.chord;E.chordNew=true;render();return}
  if(b.hasAttribute('data-ins')){E.ins=!E.ins;render();return}
  if(b.hasAttribute('data-tup')){if(E.tup)endTuplet();else pop('Tup');return}
  if(b.dataset.art){toggleArt(b.dataset.art);return}
  if(b.dataset.pop){pop(b.dataset.pop);return}
  if(b.hasAttribute('data-play')){play();return}
  if(b.hasAttribute('data-set')){setup();return}
  if(b.hasAttribute('data-xml')){exportFile('xml');return}
  if(b.hasAttribute('data-midi')){exportFile('mid');return}
  if(b.hasAttribute('data-help')){const h=E.host.querySelector('.nhelp');h.hidden=!h.hidden;return}
}
function keydown(e){
  if(!E)return;const t=e.target;if(t&&(t.tagName==='INPUT'||t.tagName==='TEXTAREA'||t.tagName==='SELECT'||t.isContentEditable||t.closest&&t.closest('#nb')))return;
  const m=document.getElementById('modal');if(m&&!m.hidden)return;
  const mod=e.ctrlKey||e.metaKey,k=e.key,code=e.code||'';
  const stop=()=>{e.preventDefault();e.stopPropagation()};
  if(mod&&k.toLowerCase()==='z'){stop();undo(!e.shiftKey);return}
  if(mod&&(k==='ArrowUp'||k==='ArrowDown')){stop();moveStep(k==='ArrowUp'?1:-1,true);return}
  if(mod&&(k==='Backspace'||k==='Delete')){stop();closeGap();return}
  if(mod&&(k.toLowerCase()==='c'||k.toLowerCase()==='x')){stop();copyNotes(k.toLowerCase()==='x');return}
  if(mod&&k.toLowerCase()==='v'){stop();E.anchor=null;pasteNotes();return}
  if(mod&&k.toLowerCase()==='a'){stop();selectAll();return}
  if(e.shiftKey&&!e.altKey&&(k==='ArrowLeft'||k==='ArrowRight')){stop();const n=E.fig.staves[E.sel.s].notes.length;if(E.anchor==null)E.anchor=Math.max(0,E.sel.i);
    E.sel.i=Math.max(0,Math.min(n-1,E.sel.i+(k==='ArrowRight'?1:-1)));E.sel.k=null;render();return}
  if((k==='Backspace'||k==='Delete')&&E.anchor!=null&&E.anchor!==E.sel.i){stop();const [lo,hi]=selRange();
    change(F=>{for(let j=lo;j<=hi;j++){const x=F.staves[E.sel.s].notes[j];x.k=[];x.r=true;for(const p of ['tie','txt','art','slS','slE','dyn','ch','ta'])delete x[p]}});E.anchor=null;render();return}
  // keep a range for commands that act on it
  const rangeKeys=['s','S','[',']',"'",'\\','#',';','r','R','D','X','Q','L'];
  if(!mod&&!['Shift','Control','Meta','Alt','CapsLock'].includes(k)&&!rangeKeys.includes(k))E.anchor=null;
  if(e.altKey&&!mod&&(k==='ArrowUp'||k==='ArrowDown')){stop();const c=cur();if(c&&!c.r&&c.k.length>1){const n=c.k.length;if(E.mode!=='select')E.mode='select';E.sel.k=E.sel.k==null?(k==='ArrowUp'?n-1:0):Math.max(0,Math.min(n-1,E.sel.k+(k==='ArrowUp'?1:-1)));render();playKeys(selKeys(c))}return}
  if(e.altKey&&!mod){
    const dm=code.match(/^Digit([2-8])$/);if(dm){stop();addInterval(+dm[1],e.shiftKey);return}
    const lm=code.match(/^Key([A-G])$/);if(lm&&e.shiftKey){stop();if(E.mode==='write'||cur())enterNote(lm[1].toLowerCase(),true);return}
    return}
  if(mod)return;
  if(e.shiftKey){const P={K:'K',M:'M',T:'T',C:'C',D:'D',X:'X',Q:'Q',L:'L'}[k.toUpperCase()];
    if(P&&/^[A-Za-z]$/.test(k)){stop();pop(P);return}
    if(k==='S'){stop();slur(true);return}}
  let h=true;
  if(k==='n'||k==='N')setMode('write');
  else if(/^[a-g]$/.test(k)){if(E.mode==='write')enterNote(k,false)}
  else if(DKEY[k])setDur(DKEY[k]);
  else if(k==='.')toggleDot();
  else if(k==='0')setAcc('#');
  else if(k==='-')setAcc('b');
  else if(k==='=')setAcc('');
  else if(k===','){if(E.mode==='write')enterRest()}
  else if(k===' '){if(E.mode==='write'&&E.chord&&!E.chordNew){E.chordNew=true;render()}else if(E.mode==='write'){const n=E.fig.staves[E.sel.s].notes.length;if(E.sel.i>=n-1)enterRest();else{E.sel.i++;E.sel.k=null;render()}}E.chordNew=true}
  else if(k==='q'){E.chord=!E.chord;E.chordNew=true;render()}
  else if(k==='i'){E.ins=!E.ins;render()}
  else if(k===';'){pop('Tup')}
  else if(k===':'){endTuplet()}
  else if(k==='t')toggleTie();
  else if(k==='s')slur(false);
  else if(k==='[')toggleArt('a>');
  else if(k===']')toggleArt('a.');
  else if(k==="'")toggleArt('a^');
  else if(k==='\\'||k==='#')toggleArt('a-');
  else if(k==='r')repeatSel();
  else if(k==='p'||k==='P')play();
  else if(k==='ArrowUp'||k==='ArrowDown')moveStep(k==='ArrowUp'?1:-1,false);
  else if(k==='ArrowLeft'){E.sel.i=Math.max(-1,E.sel.i-1);E.sel.k=null;E.chordNew=true;render();cur()&&playKeys(cur().k)}
  else if(k==='ArrowRight'){E.sel.i=Math.min(E.fig.staves[E.sel.s].notes.length-1,E.sel.i+1);E.sel.k=null;E.chordNew=true;render();cur()&&playKeys(cur().k)}
  else if(k==='Tab'){if(E.fig.staves.length>1){const s2=(E.sel.s+1)%E.fig.staves.length;E.sel={s:s2,i:E.fig.staves[s2].notes.length-1,k:null};E.tup=null;render()}}
  else if(k==='Backspace'||k==='Delete')del()
  else if(k==='Escape'){if(E.tup)endTuplet();else setMode('select')}
  else h=false;
  if(h)stop();
}
function geoAt(x,y){let best=null,bd=1e9;for(const g of E.geo){if(x<g.x0-2||x>g.x1+2)continue;const c=g.top+2*g.sp;const d=Math.abs(y-c);if(d<bd&&y>g.top-6*g.sp&&y<g.top+10*g.sp){bd=d;best=g}}return best}
function pitchAt(g,y){const topDia=clefOf(E.fig.staves[g.s]).top;const steps=Math.round((y-g.top)/(g.sp/2));return fromDia(topDia-steps,fifthsOf(keyAt(E.fig,g.k||0)))}
function svgXY(e){const svg=E.host.querySelector('.nscore svg');if(!svg)return null;const r=svg.getBoundingClientRect();return{svg,x:e.clientX-r.left,y:e.clientY-r.top}}
function scoreClick(e){
  const q=svgXY(e);if(!q)return;const {x,y}=q;E.host.querySelector('.nscore').focus();
  if(e.shiftKey&&E.mode==='select'){const hb=E.boxes.find(b=>x>=b.x-3&&x<=b.x+b.w+3&&y>=b.y-3&&y<=b.y+b.h+3);if(hb&&hb.s===E.sel.s){if(E.anchor==null)E.anchor=Math.max(0,E.sel.i);E.sel.i=hb.i;E.sel.k=null;render();return}}
  E.anchor=null;
  let hit=null;for(const b of E.boxes)if(x>=b.x-3&&x<=b.x+b.w+3&&y>=b.y-3&&y<=b.y+b.h+3){hit=b;break}
  if(E.mode==='write'){
    const g=geoAt(x,y);if(!g)return;const p=pitchAt(g,y);const s=g.s;
    const col=E.boxes.find(b=>b.s===s&&b.row===g.row&&x>=b.x-2&&x<=b.x+b.hw+4);if(col)hit=col;
    const onNote=col&&!E.fig.staves[s].notes[col.i].r;
    if(onNote){const nk=mk(p);E.sel={s,i:hit.i,k:null};if(!E.fig.staves[s].notes[hit.i].k.includes(nk))change(F=>F.staves[s].notes[hit.i].k.push(nk));else render();playKeys([nk]);return}
    const before=E.boxes.filter(b=>b.s===s&&(b.row<g.row||(b.row===g.row&&b.x+b.w/2<x))).map(b=>b.i);
    const i=col?col.i-1:(before.length?Math.max(...before):-1);
    insertEv(s,i,{k:[mk(p)],d:E.dur,dot:E.dot});playKeys([mk(p)]);E.chordNew=false;return}
  if(hit){const e2=E.fig.staves[hit.s].notes[hit.i];let k=null;
    if(e2&&!e2.r&&e2.k.length>1&&hit.ys){let bd=1e9;hit.ys.forEach((yy,j)=>{const d=Math.abs(yy-y);if(d<bd){bd=d;k=j}})
      const near=hit.ys.map((yy,j)=>[Math.abs(yy-y),j]).filter(([d])=>d<=bd+1).map(([,j])=>j);
      if(near.length>1&&E.sel.s===hit.s&&E.sel.i===hit.i&&near.includes(E.sel.k))k=near[(near.indexOf(E.sel.k)+1)%near.length]}
    E.sel={s:hit.s,i:hit.i,k};render();const e3=cur();e3&&playKeys(k!=null?selKeys(e3):e3.k);return}
  const g=geoAt(x,y);if(g){E.sel={s:g.s,i:E.sel.s===g.s?E.sel.i:E.fig.staves[g.s].notes.length-1,k:null};render()}
}
function hover(e){
  if(!E||E.mode!=='write')return;const q=svgXY(e);if(!q)return;const {svg,x,y}=q;
  let gh=svg.querySelector('.nghost');const g=geoAt(x,y);
  if(!g){if(gh)gh.remove();return}
  const p=pitchAt(g,y);const topDia=clefOf(E.fig.staves[g.s]).top;const yy=g.top+(topDia-dia(p))*g.sp/2;
  if(!gh){gh=document.createElementNS('http://www.w3.org/2000/svg','g');gh.setAttribute('class','nghost');svg.appendChild(gh)}
  let led='';const lines=[];if(yy<g.top-1)for(let ly=g.top-g.sp;ly>=yy-1;ly-=g.sp)lines.push(ly);if(yy>g.top+4*g.sp+1)for(let ly=g.top+5*g.sp;ly<=yy+1;ly+=g.sp)lines.push(ly);
  led=lines.map(ly=>`<line x1="${x-9}" x2="${x+9}" y1="${ly}" y2="${ly}" stroke="#3e5a78" stroke-opacity=".5"/>`).join('');
  gh.innerHTML=`${led}<ellipse cx="${x}" cy="${yy}" rx="6" ry="4.4" transform="rotate(-20 ${x} ${yy})" fill="#3e5a78" fill-opacity=".55"/>`;
}

function selMeasure(){const {s,i}=E.sel;if(i<0)return 0;const ms=measures(E.fig,E.fig.staves[s]);const k=ms.findIndex(m=>m.some(x=>x.i===i));return k<0?Math.max(0,ms.length-1):k}
function render(){
  if(!E)return;const V=VF();const host=E.host,f=E.fig;
  {const mk2=selMeasure(),ts=host.querySelector('#ntime'),ky=host.querySelector('#nkey');if(ts&&document.activeElement!==ts){const tv=tsAt(f,mk2);if(![...ts.options].some(o=>o.value===tv)){const o=document.createElement('option');o.textContent=tv;ts.appendChild(o)}ts.value=tv;host.querySelector('#ntimel').title=mk2?`From bar ${mk2+1}`:'From the start'}if(ky&&document.activeElement!==ky){ky.value=keyAt(f,mk2);ky.parentNode.title=mk2?`From bar ${mk2+1}`:'From the start'}}
  host.querySelector('.ntitle').textContent=f.name;
  host.querySelectorAll('#ndur [data-d]').forEach(b=>b.classList.toggle('on',b.dataset.d===E.dur));
  host.querySelector('[data-dot]').classList.toggle('on',!!E.dot);
  host.querySelector('[data-play]').textContent=playing?'■ Stop':'▶ Play';
  {const tp=host.querySelector('#ntempo');if(tp&&document.activeElement!==tp)tp.value=f.tempo||72;
   host.querySelector('[data-chord]').classList.toggle('on',!!E.chord);host.querySelector('[data-ins]').classList.toggle('on',!!E.ins);
   const tb=host.querySelector('[data-tup]');tb.classList.toggle('on',!!E.tup);tb.firstChild.textContent=E.tup?E.tup.n+':'+E.tup.of:'3:2';
   const c=cur(),cs=E.fig.staves[E.sel.s];host.querySelectorAll('[data-art]').forEach(b=>b.classList.toggle('on',!!(c&&(c.art||[]).includes(b.dataset.art))));
   host.querySelector('[data-slur]').classList.toggle('on',!!(c&&c.slS));
   const st=[];if(E.mode==='write')st.push('Input');if(E.ins)st.push('Insert');if(E.chord)st.push('Chord');if(E.tup)st.push(E.tup.n+':'+E.tup.of);
   host.querySelector('.nstat').textContent=st.join(' · ')}
  host.querySelectorAll('.nmode [data-mode]').forEach(b=>b.classList.toggle('on',b.dataset.mode===E.mode));
  host.classList.toggle('nwrite',E.mode==='write');
  const div=host.querySelector('.nscore');
  if(!V){div.textContent='The notation library did not load.';return}
  const W=Math.max(320,div.clientWidth||host.clientWidth-40);
  const ms=f.staves.map(s=>measures(f,s));const N=Math.max(1,...ms.map(m=>m.length));
  const fifths=Math.max(Math.abs(fifthsOf(f.key)),...Object.values(f.ksc||{}).map(x=>Math.abs(fifthsOf(x))));
  const kchg=k=>k>0&&keyAt(f,k)!==keyAt(f,k-1);
  const mw=k=>{let u=0;for(const st of ms){const ev=st[k]||[];let uu=0;for(const {e} of ev)uu+=Math.max(1,Math.sqrt(qlen(e)*2))*(e.k.length>1?1.1:1)+(e.txt||e.ch||e.ta?.4:0)+(e.d==='32'?.3:0);u=Math.max(u,uu)}return Math.max(90,32*u+40)+(k>0&&tsAt(f,k)!==tsAt(f,k-1)?28:0)+(kchg(k)?10*(Math.abs(fifthsOf(keyAt(f,k)))+Math.abs(fifthsOf(keyAt(f,k-1))))+14:0)};
  const head=60+fifths*10+30;
  const rows=[];let row=[],x=0;
  for(let k=0;k<N;k++){const w=mw(k)+(row.length?0:head);if(row.length&&x+w>W-10){rows.push(row);row=[];x=0}row.push({k,w:mw(k)+(row.length?0:head)});x+=row[row.length-1].w}
  if(row.length)rows.push(row);
  const sg=f.staves.length>1?90:0,hasTxt=f.staves.some(s=>s.notes.some(e=>e.txt)),hasDyn=f.staves[f.staves.length-1].notes.some(e=>e.dyn),hasTop=f.staves[0].notes.some(e=>e.ta||e.ch);
  const topPad=hasTop?26:0,rowH=100+sg+(hasTxt?28:0)+(hasDyn?(hasTxt?20:26):0)+topPad;
  div.innerHTML='';
  const ren=new V.Renderer(div,V.Renderer.Backends.SVG);ren.resize(W,rows.length*rowH+20+(f.tempoMark?24:0));const ctx=ren.getContext();
  E.boxes=[];E.rows=[];E.geo=[];const noteObjs=f.staves.map(()=>({}));
  rows.forEach((rw,ri)=>{
    const y0=ri*rowH+10+topPad+(ri===0&&f.tempoMark?(hasTop?24:14):0);let xx=10;
    const scale=(W-20)/rw.reduce((a,b)=>a+b.w,0);const stretch=ri<rows.length-1||scale<1.25?scale:1;
    rw.forEach((m,mi)=>{
      const w=m.w*stretch;const staves=[],voices=[],allNotes=[],tups=[];
      f.staves.forEach((s,si)=>{
        const st=new V.Stave(xx,y0+si*sg,w);
        const tsk=tsAt(f,m.k),tsNew=m.k===0||tsk!==tsAt(f,m.k-1);
        const kk=keyAt(f,m.k);
        if(mi===0)st.addClef(s.clef).addKeySignature(kk);else if(kchg(m.k))st.addKeySignature(kk,keyAt(f,m.k-1));if(tsNew)st.addTimeSignature(tsk);
        if(m.k===0&&si===0&&f.tempoMark){try{st.setTempo(f.tempoTxt?{name:f.tempoTxt,duration:'q',bpm:f.tempo||72}:{duration:'q',bpm:f.tempo||72},hasTop?-22:-6)}catch(err){}}
        if(m.k===N-1)st.setEndBarType(V.Barline.type.END);else if(kchg(m.k+1))st.setEndBarType(V.Barline.type.DOUBLE);
        st.setContext(ctx).draw();staves.push(st);
        E.geo.push({s:si,k:m.k,row:ri,top:st.getYForLine(0),sp:st.getSpacingBetweenLines(),x0:xx,x1:xx+w});
        if(si===0)E.rows.push({s:si,row:ri,y0:y0+si*sg+10,y1:y0+si*sg+(f.staves.length>1?sg:90)});else E.rows.push({s:si,row:ri,y0:y0+si*sg+10,y1:y0+si*sg+100});
        const evs=ms[si][m.k]||[];let notes;
        if(!evs.length){const rn=new V.StaveNote({keys:[clefOf(s).rest],duration:'wr',clef:s.clef,align_center:true});notes=[rn]}
        else notes=evs.map(({e,i})=>{
          const keys=e.r?[clefOf(s).rest]:sortKeys(e.k);
          const n=new V.StaveNote({keys,duration:e.d+(e.r?'r':''),clef:s.clef,dots:e.dot?1:0,auto_stem:true});
          if(e.dot)V.Dot.buildAndAttach([n],{all:true});
          const [rlo,rhi]=E.anchor!=null?selRange():[E.sel.i,E.sel.i];const sel=E.sel.s===si&&i>=rlo&&i<=rhi,pl=E.playIdx&&E.playIdx.s===si&&E.playIdx.i===i;
          if(pl)n.setStyle({fillStyle:'#a5473d',strokeStyle:'#a5473d'});
          else if(sel){const st2={fillStyle:'#3e5a78',strokeStyle:'#3e5a78'};
            if(E.sel.k!=null&&keys.length>1){n.setStyle({fillStyle:'#8aa0b8',strokeStyle:'#8aa0b8'});try{n.setKeyStyle(E.sel.k,{fillStyle:'#a5473d',strokeStyle:'#a5473d'})}catch(err){}}
            else n.setStyle(st2)}
          if(e.art&&!e.r){const up=n.getStemDirection()===1;for(const a of e.art){try{const ar=new V.Articulation(a);ar.setPosition(up?V.Modifier.Position.BELOW:V.Modifier.Position.ABOVE);n.addModifier(ar,0)}catch(err){}}}
          if(e.ch){const a=new V.Annotation(fmtCh(e.ch)).setVerticalJustification(V.Annotation.VerticalJustify.TOP);a.setFont('IBM Plex Sans, Arial, sans-serif',12,'600');n.addModifier(a,0)}
          if(e.ta){const a=new V.Annotation(e.ta).setVerticalJustification(V.Annotation.VerticalJustify.TOP);a.setFont('Source Serif 4, Georgia, serif',12,'normal','italic');n.addModifier(a,0)}
          if(e.dyn){const a=new V.Annotation(e.dyn).setVerticalJustification(V.Annotation.VerticalJustify.BOTTOM);a.setFont('Times New Roman, serif',15,'bold','italic');n.addModifier(a,0)}
          if(e.txt&&si===f.staves.length-1){const a=new V.Annotation(e.txt).setVerticalJustification(V.Annotation.VerticalJustify.BOTTOM);a.setFont('Source Serif 4, Georgia, serif',12,'600');n.addModifier(a,0)}
          noteObjs[si][i]={n,row:ri};n.__i=i;return n});
        if(evs.length){for(const g of tupGroups(s.notes)){const tn=evs.filter(({i})=>i>=g.lo&&i<=g.hi).map(({i})=>noteObjs[si][i]&&noteObjs[si][i].n).filter(Boolean);
          if(tn.length){try{const tu=new V.Tuplet(tn,{num_notes:g.tp[0],notes_occupied:g.tp[1],ratioed:false});tups.push(tu)}catch(err){}}}}
        const [bn,bd]=tsAt(f,m.k).split('/').map(Number);
        const v=new V.Voice({num_beats:bn,beat_value:bd}).setMode(V.Voice.Mode.SOFT);v.addTickables(notes);
        voices.push(v);allNotes.push(notes);
      });
      // text on upper staves goes under the bottom staff: attach invisible annotation handled above only for bottom staff
      f.staves.forEach((s,si)=>{if(si===f.staves.length-1)return;(ms[si][m.k]||[]).forEach(({e,i})=>{if(e.txt&&noteObjs[si][i]){const a=new V.Annotation(e.txt).setVerticalJustification(V.Annotation.VerticalJustify.BOTTOM);a.setFont('Source Serif 4, Georgia, serif',12,'600');noteObjs[si][i].n.addModifier(a,0)}})});
      try{V.Accidental.applyAccidentals(voices,keyAt(f,m.k))}catch(err){}
      const fm=new V.Formatter();voices.forEach(v=>fm.joinVoices([v]));
      const startX=Math.max(...staves.map(s=>s.getNoteStartX()));staves.forEach(s=>s.setNoteStartX(startX));
      fm.format(voices,Math.max(20,xx+w-startX-14));
      voices.forEach((v,si)=>{
        const beams=(()=>{try{return V.Beam.generateBeams(allNotes[si].filter(n=>!n.isRest()),{groups:V.Beam.getDefaultBeamGroups(tsAt(f,m.k))})}catch(err){return[]}})();
        v.draw(ctx,staves[si]);beams.forEach(b=>b.setContext(ctx).draw());if(si===voices.length-1)tups.forEach(t=>{try{t.setContext(ctx).draw()}catch(err){}});
        for(const n of allNotes[si]){if(n.__i==null)continue;try{const bb=n.getBoundingBox();let hx=bb.getX(),hw=12;try{hx=n.getAbsoluteX();hw=n.getGlyphWidth?n.getGlyphWidth():12}catch(err){}
          E.boxes.push({s:si,i:n.__i,row:ri,x:Math.min(bb.getX(),hx),y:bb.getY(),w:bb.getW(),h:bb.getH(),hw:hw+(hx-Math.min(bb.getX(),hx)),ys:(n.getYs?n.getYs():null)})}catch(err){}}
      });
      if(f.staves.length>1&&mi===0){new V.StaveConnector(staves[0],staves[1]).setType(V.StaveConnector.type.BRACE).setContext(ctx).draw();new V.StaveConnector(staves[0],staves[1]).setType(V.StaveConnector.type.SINGLE_LEFT).setContext(ctx).draw()}
      if(f.staves.length>1)new V.StaveConnector(staves[0],staves[1]).setType(m.k===N-1?V.StaveConnector.type.BOLD_DOUBLE_RIGHT:V.StaveConnector.type.SINGLE_RIGHT).setContext(ctx).draw();
      xx+=w;
    });
  });
  { const lr=rows.length-1;E.geo.forEach(g=>{if(g.row===lr&&!E.geo.some(h=>h.s===g.s&&h.row===lr&&h.x0>g.x0))g.x1=W-4}); }
  // ties
  f.staves.forEach((s,si)=>s.notes.forEach((e,i)=>{if(!e.tie||e.r)return;const a=noteObjs[si][i],b=noteObjs[si][i+1];if(!a||!b||!s.notes[i+1]||s.notes[i+1].r)return;
    const ka=sortKeys(e.k),kb=sortKeys(s.notes[i+1].k);const fi=[],li=[];ka.forEach((k,j)=>{const jj=kb.indexOf(k);if(jj>=0){fi.push(j);li.push(jj)}});if(!fi.length){fi.push(0);li.push(0)}
    try{if(a.row===b.row)new V.StaveTie({first_note:a.n,last_note:b.n,first_indices:fi,last_indices:li}).setContext(ctx).draw();
      else{new V.StaveTie({first_note:a.n,last_note:null,first_indices:fi,last_indices:fi}).setContext(ctx).draw();new V.StaveTie({first_note:null,last_note:b.n,first_indices:li,last_indices:li}).setContext(ctx).draw()}}catch(err){}}));
  // slurs
  f.staves.forEach((s,si)=>{const open=[];s.notes.forEach((e,i)=>{if(e.slS)open.push(i);if(e.slE&&open.length){const a0=open.pop();if(a0===i)return;const a=noteObjs[si][a0],b=noteObjs[si][i];if(!a||!b)return;
    const inv=a.n.getStemDirection()===1;const o={cps:[{x:0,y:14},{x:0,y:14}],invert:false,position:'nearHead',position_end:'nearHead',y_shift:inv?-8:8};
    try{if(a.row===b.row)new V.Curve(a.n,b.n,o).setContext(ctx).draw();else{new V.Curve(a.n,null,o).setContext(ctx).draw();new V.Curve(null,b.n,o).setContext(ctx).draw()}}catch(err){}}})});
  // input caret
  if(E.mode==='write'&&E.sel.i>=0){const b=E.boxes.find(b=>b.s===E.sel.s&&b.i===E.sel.i);const r=b&&E.rows.find(r=>r.s===E.sel.s&&r.row===b.row);
    if(b&&r){const svg=div.querySelector('svg');const l=document.createElementNS('http://www.w3.org/2000/svg','rect');const g=E.geo.find(g=>g.s===E.sel.s&&g.row===b.row);
      l.setAttribute('x',b.x+b.w+5);l.setAttribute('y',g?g.top-6:r.y0+18);l.setAttribute('width',2.5);l.setAttribute('height',g?g.sp*4+12:44);l.setAttribute('fill',E.ins?'#b4793a':'#3e5a78');l.setAttribute('class','ncaret');svg.appendChild(l)}}
  // caret when selection is "before first note"
  if(E.sel.i<0){const r=E.rows.find(r=>r.s===E.sel.s&&r.row===0);if(r){const svg=div.querySelector('svg');const l=document.createElementNS('http://www.w3.org/2000/svg','rect');l.setAttribute('x',head+6);l.setAttribute('y',r.y0+18);l.setAttribute('width',3);l.setAttribute('height',44);l.setAttribute('fill',E.ins?'#b4793a':'#3e5a78');svg.appendChild(l)}}
}
function fmtCh(c){return String(c).replace(/^([A-G])b/,'$1♭').replace(/^([A-G])#/,'$1♯').replace(/\/([A-G])b/,'/$1♭').replace(/\/([A-G])#/,'/$1♯').replace(/b(?=\d)/g,'♭').replace(/#(?=\d)/g,'♯')}

window.Notation={open,close,newFigure,toMusicXML,toMIDI,isOpen:()=>!!E,keys:KEYS,times:TIMES};
})();
