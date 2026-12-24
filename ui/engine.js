// KN0CK0UT – Klang-Engine, Analyse, Generator, Export (ohne UI)
const SR=44100;
const rng=s=>()=>{s|=0;s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
// Rolle: [Name, Farbe, MIDI-Note, Grundlautstärke dB, Anzahl in der Bibliothek]
const T={kick:['Kick','#ff4a1f',36,0,50],snare:['Snare','#3f86ff',38,-3,45],clap:['Clap','#86b3ff',39,-5,30],hat:['Hi-Hat','#ffffff',42,-11,50],open:['Open Hat','#d2d1ca',46,-12,30],rim:['Rim','#bcd4ff',37,-8,25],perc:['Perc','#ffc400',63,-8,45],shaker:['Shaker','#a9a8a1',70,-13,25],tom:['Tom','#ff9471',45,-4,35],bell:['Bell','#ffe27a',56,-12,20],cymbal:['Becken','#86857f',49,-13,15]};
const WORDS='Beton Samt Gummi Blech Kreide Honig Rost Glas Nebel Faust Kiesel Leder Zunder Kupfer Watte Hammer Pfeffer Marmor Teer Funke Seide Anker Lava Frost Keller'.split(' ');

/* ---------- Synthese ---------- */
function filt(a,type,f,q=.7){ // Biquad
  const w=2*Math.PI*Math.min(f,SR*.45)/SR,c=Math.cos(w),al=Math.sin(w)/2/q;let b0,b1,b2;
  if(type=='lp'){b1=1-c;b0=b2=b1/2}else if(type=='hp'){b1=-1-c;b0=b2=(1+c)/2}else{b0=al;b1=0;b2=-al}
  const n=1+al,a1=-2*c/n,a2=(1-al)/n;b0/=n;b1/=n;b2/=n;let x1=0,x2=0,y1=0,y2=0;
  for(let i=0;i<a.length;i++){const x=a[i],y=b0*x+b1*x1+b2*x2-a1*y1-a2*y2;x2=x1;x1=x;y2=y1;y1=y;a[i]=y}return a}
function kickSynth({f0=220,f1=50,sweep=.03,dec=.3,click=.3,drive=1}){
  const n=Math.floor(SR*Math.min(2.5,dec*4+.03)),o=new Float32Array(n),r=rng(7);let ph=0;
  for(let i=0;i<n;i++){const t=i/SR;ph+=2*Math.PI*(f1+(f0-f1)*Math.exp(-t/sweep))/SR;
    let s=Math.sin(ph)*Math.exp(-t/dec);s=Math.tanh(s*drive)/Math.tanh(drive);
    s+=click*(r()*2-1)*Math.exp(-t/.0025)*.8;o[i]=s*Math.min(1,(n-i)/400)}
  return level(o)}
function synth(type,r){
  const R=(a,b)=>a+(b-a)*r(),L=(a,b)=>a*(b/a)**r(),N=d=>new Float32Array(Math.floor(SR*d)),nz=()=>r()*2-1;
  const noise=(d,dec,at=0)=>{const a=N(d);for(let i=0;i<a.length;i++){const t=i/SR;a[i]=nz()*Math.exp(-t/dec)*(at?Math.min(1,t/at):1)}return a};
  const metal=(d,dec,base)=>{const a=N(d),fs=[2,3.01,4.16,5.43,6.79,8.21].map(m=>m*base);for(let i=0;i<a.length;i++){const t=i/SR;let s=0;for(const f of fs)s+=(t*f%1)<.5?1:-1;a[i]=s/6*Math.exp(-t/dec)}return a};
  const mix=(a,b,g)=>{for(let i=0;i<Math.min(a.length,b.length);i++)a[i]+=b[i]*g;return a};
  let o;
  if(type=='kick')return kickSynth({f0:L(90,600),f1:L(40,68),sweep:L(.008,.07),dec:L(.07,.5),click:R(0,.7),drive:r()<.35?R(2,6):R(1,1.8)});
  if(type=='tom')return kickSynth({f0:L(150,420),f1:L(80,210),sweep:L(.02,.09),dec:L(.09,.35),click:R(0,.25),drive:R(1,2)});
  if(type=='snare'){const dec=L(.05,.22),f=L(150,290),td=L(.03,.12),bal=R(.5,1.4);o=filt(noise(dec*5,dec),'hp',L(500,2500));
    for(let i=0;i<o.length;i++){const t=i/SR;o[i]=o[i]*bal+(Math.sin(2*Math.PI*f*t*(1+.3*Math.exp(-t/.01)))+.5*Math.sin(2*Math.PI*f*1.78*t))*Math.exp(-t/td)*.7}}
  if(type=='clap'){const dec=L(.05,.25),g=R(.008,.014),k=3+Math.floor(r()*2);o=N(dec*4+.06);
    for(let i=0;i<o.length;i++){const t=i/SR;let e=0;for(let j=0;j<k;j++)if(t>=j*g)e=Math.max(e,Math.exp(-(t-j*g)/(j==k-1?dec:.004)));o[i]=nz()*e}
    filt(filt(o,'bp',L(900,2200),R(.8,2)),'hp',500)}
  if(type=='hat'){const d=L(.012,.05);o=filt(mix(metal(d*6,d,L(250,900)),noise(d*6,d),R(.2,1.4)),'hp',L(5000,9500))}
  if(type=='open'){const d=L(.1,.32);o=filt(mix(metal(d*4,d,L(250,800)),noise(d*4,d),R(.2,1)),'hp',L(5000,8500))}
  if(type=='cymbal'){const d=L(.35,.8);o=filt(mix(metal(d*3,d,L(180,480)),noise(d*3,d*.7),R(.4,1.2)),'hp',L(2500,5000))}
  if(type=='shaker'){const d=L(.02,.06);o=filt(noise(d*6,d,L(.006,.03)),'bp',L(4500,9500),R(.7,2))}
  if(type=='rim'){const d=L(.006,.02),f=L(400,1300),g=f*R(1.5,3.2);o=N(.12);for(let i=0;i<o.length;i++){const t=i/SR;o[i]=(Math.sin(2*Math.PI*f*t)+.7*Math.sin(2*Math.PI*g*t))*Math.exp(-t/d)+nz()*.5*Math.exp(-t/.002)}}
  if(type=='perc'){const d=L(.03,.18),f=L(180,1100),m=R(.5,3.7),x=r()<.5?R(0,.4):R(1,4),b=R(0,.5);o=N(d*5);for(let i=0;i<o.length;i++){const t=i/SR,e=Math.exp(-t/d);o[i]=Math.sin(2*Math.PI*f*(t-b*.02*Math.exp(-t/.02))+x*e*Math.sin(2*Math.PI*f*m*t))*e+nz()*.3*Math.exp(-t/.003)}}
  if(type=='bell'){const d=L(.05,.3),f=L(400,1000),q=R(1.4,1.6);o=N(d*5);for(let i=0;i<o.length;i++){const t=i/SR;o[i]=(((t*f%1)<.5?1:-1)+((t*f*q%1)<.5?1:-1))*Math.exp(-t/d)}filt(o,'bp',f*2,1.2)}
  if(r()<.22){const q=2**R(4,7),h=1+Math.floor(R(1,5));for(let i=0;i<o.length;i++)o[i]=i%h?o[i-i%h]:Math.round(o[i]*q)/q}
  for(let i=0,n=o.length;i<200;i++)o[n-1-i]*=i/200;
  return level(o)}
// gleiche empfundene Lautstärke: lautestes 20-ms-Fenster auf festen RMS, Spitze begrenzt
function level(a){let pk=1e-9,m=1e-9;const w=882;for(let i=0;i<a.length;i+=w/2){let s=0;for(let j=i;j<Math.min(a.length,i+w);j++){s+=a[j]*a[j];const v=Math.abs(a[j]);if(v>pk)pk=v}m=Math.max(m,s/w)}
  const g=Math.min(.3/Math.sqrt(m),.95/pk);for(let i=0;i<a.length;i++)a[i]*=g;return a}

/* ---------- Analyse ---------- */
function fft(re,im){const n=re.length;for(let i=1,j=0;i<n;i++){let b=n>>1;for(;j&b;b>>=1)j^=b;j^=b;if(i<j){[re[i],re[j]]=[re[j],re[i]];[im[i],im[j]]=[im[j],im[i]]}}
  for(let l=2;l<=n;l<<=1){const a=-2*Math.PI/l;for(let k=0;k<l/2;k++){const c=Math.cos(a*k),s=Math.sin(a*k);for(let i=k;i<n;i+=l){const j=i+l/2,x=re[j]*c-im[j]*s,y=re[j]*s+im[j]*c;re[j]=re[i]-x;im[j]=im[i]-y;re[i]+=x;im[i]+=y}}}}
function spec(a,at,n=1024){const re=new Float64Array(n),im=new Float64Array(n);for(let i=0;i<n;i++)re[i]=(a[at+i]||0)*(.5-.5*Math.cos(2*Math.PI*i/n));fft(re,im);const p=new Float64Array(n/2);for(let i=0;i<n/2;i++)p[i]=re[i]**2+im[i]**2;return p}
function feats(a){ // Helligkeit, Länge, Rauschanteil
  let c=0,w=0,fl=0;for(let k=0;k<3;k++){const p=spec(a,k*512);let s=1e-12,m=0,lg=0;for(let i=1;i<p.length;i++){s+=p[i];m+=p[i]*i;lg+=Math.log(p[i]+1e-9)}c+=m;w+=s;fl+=Math.exp(lg/p.length)/(s/p.length)}
  let pk=0,last=0;const h=441;for(let i=0;i<a.length;i+=h){let s=0;for(let j=i;j<i+h&&j<a.length;j++)s=Math.max(s,Math.abs(a[j]));if(s>pk)pk=s;if(s>pk*.1)last=i+h}
  return[Math.log2(c/w*SR/1024+20),Math.log2(last/SR+.005),Math.log2(fl/3+1e-5)]}
const LIB=[],SND={},RK=[[],[],[]];
const rank=(k,v)=>{const s=RK[k];let a=0,b=s.length;while(a<b){const m=a+b>>1;s[m]<v?a=m+1:b=m}return s.length?a/s.length:.5};
const place=s=>s.pos=s.f.map((v,k)=>rank(k,v));
function* buildLib(){let id=0;for(const t in T)for(let i=0;i<T[t][4];i++){const d=synth(t,rng(1000+id*7919));const s={id:'f'+id++,type:t,name:T[t][0]+' '+WORDS[i%25]+(i>24?' 2':''),d,f:feats(d)};LIB.push(s);SND[s.id]=s;yield LIB.length}
  RK.forEach((r,k)=>{r.push(...LIB.map(s=>s.f[k]));r.sort((a,b)=>a-b)});LIB.forEach(place)}
const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1],(a[2]-b[2])*.7);
const near=(pos,type,not)=>LIB.filter(s=>(!type||s.type==type)&&s.id!=not).sort((a,b)=>dist(a.pos,pos)-dist(b.pos,pos));
function addSample(id,name,d,type){const s={id,name,d,own:true,f:feats(d)};place(s);if(!type){const v={};LIB.filter(x=>!x.own).sort((a,b)=>dist(a.pos,s.pos)-dist(b.pos,s.pos)).slice(0,7).forEach((x,i)=>v[x.type]=(v[x.type]||0)+1/(i+2));type=Object.entries(v).sort((a,b)=>b[1]-a[1])[0][0]}
  s.type=type;if(!SND[id])LIB.push(s);SND[id]=s;return s}

/* ---------- Kick nachbauen ---------- */
function envOf(a,n=60,h=441){const e=[];for(let k=0;k<n;k++){let m=0;for(let i=k*h;i<(k+1)*h;i++)m=Math.max(m,Math.abs(a[i]||0));e.push(m)}const p=Math.max(...e)||1;return e.map(x=>x/p)}
function cloneKick(d){
  const a=filt(Float32Array.from(d),'lp',900),z=[];let pk=0;for(const x of a)pk=Math.max(pk,Math.abs(x));
  for(let i=1;i<a.length;i++)if(a[i-1]<0&&a[i]>=0||a[i-1]>=0&&a[i]<0)z.push(i-1+a[i-1]/(a[i-1]-a[i]));
  const pts=[];for(let i=1;i<z.length;i++){const f=SR/2/(z[i]-z[i-1]);let m=0;for(let j=z[i-1]|0;j<z[i];j++)m=Math.max(m,Math.abs(a[j]));if(m>pk*.06&&f<1500&&f>20)pts.push([(z[i]+z[i-1])/2/SR,f])}
  const tail=pts.slice(Math.floor(pts.length*.6)).map(p=>p[1]).sort((x,y)=>x-y),f1=clamp(tail[tail.length>>1]||50,25,250);
  let best=[1e9,200,.03];for(let s=.004;s<.12;s*=1.12)for(let f0=f1*1.05;f0<1200;f0*=1.08){let e=0;for(const[t,f]of pts)e+=Math.log2(f/(f1+(f0-f1)*Math.exp(-t/s)))**2;if(e<best[0])best=[e,f0,s]}
  const E=envOf(d);let bd=[1e9,.3,1];
  for(let dec=.03;dec<1.2;dec*=1.1)for(const dr of[1,1.5,2.2,3.2,4.6]){let e=0;for(let k=1;k<60;k++)e+=(E[k]-Math.tanh(dr*Math.exp(-k*.01/dec))/Math.tanh(dr))**2;if(e<bd[0])bd=[e,dec,dr]}
  const hi=filt(Float32Array.from(d.subarray(0,400)),'hp',3000);let c=0;for(const x of hi)c=Math.max(c,Math.abs(x));
  const k={f0:best[1],f1,sweep:best[2],dec:bd[1],click:clamp(c/pk,0,1),drive:bd[2]};
  const perr=Math.sqrt(best[0]/Math.max(1,pts.length)),eerr=Math.sqrt(bd[0]/59);
  k.score=Math.round(100*clamp(1-perr*.8-eerr*2,0,1));return k}
const KC={};function kickBuf(k){const id=[k.f0,k.f1,k.sweep,k.dec,k.click,k.drive].map(x=>x.toFixed(4)).join();if(!KC[id]){const ks=Object.keys(KC);if(ks.length>40)delete KC[ks[0]];KC[id]={id,d:kickSynth(k)}}return KC[id]}

/* ---------- Zustand ---------- */
const PD={vol:0,pan:0,pitch:0,att:0,dec:1,punch:0,drive:0,crush:0,hp:20,cut:20000,res:.7,rev:0,dly:0,duck:0,choke:0,mix2:.7,start:0,path:null,pb:16};
const newPad=(type,s)=>({type,s,s2:null,ks:null,m:0,so:0,lk:0,...PD,vol:T[type][3],choke:type=='hat'||type=='open'?1:0});
const newLane=()=>({len:0,st:Array(64).fill(null)});
const newPat=n=>({bars:2,ln:Array.from({length:n},newLane)});
const step=(v=.85,o)=>({v,c:1,r:1,n:0,p:0,a:0,w:0,...o});
const WHEN=['Immer','1:2','2:2','1:3','2:3','3:3','1:4','2:4','3:4','4:4','nicht 1.'];
const whenOk=(w,c)=>{if(!w)return true;if(w==10)return c>0;const[x,y]=WHEN[w].split(':');return c%y==x-1};
const patLen=p=>p.bars*16,laneLen=(p,l)=>p.ln[l].len||patLen(p);
const isEmpty=p=>p.ln.every(l=>l.st.every(x=>!x));

/* Alle Schläge eines 16tel-Schritts; gemeinsam für Live, Export und MIDI */
const emit=(out,l,s,sw,rnd,f,kick)=>{for(let k=0;k<s.r;k++){let o=sw+s.n+k/s.r,v=s.v*(s.r>1?.7+.3*(k+1)/s.r:1);if(f){o+=(rnd()-.5)*.2*f*(kick?.25:1)+(kick?0:.05*f);v=clamp(v*(1+(rnd()-.5)*.8*f*(kick?.4:1)),.05,1)}out.push({l,o,v,p:s.p,a:s.a})}};
function hits(S,pi,abs,rnd,sec,f=0){
  const P=S.pats[pi],out=[],solo=S.pads.some(p=>p.so),sw=abs%2?S.swing/200:0;
  const bar=sec?Math.floor(abs/16):0,fill=sec&&sec.fill&&bar==sec.bars-1&&abs%16>=(sec.fill==2?8:12);
  let roll=S.pads.findIndex(p=>p.type=='snare');if(roll<0)roll=S.pads.findIndex(p=>p.type=='clap');
  P.ln.forEach((L,l)=>{const pad=S.pads[l];if(!pad||pad.m||solo&&!pad.so)return;
    if(sec&&sec.mute.includes(l)&&!(l==roll&&(fill||sec.build)))return;
    if(l==roll&&sec&&sec.build){const g=Math.floor(abs/(sec.bars*16)*4),ev=[4,2,1,1][g];if(abs%ev==0){const n=g==3?2:1;for(let k=0;k<n;k++)out.push({l,o:k/n,v:.35+.6*abs/(sec.bars*16),p:abs/(sec.bars*16)*5,a:0})}return}
    if(fill){if(l==roll){const k=abs%4;out.push({l,o:0,v:.5+k*.15,p:0,a:0});if(k==3)out.push({l,o:.5,v:.9,p:0,a:0})}if(l==roll||pad.type=='hat'||pad.type=='open')return}
    const n=laneLen(P,l),s=L.st[abs%n];if(!s||!whenOk(s.w,Math.floor(abs/n))||s.c<1&&rnd()>s.c)return;
    emit(out,l,s,sw,rnd,f,pad.type=='kick')});
  return out}
const songBars=S=>S.song.flatMap((e,i)=>Array.from({length:e.bars},(_,b)=>({e,i,b})));

/* ---------- Kampf: Kondition, Gewicht, Sparring, Kombos, K.O. ---------- */
// Kondition: ermüdet über 32 Takte bis zum eingestellten Wert
const fatigue=(S,bar)=>S.cond?S.cond*(.3+.7*Math.min(1,bar/32)):0;
// Gewichtsklasse: formt alle Pads gemeinsam, ohne deren Einstellungen zu verändern
function heft(p,w){if(!w)return p;const hi='hat open shaker cymbal'.includes(p.type),u=-w;return w>0?{...p,vol:p.vol<=-48?p.vol:p.vol-4*w,pitch:p.pitch-(hi?1.5:3)*w,dec:Math.min(1,p.dec*(1+.5*w)),punch:Math.min(1,p.punch+.35*w),drive:Math.min(1,p.drive+(hi?.06:.22)*w)}:{...p,vol:p.vol<=-48?p.vol:p.vol+4*u,pitch:p.pitch+(hi?2:4)*u,dec:p.dec*(1-.45*u),drive:p.drive*(1-u),hp:Math.max(p.hp,20*5**u)}}
// Ring-Fahrt: Stelle auf dem Pfad (hin und zurück) an Schritt g -> [Klang, nächster Klang, Mischung]
function travel(p,g){const n=p.path.length,q=(g/16/p.pb)%1,x=(1-Math.abs(2*q-1))*(n-1),i=Math.min(n-2,Math.floor(x));return[i,i+1,x-i]}
const findPad=(S,...ts)=>{for(const t of ts){const i=S.pads.findIndex(p=>p.type==t&&!p.m);if(i>=0)return i}return-1};
const TIME=['hat','open','shaker','cymbal'];
// Antwort des Gegners auf Takt r0 des Patterns. k: 0 Techniker, 1 Puncher, 2 Tänzer
function counter(S,pi,r0,k,seed){
  const P=S.pats[pi],r=rng(seed),N=S.pads.length,at=(l,i)=>P.ln[l].st[(r0*16+i)%laneLen(P,l)],out=S.pads.map(()=>Array(16).fill(null));
  const K=findPad(S,'kick'),B=findPad(S,'snare','clap'),C=findPad(S,'rim','perc','tom','bell'),D=findPad(S,'perc','tom','bell','rim'),O=findPad(S,'open');
  const put=(l,i,v,o)=>{if(l>=0)out[l][i%16]=step(v,o)},copy=(l,i,o)=>out[l][i]={...at(l,i),w:0,...o};
  const occ=Array(16).fill(0);for(let l=0;l<N;l++)if(!TIME.includes(S.pads[l].type))for(let i=0;i<16;i++)if(at(l,i))occ[i]=1;
  const sc=occ.map((_,i)=>{let d=8;for(let j=0;j<16;j++)if(occ[j])d=Math.min(d,Math.abs(i-j),16-Math.abs(i-j));return i?d+(i%2?0:.2)+r()*.5:-1}),gap=sc.map((_,i)=>i).sort((a,b)=>sc[b]-sc[a]||a-b);
  for(let l=0;l<N;l++)for(let i=0;i<16;i++)if(at(l,i)&&TIME.includes(S.pads[l].type)&&(k!=1||i%4==2))copy(l,i);
  if(K>=0&&k!=1)for(let i=0;i<16;i++)if(at(K,i))copy(K,i);
  if(B>=0)for(let i=0;i<16;i++)if(at(B,i)&&(k!=2||i%8==4))copy(B,i,k==1?{v:1}:{});
  if(k==0){put(C,gap[0],.75);put(D,gap[1],.6);put(C,gap[2],.45)}
  if(k==1){put(K,0,1);put(K,gap[0],1);put(K,gap[1],.9);put(B,13,.6);put(B,14,.8);put(B,15,1,{r:2})}
  if(k==2){let n=0;for(let l=0;l<N;l++)if(l!=K&&!TIME.includes(S.pads[l].type))for(let i=0;i<16;i++)if(at(l,i))put(n++%2?D:C,i+3,at(l,i).v*.85,{n:.06});
    for(let i=0;i<16;i++)if(B>=0&&!out[B][i]&&r()<.35)put(B,i,.22+r()*.2);for(let i=2;i<16;i+=4)if(r()<.6)put(O,i,.6)}
  if(K>=0&&!out[K][0])put(K,0,.95);
  return out}
// Kombos sind nach Trommelart notiert und passen dadurch auf jedes Kit
const FAM={kick:['kick','tom'],snare:['snare','clap','rim'],clap:['clap','snare','rim'],hat:['hat','shaker','open'],open:['open','cymbal','hat'],rim:['rim','perc','snare'],perc:['perc','rim','tom'],shaker:['shaker','hat'],tom:['tom','perc','kick'],bell:['bell','perc','rim'],cymbal:['cymbal','open']};
const roll16=(t,n,d,a,b)=>Array.from({length:n},(_,i)=>[t,i*d,a+(b-a)*i/(n-1),0]);
const COMBOS=()=>[{name:'1-2',len:4,h:[['rim',0,.8,0],['snare',1,1,0]]},{name:'1-2-Haken',len:4,h:[['rim',0,.75,0],['snare',1,.85,0],['clap',3,1,0]]},{name:'Körper-Kopf',len:4,h:[['kick',0,.9,0],['kick',1.5,.8,0],['snare',3,1,0]]},{name:'Uppercut',len:4,h:[['tom',0,.7,-5],['tom',1,.8,0],['tom',2,.9,5],['snare',3,1,0]]},
  {name:'Deckung',len:4,h:roll16('hat',8,.5,.35,.9)},{name:'Konter',len:4,h:[['rim',.5,.7,0],['perc',1.5,.85,0],['snare',2.5,.9,0],['kick',3,1,0]]},{name:'Wirbel',len:8,h:roll16('snare',16,.5,.25,1)},{name:'Serie',len:16,h:[['kick',0,1,0],['rim',2,.7,0],['snare',3,.8,0],['kick',5,.8,0],['tom',6,.8,-3],['tom',7,.85,2],['snare',8,.95,0],['kick',10,.9,0],['perc',11,.7,0],...roll16('snare',4,1,.6,1).map(x=>[x[0],x[1]+12,x[2],0])]}];
const comboHits=(S,c)=>c.h.map(([t,o,v,p])=>({l:findPad(S,...(FAM[t]||[t])),o,v,p,a:0})).filter(h=>h.l>=0);
/* Ein Schritt mit allem. n: laufender Schritt, F: Live-Zustand {want,cb,ko,ks,k,quiet} oder null (Export ohne Live-Teile) */
function seqStep(S,n,song,rnd,F){
  let pi=S.cur,abs=n,bi=-1,who=0,hs;const f=fatigue(S,n>>4),R={drop:false};
  if(song&&S.song.length){const b=songBars(S),x=b[(n>>4)%b.length];pi=x.e.pat;abs=x.b*16+n%16;bi=x.i;hs=hits(S,pi,abs,rnd,x.e,f)}
  else if(F&&S.spar&&S.spar.on){const b=n>>4,rd=b>>1;abs=rd*16+n%16;if(b&1){who=1;hs=[];const solo=S.pads.some(p=>p.so);counter(S,pi,rd,S.spar.k,S.spar.seed+rd*101).forEach((L,l)=>{const s=L[n%16],p=S.pads[l];if(s&&!p.m&&!(solo&&!p.so)&&!(s.c<1&&rnd()>s.c))emit(hs,l,s,n%2?S.swing/200:0,rnd,f,p.type=='kick')})}else hs=hits(S,pi,abs,rnd,null,f)}
  else hs=hits(S,pi,abs,rnd,null,f);
  if(F){const b=n%16;
    if(F.want!=null&&n%4==0){F.cb={c:F.want,s:n};R.combo=F.want;F.want=null}
    if(F.cb){const d=n-F.cb.s,c=S.combos[F.cb.c];if(!c||d>=c.len||d<0)F.cb=null;else{const ch=comboHits(S,c);hs=hs.filter(h=>!ch.some(x=>x.l==h.l));for(const x of ch)if(Math.floor(x.o)==d)hs.push({...x,o:x.o-d+(n%2?S.swing/200:0)})}}
    if(F.ko&&F.ks==null)F.ks=n;
    if(F.ks!=null){
      if(F.quiet&&b==0){F.ks=null;F.quiet=false;F.k=0;if(F.ko==2)F.ko=0;R.drop=true;const K=findPad(S,'kick');if(K>=0){hs=hs.filter(h=>h.l!=K);hs.push({l:K,o:0,v:1,p:0,a:0})}hs.push({l:-2,o:0,v:1,p:0,a:0})}
      else{F.k=Math.min(1,(n-F.ks+1)/32);if(F.ko==2&&b>=12)F.quiet=true;
        if(F.quiet)hs=[];else{const k=F.k,q=Math.min(3,Math.floor(k*4)),ev=[4,2,1,1][q],l=findPad(S,'snare','clap','rim','perc');hs=hs.filter(h=>h.l!=l&&!(k>.5&&S.pads[h.l].type=='kick'));if(l>=0&&n%ev==0)for(let j=0;j<(q==3?2:1);j++)hs.push({l,o:j/(q==3?2:1),v:.35+.6*k,p:7*k,a:0})}}}}
  for(const h of hs)h.g=n;
  return{hs,pi,abs,bi,who,f,k:F?F.k||0:0,quiet:!!(F&&F.quiet),drop:R.drop,combo:R.combo}}
const BOOM={f0:260,f1:36,sweep:.045,dec:.75,click:1,drive:3.5};

/* ---------- Audio-Graph (Live und Offline identisch) ---------- */
let IR=null;
function impulse(){if(IR)return IR;const n=SR*1.8|0,r=rng(3);IR=[0,1].map(()=>{const a=new Float32Array(n);let y=0;for(let i=0;i<n;i++){const t=i/n;y+=(r()*2-1-y)*(.75-.6*t);a[i]=y*(1-t)**3.2*.5}return a});return IR}
function curve(drive,crush){if(!drive&&!crush)return null;const n=4097,c=new Float32Array(n),k=1+drive*drive*24,q=crush?2**(8-crush*6.5):0,g=1/Math.tanh(k)*(1-drive*.45);for(let i=0;i<n;i++){let x=i/(n-1)*2-1;if(drive)x=Math.tanh(k*x)*g;if(q)x=Math.round(x*q)/q;c[i]=x}return c}
function makeGraph(ctx,S,stem){
  const G={ctx,pads:[],last:{},bufs:new WeakMap()},N=(t,o={})=>{const n=ctx['create'+t]();for(const k in o)n[k]&&n[k].setValueAtTime?n[k].value=o[k]:n[k]=o[k];return n};
  G.sum=N('Gain');G.lo=N('BiquadFilter',{type:'lowshelf',frequency:160});G.hi=N('BiquadFilter',{type:'highshelf',frequency:4500});G.dr=N('WaveShaper');G.cmp=N('DynamicsCompressor',{ratio:3,attack:.012,release:.16,knee:8});G.lim=N('DynamicsCompressor',{threshold:-2,ratio:20,attack:.001,release:.07,knee:0});G.out=N('Gain');
  G.dry=N('Gain');G.dry.connect(G.sum);G.ksend=N('Gain',{gain:0});G.dry.connect(G.ksend);G.kh=N('BiquadFilter',{type:'highpass',frequency:10});G.gate=N('Gain');
  if(stem)G.sum.connect(ctx.destination);else G.sum.connect(G.kh).connect(G.gate).connect(G.lo).connect(G.hi).connect(G.dr).connect(G.cmp).connect(G.lim).connect(G.out).connect(ctx.destination);
  G.rev=N('Convolver');const b=ctx.createBuffer(2,impulse()[0].length,SR);IR.forEach((a,i)=>b.copyToChannel(a,i));G.rev.buffer=b;G.rin=N('BiquadFilter',{type:'highpass',frequency:180});G.rin.connect(G.rev).connect(G.sum);G.ksend.connect(G.rin);
  G.dly=ctx.createDelay(2);G.fb=N('Gain');G.dhp=N('BiquadFilter',{type:'bandpass',frequency:1400,Q:.4});G.dly.connect(G.dhp).connect(G.fb).connect(G.dly);G.dhp.connect(G.sum);
  G.addPad=()=>{const p={in:N('Gain'),sh:N('WaveShaper'),hp:N('BiquadFilter',{type:'highpass'}),lp:N('BiquadFilter',{type:'lowpass'}),vol:N('Gain'),duck:N('Gain'),pan:N('StereoPanner'),rv:N('Gain'),dl:N('Gain')};
    p.in.connect(p.sh).connect(p.hp).connect(p.lp).connect(p.vol).connect(p.duck).connect(p.pan);p.pan.connect(G.dry);p.pan.connect(p.rv).connect(G.rin);p.pan.connect(p.dl).connect(G.dly);G.pads.push(p)};
  G.apply=S=>{G.S=S;while(G.pads.length<S.pads.length)G.addPad();
    S.pads.forEach((d0,i)=>{const d=heft(d0,S.weight),p=G.pads[i],k=d.drive+'_'+d.crush;if(p.k!=k){p.sh.curve=curve(d.drive,d.crush);p.k=k}
      p.hp.frequency.value=d.hp;p.lp.frequency.value=d.cut;p.lp.Q.value=20*Math.log10(d.res);p.vol.gain.value=d.vol<=-48?0:10**(d.vol/20);p.pan.pan.value=d.pan;p.rv.gain.value=d.rev;p.dl.gain.value=d.dly});
    const m=S.master;const tn=clamp(m.tone-.3*(S.weight||0),-1.3,1.3),md=m.drive*.6+.3*(G.tire||0);G.lo.gain.value=-tn*7;G.hi.gain.value=tn*7;if(G.dk!=md){G.dr.curve=curve(md,0);G.dk=md}G.cmp.threshold.value=-m.comp*28;G.out.gain.value=10**(m.vol/20);G.fb.gain.value=m.fb;G.dly.delayTime.value=60/S.bpm/4*3};
  G.buf=s=>{let b=G.bufs.get(s.d);if(!b){b=ctx.createBuffer(1,s.d.length,SR);b.copyToChannel(s.d,0);G.bufs.set(s.d,b)}return b};
  G.perf=(r,t)=>{t=Math.max(t,ctx.currentTime);const T=(a,v,c)=>c?a.setTargetAtTime(v,t,c):a.setValueAtTime(v,t);
    if(r.drop){for(const a of[G.kh.frequency,G.ksend.gain,G.gate.gain])a.cancelScheduledValues(t);T(G.kh.frequency,10);T(G.ksend.gain,0);T(G.gate.gain,1)}
    else if(r.k||G.kk){T(G.kh.frequency,r.k?20*45**r.k:10,.05);T(G.ksend.gain,r.k*.4,.05);T(G.gate.gain,r.quiet?0:1,.006)}
    G.kk=r.k;const f=Math.round(r.f*20)/20;if(f!=(G.tire||0)){G.tire=f;G.apply(G.S)}};
  G.play=(S,h,t)=>{t=Math.max(t,ctx.currentTime);
    if(h.l<0){const n=ctx.createBufferSource(),g=ctx.createGain();n.buffer=G.buf(kickBuf(BOOM));g.gain.value=.9;n.connect(g).connect(G.sum);n.start(t);return}
    const d=heft(S.pads[h.l],S.weight),p=G.pads[h.l],tr=d.path&&d.path.length>1&&travel(d,h.g||0);
    const lays=tr?[[SND[d.path[tr[0]]],Math.cos(tr[2]*Math.PI/2)],[SND[d.path[tr[1]]],Math.sin(tr[2]*Math.PI/2)]].filter(x=>x[0]):[[d.ks?kickBuf(d.ks):SND[d.s],1]];if(!tr&&d.s2&&SND[d.s2])lays.push([SND[d.s2],d.mix2]);if(!lays.length)return;if(!lays[0][0])return;
    const g=ctx.createGain(),v=h.v**1.6,e=g.gain;let dur=0;
    let out=g;if(h.a){out=ctx.createStereoPanner();out.pan.value=h.a;g.connect(out)}out.connect(p.in);
    for(const[s,m]of lays){const n=ctx.createBufferSource(),b=G.buf(s),o=d.start*b.duration*.8,q=2**((d.pitch+h.p)/12);n.buffer=b;n.playbackRate.value=q;const lg=ctx.createGain();lg.gain.value=m;n.connect(lg).connect(g);n.start(t,o);dur=Math.max(dur,(b.duration-o)/q)}
    const at=Math.max(.0005,d.att),pk=v*(1+d.punch*1.6);e.setValueAtTime(0,t);e.linearRampToValueAtTime(pk,t+at);if(d.punch)e.setTargetAtTime(v,t+at,.012);
    if(d.dec<1){const len=Math.max(.02,dur*d.dec**1.6);e.setTargetAtTime(0,t+at+len*.35+(d.punch?.02:0),len*.22)}
    if(d.choke){const o=G.last[d.choke];if(o&&o.t<t-.001)o.g.gain.setTargetAtTime(0,t,.006);G.last[d.choke]={g,t}}
    if(d.type=='kick')S.pads.forEach((q,i)=>{if(q.duck&&i!=h.l){const u=G.pads[i].duck.gain,D=60/S.bpm*.7;u.cancelScheduledValues(t);u.setValueAtTime(1,t);u.linearRampToValueAtTime(1-q.duck,t+.004);u.linearRampToValueAtTime(1,t+D)}})};
  G.apply(S);return G}

/* ---------- Rendern und Dateien ---------- */
async function render(S,{song=false,lane=-1}={}){
  const st=60/S.bpm/4,bars=song?songBars(S):null,n=song?bars.length*16:patLen(S.pats[S.cur])*2,tail=song?2.5:.1;
  const c=new OfflineAudioContext(2,Math.ceil((n*st+tail)*SR),SR),stem=lane>=0,G=makeGraph(c,S,stem),r=rng(42);
  for(let i=0;i<n;i++){const q=seqStep(S,i,song,r,null),hs=q.hs;G.tire=0;
    for(const h of hs){if(stem&&h.l!=lane){if(S.pads[h.l].type=='kick'&&S.pads[lane].duck){const t=Math.max(0,(i+h.o)*st),u=G.pads[lane].duck.gain;u.setValueAtTime(1,t);u.linearRampToValueAtTime(1-S.pads[lane].duck,t+.004);u.linearRampToValueAtTime(1,t+60/S.bpm*.7)}continue}G.play(S,h,Math.max(0,(i+h.o)*st))}}
  const b=await c.startRendering(),lat=stem?0:Math.round(.012*SR),half=Math.round(n/2*st*SR); // zwei Durchläufe, zweiten behalten: Hallfahnen sind eingewickelt
  return[0,1].map(k=>{const d=b.getChannelData(k);return song?d.slice(lat):d.slice(half+lat,half+lat+half)})}
function wav(ch){const n=ch[0].length,b=new DataView(new ArrayBuffer(44+n*6)),s=(o,t)=>[...t].forEach((c,i)=>b.setUint8(o+i,c.charCodeAt(0)));s(0,'RIFF');b.setUint32(4,36+n*6,true);s(8,'WAVEfmt ');b.setUint32(16,16,true);b.setUint16(20,1,true);b.setUint16(22,2,true);b.setUint32(24,SR,true);b.setUint32(28,SR*6,true);b.setUint16(32,6,true);b.setUint16(34,24,true);s(36,'data');b.setUint32(40,n*6,true);
  let o=44;for(let i=0;i<n;i++)for(const c of ch){const v=Math.round(clamp(c[i],-1,1)*8388607);b.setUint8(o++,v&255);b.setUint8(o++,v>>8&255);b.setUint8(o++,v>>16&255)}return new Uint8Array(b.buffer)}
function midi(S,song){const ev=[],bars=song?songBars(S):null,n=song?bars.length*16:patLen(S.pats[S.cur]),r=rng(42);
  for(let i=0;i<n;i++){for(const h of seqStep(S,i,song,r,null).hs){const t=Math.max(0,Math.round((i+h.o)*120)),k=T[S.pads[h.l].type][2];ev.push([t,0x99,k,clamp(Math.round(h.v*127),1,127)],[t+50,0x89,k,0])}}
  ev.sort((a,b)=>a[0]-b[0]||a[1]-b[1]);const vl=x=>{const o=[x&127];while(x>>=7)o.unshift(x&127|128);return o},us=Math.round(6e7/S.bpm),d=[0,255,81,3,us>>16&255,us>>8&255,us&255];let l=0;for(const[t,...m]of ev){d.push(...vl(t-l),...m);l=t}d.push(...vl(Math.max(0,n*120-l)),255,47,0);
  return new Uint8Array([77,84,104,100,0,0,0,6,0,0,0,1,1,224,77,84,114,107,d.length>>>24,d.length>>16&255,d.length>>8&255,d.length&255,...d])}
function zip(files){const tb=Array.from({length:256},(_,n)=>{for(let k=0;k<8;k++)n=n&1?0xEDB88320^n>>>1:n>>>1;return n>>>0}),parts=[],cd=[];let off=0;
  for(const[name,d]of files){let c=~0;for(let i=0;i<d.length;i++)c=tb[(c^d[i])&255]^c>>>8;c=~c>>>0;const nm=new TextEncoder().encode(name),H=(sig,x)=>{const v=new DataView(new ArrayBuffer(x?46:30));let o=x?6:4;v.setUint32(0,sig,true);if(x)v.setUint16(4,20,true);v.setUint16(o,20,true);v.setUint16(o+2,2048,true);v.setUint16(o+8,33,true);v.setUint32(o+10,c,true);v.setUint32(o+14,d.length,true);v.setUint32(o+18,d.length,true);v.setUint16(o+22,nm.length,true);if(x)v.setUint32(42,off,true);return new Uint8Array(v.buffer)};
    cd.push(H(0x02014b50,1),nm);const h=H(0x04034b50);parts.push(h,nm,d);off+=h.length+nm.length+d.length}
  const cl=cd.reduce((a,x)=>a+x.length,0),e=new DataView(new ArrayBuffer(22));e.setUint32(0,0x06054b50,true);e.setUint16(8,files.length,true);e.setUint16(10,files.length,true);e.setUint32(12,cl,true);e.setUint32(16,off,true);return new Blob([...parts,...cd,new Uint8Array(e.buffer)],{type:'application/zip'})}

/* ---------- Loop / Beatbox erkennen ---------- */
// Merkmale eines Anschlags: 14 Frequenzbänder, relativ zum Loop, zum Anschlag und ihr Ausklang
const BE=Array.from({length:15},(_,i)=>Math.max(i+1,Math.round(1*(372)**(i/14))));
function bandMap(d,H,n){const A=[];for(let i=0;i<n;i++){const p=spec(d,i*H-512);A.push(Array.from({length:14},(_,k)=>{let s=0;for(let j=BE[k];j<Math.max(BE[k]+1,BE[k+1]);j++)s+=p[j];return Math.sqrt(s)}))}const mx=Array(14).fill(1e-9);for(const r of A)r.forEach((v,k)=>mx[k]=Math.max(mx[k],v));return{A,mx}}
function onsetF({A,mx},i){const n=A.length,g=j=>A[clamp(j,0,n-1)],f=[],df=[];for(let k=0;k<14;k++)df.push(Math.max(0,Math.max(g(i)[k],g(i+1)[k],g(i+2)[k])-Math.min(g(i-4)[k],g(i-5)[k])));const t=df.reduce((a,b)=>a+b,1e-9);
  for(let k=0;k<14;k++)f.push(Math.log(df[k]/mx[k]+.02));for(let k=0;k<14;k++)f.push(Math.log(df[k]/t+.005));for(let k=0;k<14;k++)f.push(Math.min(1.5,g(i+18)[k]/(Math.max(g(i+1)[k],g(i+2)[k])+1e-6)));return f}
function net(f){const h=NET.b1.map((b,j)=>Math.max(0,f.reduce((a,x,i)=>a+(x-NET.m[i])/NET.s[i]*NET.w1[i][j],b)));return NET.b2.map((b,j)=>1/(1+Math.exp(-h.reduce((a,x,i)=>a+x*NET.w2[i][j],b))))}
function detect(d,{bpm=0,bars=0,mouth=false,collect=false}={}){
  const H=220,W=1024,n=Math.floor(d.length/H),B=[[],[],[]],lim=[[1,3],[5,60],[150,470]];
  for(let i=0;i<n;i++){const p=spec(d,i*H-W/2);lim.forEach(([a,b],k)=>{let s=0;for(let j=a;j<=b;j++)s+=p[j];B[k].push(Math.sqrt(s))})}
  const mx=B.map(b=>Math.max(1e-9,...b)),all=[];
  // Anstieg pro Band; Onset = lokales Maximum
  const fl=B.map((b,k)=>b.map((v,i)=>Math.max(0,v-Math.min(b[i-3]??0,b[i-4]??0))/mx[k])),tot=fl[0].map((_,i)=>fl[0][i]+fl[1][i]+fl[2][i]);
  const mt=Math.max(...tot);
  for(let i=0;i<n;i++){if(tot[i]<mt*(mouth?.12:.06))continue;let ok=true;for(let j=Math.max(0,i-8);j<=i+8&&ok;j++)if(tot[j]>tot[i]||tot[j]==tot[i]&&j<i)ok=false;if(!ok)continue;
    const e=fl.map(f=>Math.max(...f.slice(Math.max(0,i-3),i+4))),nw=k=>B[k][Math.min(n-1,i+18)]/(B[k][Math.min(n-1,i+2)]||1);
    all.push({t:Math.max(0,(i-2.5)*H/SR),e,s:nw(2),raw:B.map(b=>b[Math.min(n-1,i+1)]),i})}
  const bm=mouth||typeof NET=='undefined'?null:bandMap(d,H,n);if(collect)return{all,bm:bandMap(d,H,n)};
  const dur=d.length/SR;
  if(!bpm){let best=1e9;for(const b of[1,2,4,8]){const q=b*240/dur;if(q<68||q>185||b>4)continue;const s=60/q/4;let e=0,w=0;for(const o of all){const x=o.t/s,m=Math.max(...o.e);e+=Math.abs(x-Math.round(x))*m;w+=m}e=e/(w||1)+Math.abs(Math.log2(q/120))*.12;if(e<best){best=e;bpm=q;bars=b}}if(!bpm){bars=clamp(Math.round(dur/2),1,4);bpm=clamp(bars*240/dur,60,200)}}
  const s=60/bpm/4,tot2=bars*16;let sh=0;
  if(mouth&&all.length){let c=0,q=0;for(const o of all){const a=o.t/s*2*Math.PI;c+=Math.cos(a);q+=Math.sin(a)}sh=Math.atan2(q,c)/2/Math.PI*s}
  const res={kick:[],snare:[],hat:[],open:[],perc:[]};
  for(const o of all){const x=(o.t-sh)/s,i=Math.round(x),v=e=>clamp(.4+.6*Math.sqrt(e),.3,1),n=clamp(x-i,-.45,.45);if(i<0||i>=tot2)continue;
    const put=(k,e)=>res[k].push({i,n:Math.abs(n)<.06?0:+n.toFixed(2),v:v(e),t:o.t}),[L,M,Hh]=o.e;
    if(mouth){const q=o.raw,S=q[0]+q[1]+q[2];q[2]>S*.45?put(o.s>.45?'open':'hat',Hh):q[0]>q[1]*.55?put('kick',L):put('snare',M);continue}
    const q=net(onsetF(bm,o.i));if(q[0]>.5)put('kick',L);if(q[1]>.5)put('snare',Math.max(M,Hh*.7));if(q[2]>.5||q[3]>.5)put(q[3]>q[2]?'open':'hat',Hh);if(q[4]>.5&&q[1]<=.5)put('perc',M)}
  for(const k in res){const m={};res[k]=res[k].filter(h=>!m[h.i]&&(m[h.i]=1))}
  return{bpm:Math.round(bpm*10)/10,bars,res}}

/* ---------- Beat-Generator ---------- */
// x laut, o mittel, g Ghost, . Pause; r Ratsche; ? mit Wahrscheinlichkeit
const ST={
 house:{w:/house|disco|ibiza/,bpm:[120,127],sw:[8,26],l:'kick clap hat open rim perc shaker snare',b:{kick:['x...x...x...x...'],clap:['....x.......x...'],hat:['g.o.g.o.g.o.g.o.','gog.gog.gog.gogo'],open:['..x...x...x...x.'],rim:['...o..?...o.....','.....o..o....?..'],perc:['..o..o....o..?..','...o..o.o.....o.'],shaker:['gogogogogogogogo'],snare:['...............?','................']}},
 techno:{w:/techno|industrial|rave|hard/,bpm:[130,142],sw:[0,8],l:'kick clap hat open rim perc tom shaker',b:{kick:['x...x...x...x...'],clap:['............x...','....x.......x...'],hat:['..o...o...o...o.','gggogggogggogggo'],open:['..x...x...x...x.'],rim:['..o..o..o..o..o.','...o...?..o....o'],perc:['.o..o..o.o..o..o','......o.....?.o.'],tom:['.......o.....o.g','..g..g..g..g..g.'],shaker:['g.g.g.g.g.g.g.g.']}},
 hiphop:{w:/hip.?hop|boom.?bap|lo.?fi|rap/,bpm:[82,95],sw:[24,44],l:'kick snare hat open rim perc shaker clap',b:{kick:['x..o...x..x.....','x......o.xo...?.','x.....x...x..o..'],snare:['....x..g.g..x...','....x.......x..g'],hat:['o.o.o.o.o.o.o.o.','o.ogo.o.o.ogo.oo'],open:['..............?.','..........o.....'],rim:['.......?........'],perc:['......o.......?.'],shaker:['................','g.g.g.g.g.g.g.g.'],clap:['....g.......g...']}},
 trap:{w:/trap|drill/,bpm:[136,150],sw:[0,6],l:'kick snare hat open rim perc bell clap',b:{kick:['x.....x...x.....','x..x......x..x..','x......x..x...x.'],snare:['........x.......'],clap:['........x.......'],hat:['o.o.o.r.o.o.o.o.','o.oro.o.o.o.r.r.','o.o.ooo.o.r.o.oo'],open:['..............?.','......o.........'],rim:['.....?.....o....'],perc:['...?......?..o..'],bell:['................','o..o..o.........']}},
 dnb:{w:/d.?n.?b|drum.?(and|&|n|und).?bass|jungle|breakbeat|breaks?\b/,bpm:[168,176],sw:[0,14],l:'kick snare hat open rim perc shaker cymbal',b:{kick:['x.........x.....','x.x.......xx....'],snare:['....x.......x...','....x..g.g..x..g'],hat:['o.o.o.o.o.o.o.o.','oogoo.googooo.go'],open:['..............o.','......?.........'],rim:['.......g..g....?'],perc:['...o.....?......'],shaker:['gggggggggggggggg'],cymbal:['................']}},
 garage:{w:/garage|2.?step|ukg/,bpm:[130,135],sw:[34,52],l:'kick snare hat open rim perc shaker clap',b:{kick:['x.........x.....','x......o..x.....'],snare:['....x.......x...'],clap:['....o.......o...'],hat:['..o.g.o...ogg.o.','g.o..go.g.o..goo'],open:['..x.......x.....','......x.......x.'],rim:['...o...o.....o..'],perc:['.......o.o....?.'],shaker:['gogogogogogogogo']}},
 electro:{w:/electro|elektro|breakdance|miami/,bpm:[124,132],sw:[0,8],l:'kick snare hat open bell clap tom rim',b:{kick:['x.....x...x.....','x..x..x...x..x..'],snare:['....x.......x...'],clap:['....o.......o..o'],hat:['oooooooooooooooo','o.ooo.ooo.ooo.oo'],open:['..............x.'],bell:['..o..o..o..o..o.','................','o.o..o.o..o.....'],tom:['...........o.o.o','................'],rim:['...o..o....o..o.']}},
 dub:{w:/dub|reggae|ambient|chill/,bpm:[110,122],sw:[10,24],l:'kick snare hat open rim perc shaker tom',b:{kick:['x...x...x...x...','x.......x.......'],snare:['............?...','................'],hat:['..o...o...o...o.'],open:['......?.......o.'],rim:['...o......?.....','......o.....o...'],perc:['.....o.....?....'],shaker:['g.gog.gog.gog.go'],tom:['..........o..?..']}},
 afro:{w:/afro|latin|tribal|amapiano|reggaeton|dembow/,bpm:[112,121],sw:[8,22],l:'kick rim hat open perc tom shaker clap',b:{kick:['x...x...x...x...','x...o...x...o...'],rim:['...x..x....x..x.','x..x..x...x.x...'],hat:['..o...o...o...o.'],open:['..o.......o.....'],perc:['..oo..o.o.oo..o.','o..o..o.o..o.o..'],tom:['......o..o....oo','...o......o..o..'],shaker:['oggooggooggooggo'],clap:['....g.......g...']}},
 minimal:{w:/minimal|deep|microhouse/,bpm:[122,127],sw:[12,30],l:'kick clap hat open rim perc shaker bell',b:{kick:['x...x...x...x...'],clap:['....o.......o...','............o...'],hat:['..o...o...o..go.'],open:['..........?.....'],rim:['.o....o....?.o..','...o..?.o.....o.'],perc:['.......o..o.....','..?....o.....o..'],shaker:['.g.g.g.g.g.g.g.g'],bell:['................','.....?..........']}}};
function generate(S,text,seed){
  const q=text.toLowerCase(),r=rng(seed),pick=a=>a[Math.floor(r()*a.length)],R=(a,b)=>a+(b-a)*r();
  const order=['dnb','minimal','garage','trap','hiphop','electro','afro','techno','dub','house'],known=order.find(k=>ST[k].w.test(q)),key=known||pick(Object.keys(ST)),st=ST[key];
  const has=re=>re.test(q),mood={b:.5,l:.5,d:0,rev:.06};
  if(has(/dunkel|dunkl|dark|warm|deep|tief/))mood.b=.2;if(has(/hell|bright|crisp|knackig/))mood.b=.82;
  if(has(/hart|hard|industrial|dreckig|dirty|brutal|punk|verzerrt/))mood.d=.4;if(has(/lo.?fi|90er|90s|vintage|alt|staubig/))mood.cr=.35;
  if(has(/hall|space|weit|ambient|dub/))mood.rev=.26;if(has(/trocken|dry|tight|kurz/)){mood.rev=0;mood.l=.2}if(has(/lang|boom|808/))mood.l=.8;
  const m=q.match(/(\d{2,3}(?:[.,]\d)?)\s*(?:bpm|schläge)/);let bpm=m?+m[1].replace(',','.'):Math.round(R(...st.bpm));if(!m){if(has(/langsam|slow/))bpm=Math.round(bpm*.88);if(has(/schnell|fast/))bpm=Math.round(bpm*1.1)}
  S.bpm=clamp(bpm,40,220);S.swing=has(/gerade|straight/)?0:Math.round(R(...st.sw));
  const P=S.pats[S.cur],roles=st.l.split(' '),was=S.pads.slice(),busy=has(/dicht|voll|busy|komplex|verrückt/),thin=has(/minimal|sparsam|reduziert|wenig/);
  const names={kick:/ohne (die |den )?(kick|bass ?drum)/,snare:/ohne (die )?snare/,clap:/ohne (den |die )?claps?/,hat:/ohne (die )?(hi.?)?hats?/,open:/ohne (die )?(open|(hi.?)?hats?)/,perc:/ohne (die )?perc/,shaker:/ohne (den )?shaker/,rim:/ohne (den )?rim/,tom:/ohne (die )?toms?/};
  // gesperrte Pads behalten; freie bekommen die noch fehlenden Rollen
  const need=roles.filter(t=>!was.some(p=>p.lk&&p.type==t));P.bars=2;
  for(let i=0;i<Math.max(8,was.length);i++){if(was[i]&&was[i].lk)continue;const t=need.shift();
    if(!t){if(was[i])P.ln[i]=newLane();continue}
    const c=LIB.filter(s=>s.type==t&&!s.own),own=LIB.filter(s=>s.type==t&&s.own),srt=k=>c.map(s=>s.pos[k]).sort((a,b)=>a-b),qb=srt(0),ql=srt(1),tb=qb[Math.floor(mood.b*(c.length-1))],tl=ql[Math.floor(mood.l*(c.length-1))];
    const good=c.sort((a,b)=>Math.hypot(a.pos[0]-tb,(a.pos[1]-tl)*.7)-Math.hypot(b.pos[0]-tb,(b.pos[1]-tl)*.7)).slice(0,14),sn=own.length&&r()<.4?pick(own):pick(good);
    const p=newPad(t,sn.id);if(t!='kick')p.rev=t=='hat'?mood.rev*.4:mood.rev*R(.6,1.6);if(mood.d)p.drive=t=='kick'||t=='perc'?mood.d:mood.d*.4;if(mood.cr&&t!='hat')p.crush=mood.cr*R(.4,1);
    if('rim perc bell shaker tom'.includes(t))p.pan=+R(-.45,.45).toFixed(2);if((t=='shaker'||t=='perc'||t=='open')&&/house|techno|minimal|dub/.test(key))p.duck=.35;if(t=='perc'||t=='rim')p.dly=r()<.4?+R(.1,.25).toFixed(2):0;
    S.pads[i]=p;for(const x of S.pats)while(x.ln.length<=i)x.ln.push(newLane());
    const L=P.ln[i]=newLane(),str=pick(st.b[t]);if(names[t]&&names[t].test(q)||thin&&'perc rim bell tom'.includes(t)&&r()<.5)continue;
    for(let k=0;k<32;k++){const c=str[k%16];let s=null;if(c=='x')s=step(R(.9,1));if(c=='o')s=step(R(.6,.8));if(c=='g')s=step(R(.28,.45));if(c=='?')s=step(R(.5,.75),{c:.5});if(c=='r')s=step(.75,{r:pick([2,3,4])});
      if(!s&&t!='kick'&&t!='clap'&&t!='cymbal'&&r()<(busy?.14:.035)&&str.includes('o'))s=step(R(.25,.45),{c:.6});
      if(s&&k>=28&&r()<.18&&'hat snare perc'.includes(t))s.r=2;if(s&&k>15&&r()<.05&&t!='kick'&&t!='clap')s=null;
      if(s&&t!='kick')s.n=+R(-.04,.05).toFixed(2);if(s)s.v=+s.v.toFixed(2);L.st[k]=s}}
  while(S.pads.length>8&&!S.pads[S.pads.length-1])S.pads.pop();
  return{key,known:!!known}}
function humanize(P,pads,r=Math.random){P.ln.forEach((L,l)=>{if(!pads[l]||pads[l].lk)return;const k=pads[l].type=='kick';L.st.forEach((s,i)=>{if(s){s.v=+clamp(s.v+(r()-.5)*(k?.06:.22),.1,1).toFixed(2);if(!k)s.n=+clamp(s.n+(r()-.5)*.1,-.45,.45).toFixed(2)}else if('snare hat rim perc'.includes(pads[l].type)&&i<P.bars*16&&L.st.some(x=>x)&&r()<.05)L.st[i]=step(.3,{c:.6})})})}
function euclid(n,k,rot){return Array.from({length:n},(_,i)=>(((i-rot)%n+n)%n*k)%n<k)}
const FORMS={club:[['Intro',8,'i'],['Aufbau',8,'v',1],['Drop',16,'a',1],['Break',8,'b'],['Build',4,'u'],['Drop 2',16,'a',2],['Outro',8,'i']],song:[['Intro',4,'i'],['Strophe',8,'v',1],['Refrain',8,'a',1],['Strophe 2',8,'v',1],['Refrain 2',8,'a',1],['Bridge',4,'b',2],['Refrain 3',8,'a',2],['Outro',4,'i']],hip:[['Intro',4,'b'],['Vers',16,'v',1],['Hook',8,'a',1],['Vers 2',16,'v',1],['Hook 2',8,'a',2],['Outro',4,'i']]};
function makeSong(S,form){const P=S.cur;let V=S.pats.findIndex((p,i)=>i!=P&&isEmpty(p));if(V<0)V=P;else{S.pats[V]=JSON.parse(JSON.stringify(S.pats[P]));humanize(S.pats[V],S.pads.map(p=>({...p,lk:0})),rng(9))}
  const keep={i:['kick','hat','shaker'],v:['kick','snare','clap','hat','shaker','rim'],a:Object.keys(T),b:['rim','perc','shaker','open','bell','tom','cymbal','hat'],u:['hat','shaker','perc','snare']};
  S.song=FORMS[form].map(([name,bars,k,fill=0])=>({name,bars,pat:k=='a'?V:P,fill,build:k=='u',mute:S.pads.map((p,i)=>keep[k].includes(p.type)?-1:i).filter(i=>i>=0)}))}
