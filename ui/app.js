// KN0CK0UT – Oberfläche und Live-Wiedergabe
const $=i=>document.getElementById(i),esc=s=>String(s).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const say=t=>$('msg').textContent=t,calm=matchMedia('(prefers-reduced-motion:reduce)').matches;
let S=null,sel=0,lay='v0',page=0,tab='form',ctx=null,G=null,playing=false,rec=false,songOn=false,block=0,asLayer=false,ready=false,clip=null,dl=null;
const eu={k:5,rot:0};
const PATN='ABCDEFGH';
const col=l=>T[S.pads[l].type][1],P=()=>S.pats[S.cur];
const sndName=p=>p.ks?'Kick-Synth':SND[p.s]?SND[p.s].name:T[p.type][0];

/* Verlauf + Speichern */
const U=[],Rr=[];let snap='';
const store=()=>{if(self.KO_BOOT)return;try{localStorage.setItem('knockout1',snap)}catch(e){}};
function commit(draw=true){const j=JSON.stringify(S);if(j!==snap){if(snap){U.push(snap);if(U.length>120)U.shift()}Rr.length=0;snap=j;store()}if(G)G.apply(S);if(draw)all();hist()}
function jump(a,b){if(!a.length)return;b.push(snap);snap=a.pop();S=JSON.parse(snap);sel=Math.min(sel,S.pads.length-1);block=Math.min(block,Math.max(0,S.song.length-1));if(!S.song.length)songOn=false;store();if(G)G.apply(S);all();hist()}
const hist=()=>{$('undo').disabled=!U.length;$('redo').disabled=!Rr.length};
$('undo').onclick=()=>jump(U,Rr);$('redo').onclick=()=>jump(Rr,U);

/* Audio */
function audio(){if(!ctx){ctx=new (window.AudioContext||webkitAudioContext)({latencyHint:'interactive'});G=makeGraph(ctx,S)}if(ctx.state!='running')ctx.resume();return ctx}
let pos=0,next=0,timer=0;const vis=[],hitAt=[],PF={};
function tick(){const st=60/S.bpm/4;if(next<ctx.currentTime-.3)next=ctx.currentTime+.05;
  while(next<ctx.currentTime+.2){const r=seqStep(S,pos,songOn,Math.random,PF);G.perf(r,next);
    for(const h of r.hs){const t=next+h.o*st;G.play(S,h,t);vis.push({t,l:h.l})}
    if(r.combo!=null)comboRec(r.combo,pos);
    vis.push({t:next,s:r.abs,pi:r.pi,bi:r.bi,g:pos,k:r.k,q:r.quiet,d:r.drop});pos++;next+=st}}
function start(){audio();if(playing)return;pos=0;if(songOn){let n=0;for(let i=0;i<block;i++)n+=S.song[i].bars;pos=n*16}next=ctx.currentTime+.08;vis.length=0;playing=true;tick();timer=setInterval(tick,30);$('play').textContent='Stopp';$('play').classList.add('on')}
function stop(){playing=false;clearInterval(timer);vis.length=0;calmDown();now=-1;document.querySelectorAll('.now').forEach(e=>e.classList.remove('now'));$('play').textContent='Start';$('play').classList.remove('on')}
$('play').onclick=()=>playing?stop():start();
$('rec').onclick=()=>{rec=!rec;$('rec').setAttribute('aria-pressed',rec);say(rec?'Aufnahme an: Start drücken und Pads spielen, die Schläge landen im Pattern.':'');if(rec&&songOn){songOn=false;drawSong()}};
function trig(l,v=.9){if(!ready||!S.pads[l])return;audio();G.play(S,{l,v,p:0,a:0,g:Math.max(0,pos)},ctx.currentTime+.002);hitAt[l]=performance.now();
  if(rec&&playing&&!songOn){const st=60/S.bpm/4,x=pos-(next-ctx.currentTime)/st,i=Math.round(x),k=recAt(l,i);if(k<0)return;P().ln[l].st[k]=step(v,{n:+clamp(x-i,-.45,.45).toFixed(2)});commit(false);drawGrid()}}
function audition(s){audio();const g=ctx.createGain(),n=ctx.createBufferSource();g.gain.value=10**(S.pads[sel].vol/20);n.buffer=G.buf(s);n.connect(g).connect(G.sum);n.start()}

/* Sequencer */
const LAY={v0:['Noten','Klicken setzt, Ziehen malt, senkrecht ziehen ändert die Lautstärke'],v:['Lautstärke','Balken senkrecht ziehen',0,1],c:['Chance','Wie oft der Schlag kommt',0,1],r:['Ratsche','1 bis 8 schnelle Wiederholungen',1,8],n:['Timing','Früher oder später als das Raster',-.45,.45],p:['Tonhöhe','In Halbtönen',-24,24],a:['Panorama','Links bis rechts',-1,1],w:['Wann','In welchem Durchlauf der Schlag kommt',0,10]};
const fmt={v:x=>Math.round(x*100),c:x=>Math.round(x*100)+'%',r:x=>x,n:x=>x>0?'+'+Math.round(x*100):Math.round(x*100),p:x=>x>0?'+'+x:x,a:x=>!x?'M':x<0?'L'+Math.round(-x*100):'R'+Math.round(x*100),w:x=>WHEN[x]};
function cell(l,i){const L=P().ln[l],n=laneLen(P(),l),s=L.st[i%n];let c='st'+(i>=n?' gh':''),b='',y='';if(s){let h=s.v*100,o=.35+.65*s.c,x=s.n*60;if(lay!='v0'){const[, ,a,z]=LAY[lay];h=12+88*(s[lay]-a)/(z-a);o=1;x=0;b=`<b>${fmt[lay](s[lay])}</b>`}else if(s.r>1)b=`<b>×${s.r}</b>`;else if(s.w)b=`<b>${s.w==10?'≠1':WHEN[s.w]}</b>`;y=`<i style="--h:${h}%;--o:${o};--x:${x}%"></i>${b}`}
  return`<button class="${c}" data-l="${l}" data-i="${i}" aria-label="${esc(T[S.pads[l].type][0])} Schritt ${i+1}${s?', an':''}">${y}</button>`}
function drawGrid(){const n=P().bars;if(page>=n)page=0;
  $('pats').innerHTML=S.pats.map((p,i)=>`<button data-pat="${i}" aria-pressed="${i==S.cur}" style="${isEmpty(p)?'opacity:.55':''}" aria-label="Pattern ${PATN[i]}">${PATN[i]}</button>`).join('');
  $('bars').innerHTML='<small style="align-self:center;margin-right:4px">Takt</small>'+Array.from({length:n},(_,i)=>`<button data-page="${i}" aria-pressed="${i==page}">${i+1}</button>`).join('')+`<button data-nb="-1" aria-label="Takt entfernen" ${n<2?'disabled':''}>−</button><button data-nb="1" aria-label="Takt hinzufügen" ${n>3?'disabled':''}>+</button>`;
  $('layers').innerHTML=Object.keys(LAY).map(k=>`<button data-lay="${k}" aria-pressed="${k==lay}">${LAY[k][0]}</button>`).join('');$('lhint').textContent=LAY[lay][1];$('cm').textContent=`Takt ${page+1} auf Taste ${lastC+1} legen`;
  $('grid').innerHTML=S.pads.map((p,l)=>`<div class="ln" style="--c:${col(l)}"><div class="hd"><button class="pad${l==sel?' sel':''}" data-pad="${l}" title="${esc(sndName(p))}">${esc(sndName(p))}</button><button data-f="m" data-l="${l}" aria-pressed="${!!p.m}" title="Stumm">M</button><button data-f="so" data-l="${l}" aria-pressed="${!!p.so}" title="Solo">S</button><button data-f="lk" data-l="${l}" aria-pressed="${!!p.lk}" title="Festhalten: bleibt beim Erzeugen unverändert" aria-label="Festhalten"><svg width="13" height="15" viewBox="0 0 13 15" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 7V4a3.5 3.5 0 017 0${p.lk?'v3':'v0'}"/><path d="M1 7h11v7H1z" fill="currentColor"/></svg></button></div><div class="cs">${Array.from({length:16},(_,i)=>cell(l,page*16+i)).join('')}</div></div>`).join('');now=-1}
const upd=(l,i)=>{const n=laneLen(P(),l);for(const e of document.querySelectorAll(`.st[data-l="${l}"]`))if(+e.dataset.i%n==i)e.outerHTML=cell(l,+e.dataset.i)};
let D=null;
const at=e=>{const c=e.target.closest?.('.st');return c&&{l:+c.dataset.l,i:+c.dataset.i%laneLen(P(),+c.dataset.l)}};
$('grid').addEventListener('pointerdown',e=>{const c=at(e);if(!c||e.button)return;e.preventDefault();$('grid').setPointerCapture(e.pointerId);const st=P().ln[c.l].st,s=st[c.i];D={...c,y:e.clientY,x:e.clientX,last:c.i};if(sel!=c.l)pick(c.l);
  if(lay=='v0'){if(s){D.m='wait';D.v=s.v}else{st[c.i]=step();D.m='new';D.v=.85;upd(c.l,c.i);if(!playing)trig(c.l,.85)}}else if(s){D.m='val';D.v=s[lay]}else D=null});
$('grid').addEventListener('pointermove',e=>{if(!D)return;const dy=D.y-e.clientY,st=P().ln[D.l].st;
  const row=document.querySelector(`.ln:nth-child(${D.l+1}) .cs`).getBoundingClientRect(),i=(page*16+clamp(Math.floor((e.clientX-row.left)/row.width*16),0,15))%laneLen(P(),D.l);
  if((D.m=='wait'||D.m=='new')&&Math.abs(dy)>9&&Math.abs(dy)>Math.abs(e.clientX-D.x)){D.m='vel'}
  else if((D.m=='wait'||D.m=='new')&&i!=D.i){D.m=D.m=='wait'?'erase':'paint';if(D.m=='erase'){st[D.i]=null;upd(D.l,D.i)}}
  if(D.m=='vel'){const s=st[D.i];s.v=+clamp(D.v+dy/90,.05,1).toFixed(2);upd(D.l,D.i)}
  if((D.m=='paint'||D.m=='erase')&&i!=D.last){D.last=i;st[i]=D.m=='paint'?st[i]||step():null;upd(D.l,i)}
  if(D.m=='val'){const[, ,a,z]=LAY[lay],s=st[D.i];let v=clamp(D.v+dy/110*(z-a),a,z);s[lay]='rpw'.includes(lay)?Math.round(v):+v.toFixed(2);upd(D.l,D.i)}});
const endD=()=>{if(!D)return;if(D.m=='wait'){P().ln[D.l].st[D.i]=null;upd(D.l,D.i)}D=null;commit(false);drawPats()};
$('grid').addEventListener('pointerup',endD);$('grid').addEventListener('pointercancel',endD);
const drawPats=()=>$('pats').querySelectorAll('button').forEach((b,i)=>b.style.opacity=isEmpty(S.pats[i])?.55:1);
$('grid').addEventListener('keydown',e=>{const c=at(e);if(!c)return;const st=P().ln[c.l].st,s=st[c.i],i=+e.target.dataset.i,f=()=>document.querySelector(`.st[data-l="${c.l}"][data-i="${i}"]`)?.focus();
  if(e.key=='Enter'){e.preventDefault();st[c.i]=s?null:step()}else if(s&&(e.key=='ArrowUp'||e.key=='ArrowDown')){e.preventDefault();const k=lay=='v0'?'v':lay,[, ,a,z]=LAY[k],d=(e.key=='ArrowUp'?1:-1)*('rpw'.includes(k)?1:.05);s[k]=+clamp(s[k]+d,a,z).toFixed(2)}else return;upd(c.l,c.i);commit(false);f()});
$('grid').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;const d=b.dataset;if(d.f){S.pads[d.l][d.f]^=1;commit()}});
$('grid').addEventListener('pointerdown',e=>{const b=e.target.closest('[data-pad]');if(b){pick(+b.dataset.pad);trig(sel)}});
$('grid').addEventListener('keyup',e=>{const b=e.target.closest('[data-pad]');if(b&&e.key=='Enter'){pick(+b.dataset.pad);trig(sel)}});
function pick(l){sel=l;document.querySelectorAll('.pad').forEach((b,i)=>b.classList.toggle('sel',i==l));if(tab=='master')tab='form';drawEd();drawTf()}
$('seq').addEventListener('click',e=>{const d=(e.target.closest('button')||{dataset:{}}).dataset;
  if(d.pat){S.cur=+d.pat;if(songOn){songOn=false;drawSong()}commit()}
  if(d.page){page=+d.page;drawGrid()}
  if(d.lay){lay=d.lay;drawGrid()}
  if(d.nb){const p=P(),o=p.bars;p.bars=clamp(o+ +d.nb,1,4);if(p.bars>o){if(p.ln.every(L=>L.st.slice(o*16,p.bars*16).every(x=>!x)))p.ln.forEach(L=>{for(let i=0;i<16;i++)L.st[o*16+i]=L.st[(o-1)*16+i]&&{...L.st[(o-1)*16+i]}});page=p.bars-1}commit()}});
$('addp').onclick=()=>{if(S.pads.length>15)return say('16 Pads sind das Maximum.');const ty=['tom','bell','cymbal','snare','perc'][S.pads.length%5],c=LIB.filter(s=>s.type==ty);S.pads.push(newPad(ty,c[Math.random()*c.length|0].id));S.pats.forEach(p=>p.ln.push(newLane()));sel=S.pads.length-1;commit()};
$('clr').onclick=()=>{P().ln.forEach((L,l)=>{if(!S.pads[l].lk)L.st.fill(null)});commit();say('Pattern geleert, festgehaltene Spuren sind geblieben.')};
$('cpy').onclick=()=>{clip=JSON.stringify(P());say(`Pattern ${PATN[S.cur]} kopiert.`)};
$('pst').onclick=()=>{if(!clip)return say('Erst ein Pattern kopieren.');const p=JSON.parse(clip);while(p.ln.length<S.pads.length)p.ln.push(newLane());S.pats[S.cur]=p;commit()};
$('hum').onclick=()=>{humanize(P(),S.pads);commit();say('Lautstärken und Timing leicht variiert, ein paar Ghost Notes dazu.')};

/* Regler */
const hz=x=>x>=1000?(x/1000).toFixed(1)+' kHz':Math.round(x)+' Hz',pc=x=>Math.round(x*100)+' %',db=x=>x<=-48?'aus':(x>0?'+':'')+x.toFixed(1)+' dB',ms=x=>x<1?Math.round(x*1000)+' ms':x.toFixed(2)+' s',st12=x=>(x>0?'+':'')+Math.round(x)+' HT',pn=x=>fmt.a(+x.toFixed(2));
// Schlüssel: Label, min, max, Standard, Anzeige, Verlauf (1 = logarithmisch, 2 = ganzzahlig)
const K={'p.pitch':['Tonhöhe',-24,24,0,st12,2],'p.start':['Startpunkt',0,1,0,pc],'p.att':['Anstieg',0,.2,0,ms],'p.dec':['Länge',.05,1,1,pc],'p.punch':['Punch',0,1,0,pc],'p.drive':['Zerre',0,1,0,pc],'p.crush':['Crush',0,1,0,pc],'p.mix2':['Ebene 2',0,1,.7,pc],'p.pb':['Fahrtdauer',1,32,16,x=>x+(x>1?' Takte':' Takt'),2],
'p.vol':['Pegel',-48,6,0,db],'p.pan':['Panorama',-1,1,0,pn],'p.hp':['Tiefen weg',20,8000,20,hz,1],'p.cut':['Höhen weg',150,20000,20000,hz,1],'p.res':['Resonanz',.7,10,.7,x=>x.toFixed(1),1],'p.rev':['Hall',0,1,0,pc],'p.dly':['Delay',0,1,0,pc],'p.duck':['Pumpen',0,1,0,pc],'p.choke':['Choke-Gruppe',0,4,0,x=>x?''+x:'aus',2],
'k.f1':['Grundton',25,250,50,hz,1],'k.f0':['Startton',40,1200,220,hz,1],'k.sweep':['Fallzeit',.004,.12,.03,ms,1],'k.dec':['Ausklang',.03,1.2,.3,ms,1],'k.click':['Klick',0,1,.3,pc],'k.drive':['Sättigung',1,8,1,x=>x.toFixed(1),1],
'e.k':['Schläge',0,16,5,x=>''+x,2],'e.rot':['Drehung',0,15,0,x=>''+x,2],'l.len':['Spurlänge',1,64,32,x=>x+' Schritte',2],
'm.tone':['Klangfarbe',-1,1,0,x=>!x?'neutral':x<0?'dunkler '+Math.round(-x*100):'heller '+Math.round(x*100)],'m.drive':['Sättigung',0,1,0,pc],'m.comp':['Kompressor',0,1,.3,pc],'m.fb':['Delay-Echo',0,.85,.4,pc],'m.vol':['Lautstärke',-24,6,0,db]};
const box={p:()=>S.pads[sel],k:()=>S.pads[sel].ks,e:()=>eu,m:()=>S.master};
const kv=k=>k=='l.len'?laneLen(P(),sel):box[k[0]]()[k.slice(2)];
const defOf=k=>k=='p.vol'?T[S.pads[sel].type][3]:k=='l.len'?patLen(P()):K[k][3];
function setK(k,x){const[,a,b,,,c]=K[k];x=clamp(x,a,b);if(c==2)x=Math.round(x);if(k=='l.len'){const n=Math.min(x,patLen(P()));P().ln[sel].len=n==patLen(P())?0:n;return}box[k[0]]()[k.slice(2)]=x}
const toN=(k,x)=>{const[,a,b,,,c]=K[k];return c==1?Math.log(x/a)/Math.log(b/a):(x-a)/(b-a)},frN=(k,n)=>{const[,a,b,,,c]=K[k];n=clamp(n,0,1);return c==1?a*(b/a)**n:a+(b-a)*n};
function kin(k){const v=kv(k),n=toN(k,v),z=K[k][1]<0&&K[k][2]>0?toN(k,0):0,A=x=>(-135+270*x)*Math.PI/180,pt=(x,r)=>[27+r*Math.sin(A(x)),27-r*Math.cos(A(x))].map(q=>q.toFixed(1)).join(' '),arc=(a,b)=>`M${pt(a,23)}A23 23 0 ${(b-a)*270>180?1:0} 1 ${pt(b,23)}`,lo=Math.min(n,z),hi=Math.max(n,z);
  const c='#e0360f';return`<svg viewBox="0 0 54 54" aria-hidden="true"><path d="${arc(0,1)}" fill="none" stroke="#b0afa7" stroke-width="5" stroke-linecap="round"/>${hi-lo>.004?`<path d="${arc(lo,hi)}" fill="none" stroke="${c}" stroke-width="5" stroke-linecap="round"/>`:''}<circle cx="27" cy="29" r="16" fill="#0003"/><circle cx="27" cy="27" r="16" fill="#343432"/><path d="M13 21a16 16 0 0128 0" fill="none" stroke="#6b6b67" stroke-width="1.5"/><path d="M${pt(n,6)}L${pt(n,14)}" stroke="#fff" stroke-width="3.5" stroke-linecap="round"/></svg><em>${K[k][0]}</em><strong>${K[k][4](v)}</strong>`}
const knob=k=>{const[l,a,b,,f]=K[k];return`<div class="k" data-k="${k}" role="slider" tabindex="0" aria-label="${l}" aria-valuemin="${a}" aria-valuemax="${b}" aria-valuenow="${kv(k)}" aria-valuetext="${f(kv(k))}">${kin(k)}</div>`},kn=(...a)=>`<div class="kn">${a.map(knob).join('')}</div>`;
let Q=null;
function live(el){const k=el.dataset.k;el.innerHTML=kin(k);el.setAttribute('aria-valuenow',kv(k));el.setAttribute('aria-valuetext',K[k][4](kv(k)));if(G)G.apply(S);if('pk'.includes(k[0]))drawWave();if(k=='l.len')drawGrid();if(k[0]=='e')applyEu()}
$('ed').addEventListener('pointerdown',e=>{const el=e.target.closest('.k');if(!el||e.button)return;e.preventDefault();el.focus({preventScroll:true});el.setPointerCapture(e.pointerId);Q={el,k:el.dataset.k,y:e.clientY,n:toN(el.dataset.k,kv(el.dataset.k))}});
$('ed').addEventListener('pointermove',e=>{if(!Q)return;Q.n+=(Q.y-e.clientY)/(e.shiftKey?900:170);Q.y=e.clientY;Q.n=clamp(Q.n,0,1);setK(Q.k,frN(Q.k,Q.n));live(Q.el)});
const endQ=()=>{if(!Q)return;const k=Q.k;Q=null;commit(false);if(!playing&&'pk'.includes(k[0])&&k!='p.choke')trig(sel)};
$('ed').addEventListener('pointerup',endQ);$('ed').addEventListener('pointercancel',endQ);
$('ed').addEventListener('dblclick',e=>{const el=e.target.closest('.k');if(el){setK(el.dataset.k,defOf(el.dataset.k));live(el);commit(false)}});
$('ed').addEventListener('keydown',e=>{const el=e.target.closest('.k'),d={ArrowUp:1,ArrowRight:1,ArrowDown:-1,ArrowLeft:-1}[e.key];if(!el||!d)return;e.preventDefault();const k=el.dataset.k;setK(k,K[k][5]==2?kv(k)+d:frN(k,toN(k,kv(k))+d*.03));live(el);commit(false)});

/* Pad-Editor */
const TABS={form:'Klang formen',kanal:'Kanal & Effekte',kick:'Kick-Synth',spur:'Rhythmus',master:'Master'};
function drawEd(){const p=S.pads[sel];$('tabs').innerHTML=Object.entries(TABS).map(([k,v])=>`<button data-tab="${k}" aria-pressed="${k==tab}">${v}</button>`).join('');
  $('wave').style.display=tab=='master'||tab=='spur'?'none':'block';$('ew').classList.toggle('one',tab=='master'||tab=='spur');let h='';
  if(tab=='form')h=kn('p.pitch','p.start','p.att','p.dec','p.punch','p.drive','p.crush',...(p.s2?['p.mix2']:[]),...(p.path?['p.pb']:[]))+(p.s2?`<div class="row" style="margin:12px 0 0"><small>Zweite Ebene: ${esc(SND[p.s2]?.name||'')}</small><button data-a="nolay">Ebene entfernen</button></div>`:'')+(p.path?`<div class="row" style="margin:12px 0 0"><small>Ring-Fahrt über ${p.path.length} Klänge, hin und zurück</small><button data-a="nopath">Fahrt löschen</button></div>`:'');
  if(tab=='kanal')h=kn('p.vol','p.pan','p.hp','p.cut','p.res','p.rev','p.dly',...(p.type=='kick'?[]:['p.duck']),'p.choke');
  if(tab=='kick')h=p.ks?kn('k.f1','k.f0','k.sweep','k.dec','k.click','k.drive')+`<div class="row" style="margin:12px 0 0"><button data-a="unclone">Zurück zum Original</button>${p.ks.score!=null?`<small>Übereinstimmung beim Nachbau: ${p.ks.score} von 100</small>`:''}</div>`:`<p style="margin:0 0 12px">Baut den Klang auf diesem Pad als Synthesizer nach. Danach stimmst du ihn auf deinen Track, kürzt den Ausklang und dosierst den Klick. Am besten mit Kicks und Toms.</p><button class="go" data-a="clone">Klang nachbauen</button>`;
  if(tab=='spur')h=`<p class="mut" style="margin:0 0 8px">Euklidische Verteilung auf ${T[p.type][0]}</p>`+kn('e.k','e.rot','l.len')+`<div class="row" style="margin:12px 0 0">${[['4','Viertel'],['off','Offbeat'],['8','Achtel'],['16','Sechzehntel'],['bb','2 und 4'],['tre','Tresillo'],['son','Son-Clave'],['no','Spur leeren']].map(x=>`<button data-s="${x[0]}">${x[1]}</button>`).join('')}</div>`;
  if(tab=='master')h=kn('m.vol','m.tone','m.drive','m.comp','m.fb')+'<p class="mut" style="margin:12px 0 0">Am Ausgang sitzt immer ein Limiter.</p>';
  $('body').innerHTML=h;drawWave()}
const setLane=f=>{const n=laneLen(P(),sel),st=P().ln[sel].st;for(let i=0;i<64;i++){const v=i<n?f(i):0;st[i]=v?st[i]||step(v===true?.85:v):null}};
function applyEu(){const e=euclid(Math.min(16,laneLen(P(),sel)),eu.k,eu.rot);setLane(i=>e[i%e.length]);drawGrid()}
$('ed').addEventListener('click',e=>{const d=(e.target.closest('button')||{dataset:{}}).dataset,p=S.pads[sel];
  if(d.tab){tab=d.tab;drawEd()}
  if(d.a=='nopath'){p.path=null;commit()}
  if(d.a=='nolay'){p.s2=null;commit()}
  if(d.a=='unclone'){p.ks=null;commit();trig(sel)}
  if(d.a=='clone'&&ready&&SND[p.s]){p.ks=cloneKick(SND[p.s].d);commit();trig(sel);say(`Nachgebaut, Übereinstimmung ${p.ks.score} von 100.`)}
  if(d.s){const m={4:i=>i%4==0,off:i=>i%4==2,8:i=>i%2==0&&(i%4?.65:.9),16:i=>i%4==0?.9:i%2?.4:.65,bb:i=>i%8==4,tre:i=>[0,3,6].includes(i%8),son:i=>[0,3,6,10,12].includes(i%16),no:()=>0}[d.s];P().ln[sel].st.fill(null);setLane(m);commit()}});
function cv(c){const r=Math.min(2,devicePixelRatio||1),w=c.clientWidth,h=c.clientHeight;if(c.width!=Math.round(w*r)||c.height!=Math.round(h*r)){c.width=Math.round(w*r);c.height=Math.round(h*r)}const x=c.getContext('2d');x.setTransform(r,0,0,r,0,0);x.clearRect(0,0,w,h);return[x,w,h]}
function drawWave(){const c=$('wave');if(!c.clientWidth||!ready)return;const[x,w,h]=cv(c),p=S.pads[sel],src=SND[p.s];if(!src&&!p.ks)return;
  const paint=(d,N,cl,a)=>{x.fillStyle=cl;x.globalAlpha=a;for(let i=0;i<w;i+=2){let m=0;const s=i/w*N|0,e=(i+2)/w*N|0;for(let j=s;j<e;j+=2)m=Math.max(m,Math.abs(d[j]||0));x.fillRect(i,h/2-m*h*.47,1.6,Math.max(1,m*h*.94))}x.globalAlpha=1};
  const d=p.ks?kickBuf(p.ks).d:src.d,N=Math.min(Math.max(d.length,p.ks&&src?Math.min(src.d.length,d.length*1.5):0),SR*1.5);
  if(p.ks&&src)paint(src.d,N,'#fff6ec',.28);paint(d,N,T[p.type][1],1);
  if(tab=='form'){x.fillStyle='#111110';x.globalAlpha=.72;const s=p.start*.8*w,l=p.dec<1?p.dec**1.6*(w-s)*1.3:w;x.fillRect(0,0,s,h);x.fillRect(s+l,0,w,h);x.globalAlpha=1}
  x.fillStyle='#fff6ec';x.font='500 13px Archivo,Arial,sans-serif';x.fillText(sndName(p)+(p.ks&&src?' (hell: Original)':''),10,18)}

/* 3D-Klangkarte */
let yaw=-.6,tilt=.42,zoom=1,filt3='',M=null,hov=null,proj=[];const spr={};
function sprite(c){if(spr[c])return spr[c];const q=document.createElement('canvas');q.width=q.height=64;const x=q.getContext('2d'),g=x.createRadialGradient(24,20,2,32,32,30);g.addColorStop(0,'#fff');g.addColorStop(.28,c);g.addColorStop(.75,c);g.addColorStop(1,'#111110');x.fillStyle=g;x.beginPath();x.arc(32,32,30,0,7);x.fill();return spr[c]=q}
function pj(p,w,h){const X=p[0]*2-1,Y=p[1]*1.02-.5,Z=p[2]*2-1,a=X*Math.cos(yaw)-Z*Math.sin(yaw),b=X*Math.sin(yaw)+Z*Math.cos(yaw),y=Y*Math.cos(tilt)-b*Math.sin(tilt),z=Y*Math.sin(tilt)+b*Math.cos(tilt),f=2.9/(3.3+z)*zoom,s=Math.min(w*.36,h*.5);return[w/2+a*s*f*clamp(w/h/2.4,1,1.45),h*.57-y*s*f,f,z]}
const GP=['M0 24q0-6 6-6h20v66H6q-6 0-6-6z','M31 20Q36-4 72-4h16q38 0 38 46 0 58-44 58H45q-14 0-14-14z','M31 27C48 19 66 18 80 21q18 4 15 20-3 15-21 13-15-2-22 5-7 8-21 9'].map(d=>new Path2D(d));
const punch=(t,types)=>{let k=0;S.pads.forEach((p,i)=>{if(types.includes(p.type))k=Math.max(k,1-(t-(hitAt[i]??-1e4))/210)});if(1-(t-(HU.drop??-1e4))/420>0)k=Math.max(k,1-(t-HU.drop)/420);return calm?0:k};
function glove(x,X,Y,s,dir,c,k){x.save();x.translate(X+dir*k*k*s*62,Y);x.scale(dir*s,s);x.rotate(-.12-.1*k);x.translate(-60,-48);x.fillStyle='#f4f3ed';x.fill(GP[0]);x.fillStyle=c;x.fillRect(9,18,7,66);x.fill(GP[1]);
  x.save();x.clip(GP[1]);x.fillStyle='#0003';x.beginPath();x.ellipse(70,112,74,38,0,0,7);x.fill();x.fillStyle='#fff5';x.beginPath();x.ellipse(98,8,20,6,.35,0,7);x.fill();x.restore();
  x.lineWidth=5;x.lineJoin='round';x.strokeStyle='#111110';x.stroke(GP[2]);x.fillStyle=c;x.fill(GP[2]);
  if(k>.35){x.strokeStyle='#ffc400';x.lineWidth=6;x.lineCap='round';x.beginPath();for(const a of[-.7,0,.7]){x.moveTo(132+Math.cos(a)*8,44+Math.sin(a)*52);x.lineTo(132+Math.cos(a)*26,44+Math.sin(a)*74)}x.stroke()}x.restore()}
const SEG=['abcdef','bc','abged','abgcd','fgbc','afgcd','afgedc','abc','abcdefg','abcdfg'];
function seg(x,str,X,Y,s,c){for(const d of str){const on=d==' '?'':SEG[+d];for(const[k,a,b,p,q]of[['a',1,0,8,2],['b',8,1,2,8],['c',8,10,2,8],['d',1,17,8,2],['e',0,10,2,8],['f',0,1,2,8],['g',1,8.5,8,2]]){x.fillStyle=on.includes(k)?c:'#242422';x.fillRect(X+a*s,Y+b*s,p*s,q*s)}X+=13*s}}
function drawMap(t){const c=$('map');if(!c.clientWidth)return;const[x,w,h]=cv(c),lw=(a,b,W,cl)=>{x.lineWidth=W;x.strokeStyle=cl;x.beginPath();x.moveTo(a[0],a[1]);x.lineTo(b[0],b[1]);x.stroke()};
  // Ring: Matte, Kante, Pfosten, drei Seile
  const F=-.05,e0=-.08,e1=1.08,C=[[e0,e0],[e1,e0],[e1,e1],[e0,e1]],at=(i,y)=>pj([C[i%4][0],y,C[i%4][1]],w,h);x.lineCap='round';
  for(let i=0;i<4;i++){const q=[at(i,F),at(i+1,F),at(i+1,F-.13),at(i,F-.13)];x.fillStyle='#8f2409';x.beginPath();q.forEach((p,k)=>x[k?'lineTo':'moveTo'](p[0],p[1]));x.fill()}
  x.fillStyle='#30302e';x.beginPath();for(let i=0;i<4;i++){const p=at(i,F);x[i?'lineTo':'moveTo'](p[0],p[1])}x.closePath();x.fill();
  x.lineWidth=1;x.strokeStyle='#454542';x.beginPath();for(let i=1;i<8;i++){const m=e0+(e1-e0)*i/8;for(const[a,b]of[[[m,F,e0],[m,F,e1]],[[e0,F,m],[e1,F,m]]]){const p=pj(a,w,h),q=pj(b,w,h);x.moveTo(p[0],p[1]);x.lineTo(q[0],q[1])}}x.stroke();
  const PC=['#ff4a1f','#f4f3ed','#3f86ff','#f4f3ed'],mid=[0,1,2,3].map(i=>at(i,F)[3]),avg=(mid[0]+mid[1]+mid[2]+mid[3])/4;
  const ropes=front=>{for(let i=0;i<4;i++)if(((mid[i]+mid[(i+1)%4])/2<avg)==front){x.globalAlpha=front?.55:.9;['#ff4a1f','#f4f3ed','#3f86ff'].forEach((cl,k)=>lw(at(i,.1+k*.11),at(i+1,.1+k*.11),front?2.5:2,cl))}x.globalAlpha=1;
    for(let i=0;i<4;i++)if((mid[i]<avg)==front){const a=at(i,F),b=at(i,.38);lw(a,b,9*a[2],'#77766f');lw([a[0]-1.5*a[2],a[1]],[b[0]-1.5*b[2],b[1]],4*a[2],'#b5b4ad');lw(at(i,.29),b,11*a[2],PC[i])}};
  ropes(false);
  const gs=clamp(w/1000,.42,1.25)*h/330,gy=h*.52,gx=Math.max(62*gs,w*.105);
  x.fillStyle='#b5b4ad';x.font='13px Archivo,Arial,sans-serif';x.textAlign='center';for(const[p,s]of[[[0,F,-.0],'dumpf'],[[1,F,0],'hell'],[[0,F,1],'rauschig']]){const q=pj(p,w,h);x.fillText(s,clamp(q[0],34,w-34),clamp(q[1]+26*q[2],14,h-6))}
  const hud=()=>{const z=w<560?1.15:1.9;x.textAlign='left';x.font='500 13px Archivo,Arial,sans-serif';x.fillStyle='#b5b4ad';x.fillText('BPM',14,20);seg(x,String(Math.round(S.bpm)).padStart(3,' '),14,28,z,'#ff4a1f');x.textAlign='right';x.fillStyle='#b5b4ad';x.fillText('Takt',w-14,20);const b=songOn&&playing?Math.max(0,(pos-1)>>4):now>=0?now>>4:0;seg(x,String(b+1).padStart(3,' '),w-14-37*z,28,z,'#3f86ff');
    glove(x,gx,gy,gs,1,'#ff4a1f',punch(t,['kick','tom']));glove(x,w-gx,gy,gs,-1,'#3f86ff',punch(t,['snare','clap','rim']))};
  if(!ready){hud();x.textAlign='left';return}
  const on={};S.pads.forEach((p,i)=>{if(!p.ks)on[p.s]=i;if(p.s2)on[p.s2]=i});
  proj=LIB.map(s=>({s,q:pj(s.pos,w,h)})).sort((a,b)=>b.q[3]-a.q[3]);
  for(const{s,q}of proj){const l=on[s.id],dim=filt3&&(filt3=='own'?!s.own:s.type!=filt3);let r=(l!=null?12:s.own?7:5)*q[2];if(l!=null){const k=Math.max(0,1-(t-(hitAt[l]||-1e4))/260);r*=1+k*.9;const f=pj([s.pos[0],F,s.pos[2]],w,h);x.strokeStyle=T[s.type][1];x.lineWidth=1.5;x.globalAlpha=.5;x.beginPath();x.moveTo(q[0],q[1]);x.lineTo(f[0],f[1]);x.stroke()}
    x.globalAlpha=l!=null?1:dim?.1:clamp(1.05-q[3]*.45,.35,1);x.drawImage(sprite(T[s.type][1]),q[0]-r,q[1]-r,r*2,r*2);if(l===sel||s==hov){x.globalAlpha=1;x.strokeStyle='#fff';x.lineWidth=2.5;x.beginPath();x.arc(q[0],q[1],r+4,0,7);x.stroke();x.lineWidth=1}}
  const at3=id=>pj(SND[id].pos,w,h),pth=Array.isArray(ride)&&ride.length?ride:S.pads[sel].path;
  if(pth&&pth.length){x.globalAlpha=1;x.strokeStyle='#ffc400';x.lineWidth=3;x.lineJoin='round';x.beginPath();pth.forEach((id,i)=>{const q=at3(id);x[i?'lineTo':'moveTo'](q[0],q[1])});x.stroke();for(const id of pth){const q=at3(id);x.fillStyle='#ffc400';x.beginPath();x.arc(q[0],q[1],4,0,7);x.fill()}
    if(pth.length>1&&!Array.isArray(ride)){const[a,b,m]=travel(S.pads[sel],playing?gNow:0),A=at3(pth[a]),B=at3(pth[b]);x.drawImage(sprite('#ffc400'),A[0]+(B[0]-A[0])*m-11,A[1]+(B[1]-A[1])*m-11,22,22)}}
  x.globalAlpha=1;ropes(true);
  if(HU.k){x.fillStyle=`rgba(0,0,0,${HU.q?.88:HU.k*.62})`;x.fillRect(0,0,w,h)}
  const fl=1-(t-(HU.drop??-1e4))/420;if(fl>0){x.fillStyle=`rgba(255,74,31,${calm?.25*fl:.8*fl*fl})`;x.fillRect(0,0,w,h)}
  hud();if(S.cond||HU.k)stamina(x,w,h);x.textAlign='center';const tag=proj.filter(o=>o.s==hov||on[o.s.id]===sel);for(const{s,q}of tag){x.font='500 14px Archivo,Arial,sans-serif';const m=x.measureText(s.name).width+16,X=clamp(q[0],m/2+4,w-m/2-4),Y=Math.max(4,q[1]-44);x.fillStyle='#f4f3ed';x.beginPath();x.roundRect(X-m/2,Y,m,24,6);x.fill();x.fillStyle='#1b1b1a';x.fillText(s.name,X,Y+17)}
  x.textAlign='left'}
const mapHit=e=>{const r=$('map').getBoundingClientRect(),X=e.clientX-r.left,Y=e.clientY-r.top;let b=null,m=e.pointerType=='touch'?24:15;for(const o of proj){if(filt3&&(filt3=='own'?!o.s.own:o.s.type!=filt3))continue;const d=Math.hypot(o.q[0]-X,o.q[1]-Y);if(d<m){m=d;b=o.s}}return b};
$('map').addEventListener('pointerdown',e=>{$('map').setPointerCapture(e.pointerId);if(ride){ride=[];rideAdd(e);return}M={x:e.clientX,y:e.clientY,d:0}});
$('map').addEventListener('pointermove',e=>{if(ride&&e.buttons)return rideAdd(e);if(M){const dx=e.clientX-M.x,dy=e.clientY-M.y;M.d+=Math.abs(dx)+Math.abs(dy);if(M.d>5){yaw+=dx*.008;tilt=clamp(tilt+dy*.006,-.2,1.3)}M.x=e.clientX;M.y=e.clientY}else hov=mapHit(e)});
$('map').addEventListener('pointerup',e=>{if(ride)return rideEnd();if(M&&M.d<6){const s=mapHit(e);if(s)load(s)}M=null});$('map').addEventListener('pointerleave',()=>hov=null);
$('map').addEventListener('wheel',e=>{e.preventDefault();zoom=clamp(zoom*(1-e.deltaY*.0015),.7,4)},{passive:false});
function load(s){const p=S.pads[sel];if(asLayer)p.s2=s.id;else{if(p.type!=s.type){const o=T[p.type][3];p.vol=clamp(p.vol-o+T[s.type][3],-48,6);p.type=s.type}p.s=s.id;p.ks=null;p.path=null}commit();if(playing)audition(s);else trig(sel)}
function drawTf(){$('tf').innerHTML=`<button data-t="" aria-pressed="${!filt3}">Alle</button>`+Object.entries(T).map(([k,v])=>`<button data-t="${k}" style="--c:${v[1]}" aria-pressed="${filt3==k}">${v[0]}</button>`).join('')+(LIB.some(s=>s.own)?`<button data-t="own" aria-pressed="${filt3=='own'}">Eigene</button>`:'')}
$('tf').onclick=e=>{const b=e.target.closest('button');if(b){filt3=b.dataset.t;drawTf()}};
$('sim').onclick=()=>{if(!ready)return;const s=SND[S.pads[sel].s],c=near(s.pos,s.type,s.id).slice(0,7);load(c[Math.random()*c.length|0])};
$('rnd').onclick=()=>{if(!ready)return;const c=LIB.filter(s=>s.type==S.pads[sel].type);load(c[Math.random()*c.length|0])};
$('lay').onclick=()=>{asLayer=!asLayer;$('lay').setAttribute('aria-pressed',asLayer);$('mi').textContent=asLayer?'Der nächste Klang wird auf das Pad gestapelt':'Punkt anklicken: hören und aufs Pad legen'};

/* Eigene Dateien */
const idb=f=>new Promise((ok,no)=>{const q=indexedDB.open('knockout',1);q.onupgradeneeded=()=>q.result.createObjectStore('s',{keyPath:'id'});q.onerror=no;q.onsuccess=()=>{const t=q.result.transaction('s','readwrite'),r=f(t.objectStore('s'));t.oncomplete=()=>ok(r.result);t.onerror=no}});
async function decode(f){const b=await new OfflineAudioContext(1,1,SR).decodeAudioData(await f.arrayBuffer()),o=new Float32Array(b.length);for(let c=0;c<b.numberOfChannels;c++){const d=b.getChannelData(c);for(let i=0;i<o.length;i++)o[i]+=d[i]/b.numberOfChannels}return o}
const trim=d=>{let i=0;while(i<d.length&&Math.abs(d[i])<.004)i++;return d.slice(Math.max(0,i-20),i+SR*4)};
async function samples(fs,l=-1){let n=0,bad=0,s;for(const f of fs){try{const d=level(trim(await decode(f)));if(d.length<200)throw 0;const id='u'+f.name+'_'+f.size;s=addSample(id,f.name.replace(/\.\w+$/,'').slice(0,40),d);n++;idb(o=>o.put({id,name:s.name,type:s.type,d})).catch(()=>{});if(l>=0&&n==1){sel=l;const a=asLayer;asLayer=false;load(s);asLayer=a}}catch(e){bad++}}
  drawTf();say(n?`${n} Sample${n>1?'s':''} nach Klang einsortiert.${bad?` ${bad} Datei(en) nicht lesbar.`:''}`:'Diese Datei konnte der Browser nicht als Audio lesen.')}
$('own').onclick=()=>$('sampf').click();$('sampf').onchange=e=>{if(ready)samples([...e.target.files]);e.target.value=''};
$('loopb').onclick=()=>$('loopf').click();$('loopf').onchange=e=>{const f=e.target.files[0];if(f&&ready)loop(f);e.target.value=''};
async function dropped(dt){const it=[...dt.items].map(i=>i.webkitGetAsEntry?.()).filter(Boolean),o=[],plain=[...dt.files];const walk=async e=>{if(e.isFile)o.push(await new Promise((a,b)=>e.file(a,b)));else{const r=e.createReader();let c;while((c=await new Promise((a,b)=>r.readEntries(a,b))).length)for(const x of c)await walk(x)}};for(const e of it)await walk(e);return(o.length?o:plain).filter(f=>/^audio|^$/.test(f.type)&&/\.(wav|mp3|aif+|flac|ogg|m4a)$/i.test(f.name)||/^audio/.test(f.type))}
let dz=null;const zone=e=>e.target.closest?.('[data-pad],#ms,#make,#seq');
addEventListener('dragover',e=>{e.preventDefault();const z=zone(e);if(z!=dz){dz?.classList.remove('drop');z?.classList.add('drop');dz=z}});
addEventListener('drop',async e=>{e.preventDefault();const z=zone(e);dz?.classList.remove('drop');dz=null;if(!ready)return;const fs=await dropped(e.dataTransfer);if(!fs.length)return say('Keine Audiodatei gefunden.');if(z?.dataset.pad)samples(fs,+z.dataset.pad);else if(z&&z.id!='ms'&&fs.length==1)loop(fs[0]);else samples(fs)});

/* Loop -> Pattern */
function land(r,d,sounds){const map={kick:'kick',snare:'snare',hat:'hat',open:'open',perc:'perc'},p=P(),used=new Set();S.bpm=r.bpm;p.bars=r.bars;let n=0;
  p.ln.forEach((L,l)=>{if(!S.pads[l].lk){L.st.fill(null);L.len=0}});
  for(const k in map){const hs=r.res[k];if(!hs.length)continue;let l=S.pads.findIndex((q,i)=>!q.lk&&!used.has(i)&&(q.type==k||k=='snare'&&q.type=='clap'||k=='perc'&&q.type=='rim'));if(l<0)l=S.pads.findIndex((q,i)=>!q.lk&&!used.has(i)&&!'kick snare hat open perc'.includes(q.type));if(l<0)continue;used.add(l);
    if(sounds||S.pads[l].type!=k){let s;if(sounds){const b=hs.reduce((a,b)=>b.v>a.v?b:a),i=Math.max(0,(b.t-.004)*SR|0),nx=Math.min(...Object.values(r.res).flat().filter(h=>h.t>b.t+.03).map(h=>h.t),b.t+.5),a=level(trim(d.slice(i,nx*SR|0)));s=near(feats(a).map((v,j)=>rank(j,v)),k)[0]}else s=LIB.find(s=>s.type==k);S.pads[l]=newPad(k,s.id)}
    for(const h of hs){p.ln[l].st[h.i]=step(+h.v.toFixed(2),{n:h.n});n++}}
  S.swing=0;page=0;commit();return n}
async function loop(f){say('Loop wird analysiert …');try{const d=await decode(f);if(d.length>SR*40)return say('Bitte einen Loop bis 40 Sekunden nehmen.');await new Promise(r=>setTimeout(r,30));const r=detect(d),n=land(r,d,true);say(n?`Umgebaut: ${r.bars} Takt${r.bars>1?'e':''}, ${r.bpm} BPM, ${n} Schläge erkannt. Jeder Schlag ist jetzt editierbar.`:'In dieser Datei waren keine klaren Schläge zu finden.');if(n&&!playing)start()}catch(e){say('Diese Datei konnte der Browser nicht als Audio lesen.')}}

/* Beatbox */
let mic=null;
$('box').onclick=async()=>{if(!ready||mic)return;let s;try{s=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:false,noiseSuppression:false,autoGainControl:false}})}catch(e){return say('Kein Mikrofonzugriff. Du kannst den Rhythmus auch mit Aufnahme und den Tasten A bis K einspielen.')}
  mic=s;stop();audio();const b=2,beat=60/S.bpm,t0=ctx.currentTime+.15,src=ctx.createMediaStreamSource(s),sp=ctx.createScriptProcessor(1024,1,1),rate=ctx.sampleRate,buf=new Float32Array(Math.ceil((b*4+.5)*beat*rate)),from=t0+4*beat;$('box').setAttribute('aria-pressed',true);
  for(let i=0;i<4;i++){const o=ctx.createOscillator(),g=ctx.createGain(),t=t0+i*beat;o.frequency.value=i?900:1400;g.gain.setValueAtTime(.3,t);g.gain.exponentialRampToValueAtTime(.001,t+.05);o.connect(g).connect(ctx.destination);o.start(t);o.stop(t+.06)}
  sp.onaudioprocess=e=>{const d=e.inputBuffer.getChannelData(0),o=Math.round((e.playbackTime-from)*rate);for(let i=0;i<d.length;i++)if(o+i>=0&&o+i<buf.length)buf[o+i]=d[i]};src.connect(sp).connect(ctx.destination);
  const iv=setInterval(async()=>{const q=(ctx.currentTime-t0)/beat;say(q<4?`Einzähler: ${4-Math.max(0,Math.floor(q))}`:`Aufnahme läuft, Schlag ${Math.min(b*4,Math.floor(q-4)+1)} von ${b*4}`);if(q<4+b*4+.4)return;clearInterval(iv);sp.disconnect();src.disconnect();s.getTracks().forEach(t=>t.stop());mic=null;$('box').setAttribute('aria-pressed',false);
    let d=buf;if(rate!=SR){const c=new OfflineAudioContext(1,Math.ceil(buf.length*SR/rate),SR),n=c.createBufferSource(),bb=c.createBuffer(1,buf.length,rate);bb.copyToChannel(buf,0);n.buffer=bb;n.connect(c.destination);n.start();d=(await c.startRendering()).getChannelData(0)}
    let pk=0;for(const v of d)pk=Math.max(pk,Math.abs(v));if(pk<.02)return say('Es kam kaum Signal vom Mikrofon an. Näher ran und noch einmal versuchen.');const r=detect(d,{bpm:S.bpm,bars:b,mouth:true}),sw=S.swing,n=land(r,d,false);say(`${n} Schläge aus deiner Beatbox ins Raster gesetzt.`);if(n)start()},60)};

/* Generator */
let seed=Date.now()%1e6;
$('make').onsubmit=e=>{e.preventDefault();if(!ready)return;const r=generate(S,$('prompt').value,seed=seed*7+13>>>0),lk=S.pads.filter(p=>p.lk).length;songOn=false;page=0;filt3='';commit();const nm={dnb:'Drum & Bass',hiphop:'Hip-Hop',house:'House',techno:'Techno',trap:'Trap',garage:'Garage',electro:'Electro',dub:'Dub',afro:'Afro/Latin',minimal:'Minimal'}[r.key];
  say((r.known?`${nm} mit ${S.bpm} BPM.`:`Keinen Stil erkannt, Zufallswahl: ${nm}, ${S.bpm} BPM.`)+(lk?` ${lk} festgehaltene Spur${lk>1?'en':''} unverändert.`:' Gefällt dir eine Spur? Schloss anklicken und den Rest neu würfeln.'));if(!playing)start()};

/* Song */
const SC={i:'#c9b0a5'};
function drawSong(){const n=S.song.reduce((a,e)=>a+e.bars,0),sec=Math.round(n*240/S.bpm);$('son').setAttribute('aria-pressed',songOn);$('son').disabled=!n;$('sl').textContent=n?`${n} Takte, ${Math.floor(sec/60)}:${String(sec%60).padStart(2,'0')} Minuten`:'';
  $('blk').innerHTML=n?S.song.map((e,i)=>{const act=S.pads.length-e.mute.length;return`<button data-b="${i}" aria-pressed="${i==block}" style="--n:${e.bars};--c:${e.build?'#ffc400':act>=S.pads.length?'#ff4a1f':act>4?'#3f86ff':'#86857f'}">${esc(e.name)}<span>${PATN[e.pat]}, ${e.bars} T.${e.fill?' + Fill':''}</span></button>`}).join(''):'<p class="mut" style="margin:0">Noch kein Song. Der Button oben baut aus deinem Pattern Intro, Aufbau, Drop, Break und Outro mit Fills.</p>';
  const e=S.song[block];$('be').innerHTML=e?`<strong>${esc(e.name)}</strong><button data-o="bars-">− Takte</button><button data-o="bars+">+ Takte</button><button data-o="pat">Pattern ${PATN[e.pat]}</button><button data-o="fill">Fill: ${['aus','kurz','lang'][e.fill]}</button><button data-o="dup">Verdoppeln</button><button data-o="del">Löschen</button><small>Spielt mit:</small>${S.pads.map((p,l)=>`<button data-o="mu" data-l="${l}" style="border-bottom:4px solid ${col(l)};${e.mute.includes(l)?'opacity:.4':''}" aria-pressed="false">${T[p.type][0]}</button>`).join('')}`:''}
$('blk').onclick=e=>{const b=e.target.closest('button');if(!b)return;block=+b.dataset.b;drawSong();if(playing&&songOn){let n=0;for(let i=0;i<block;i++)n+=S.song[i].bars;pos=n*16+pos%16}};
$('be').onclick=ev=>{const d=(ev.target.closest('button')||{dataset:{}}).dataset,e=S.song[block];if(!d.o||!e)return;if(d.o=='bars-')e.bars=Math.max(1,e.bars>4?e.bars-4:e.bars-1);if(d.o=='bars+')e.bars=Math.min(64,e.bars>=4?e.bars+4:e.bars+1);if(d.o=='pat')e.pat=(e.pat+1)%8;if(d.o=='fill')e.fill=(e.fill+1)%3;if(d.o=='dup')S.song.splice(block,0,JSON.parse(JSON.stringify(e)));if(d.o=='del'){S.song.splice(block,1);block=Math.max(0,block-1);if(!S.song.length)songOn=false}if(d.o=='mu'){const l=+d.l;e.mute=e.mute.includes(l)?e.mute.filter(x=>x!=l):[...e.mute,l]}commit()};
$('mk').onclick=()=>{if(!ready)return;if(isEmpty(P()))return say('Das aktuelle Pattern ist leer.');makeSong(S,$('form').value);block=0;songOn=true;commit();stop();start();say('Song gebaut. Einen Block anklicken, um ihn zu ändern.')};
$('son').onclick=()=>{songOn=!songOn;drawSong();if(playing){stop();start()}else if(songOn)start()};

/* Export */
$('ex').onclick=async e=>{const x=e.target.dataset.x;if(!x||!ready)return;if(!dl)return say('Downloads gibt es nur auf der veröffentlichten Seite, wenn du angemeldet bist.');const so=x=='song'||x=='smidi';if(so&&!S.song.length)return say('Erst einen Song bauen.');
  const base=`KN0CK0UT_${S.bpm}bpm_${so?'Song':PATN[S.cur]}`;try{say('Export wird gerechnet …');await new Promise(r=>setTimeout(r,30));let data,fn;
    if(x=='wav'||x=='song'){data=new Blob([wav(await render(S,{song:so}))],{type:'audio/wav'});fn=base+'.wav'}
    if(x=='midi'||x=='smidi'){data=new Blob([midi(S,so)],{type:'audio/midi'});fn=base+'.mid'}
    if(x=='stems'){const f=[];for(let l=0;l<S.pads.length;l++)if(P().ln[l].st.some(s=>s)&&!S.pads[l].m)f.push([`${String(l+1).padStart(2,'0')}_${T[S.pads[l].type][0].replace(/\W/g,'')}.wav`,wav(await render(S,{lane:l}))]);if(!f.length)return say('Das Pattern ist leer.');data=zip(f);fn=base+'_Stems.zip'}
    await dl.save({filename:fn,data});say(`${fn} gespeichert.`)}catch(err){say('Der Download wurde nicht gespeichert.')}};
self.claude?.use?.('downloads').then(d=>dl=d);

/* Kopfzeile, Tasten */
$('bpm').onchange=e=>{S.bpm=clamp(+e.target.value||120,40,220);commit()};$('swing').onchange=e=>{S.swing=clamp(+e.target.value||0,0,70);commit()};
const KEYS={KeyA:0,KeyS:1,KeyD:2,KeyF:3,KeyG:4,KeyH:5,KeyJ:6,KeyK:7};
addEventListener('keydown',e=>{if((e.metaKey||e.ctrlKey)&&/^z$/i.test(e.key)&&!/INPUT/.test(e.target.tagName)){e.preventDefault();e.shiftKey?jump(Rr,U):jump(U,Rr);return}if(/INPUT|SELECT/.test(e.target.tagName)||e.metaKey||e.ctrlKey||e.altKey)return;if(e.code=='Space'){e.preventDefault();playing?stop():start()}else if(e.code=='KeyX'){if(!e.repeat)ko(true)}else if(/^Digit[1-8]$/.test(e.code)){if(!e.repeat)fire(+e.code[5]-1)}else if(e.code in KEYS&&!e.repeat)trig(KEYS[e.code],e.shiftKey?.5:.9)});
addEventListener('keyup',e=>{if(e.code=='KeyX')ko(false);if(e.code=='Space'&&e.target.tagName=='BUTTON')e.preventDefault()});

function all(){$('bpm').value=S.bpm;$('swing').value=S.swing;drawGrid();drawEd();drawTf();drawSong();drawFight()}
let now=-1,nb=-1;
function frame(t){if(ctx&&playing){const lat=ctx.outputLatency||0;let k=null;for(let i=0;i<vis.length;){const v=vis[i];if(v.t+lat<=ctx.currentTime){if(v.l!=null)hitAt[v.l]=t;else k=v;vis.splice(i,1);if(v.g!=null){gNow=v.g;HU.k=v.k||0;HU.q=v.q;if(v.d)HU.drop=t}}else i++}
    if(k){if(now>=0)document.querySelectorAll('.st.now').forEach(e=>e.classList.remove('now'));if(k.pi==S.cur){now=foe(k.g)?-1:k.s%patLen(P());if(now>=0&&now>>4==page)document.querySelectorAll(`.st[data-i="${now}"]`).forEach(e=>e.classList.add('now'))}
      if(k.bi!=nb||k.bi>=0){nb=k.bi;$('blk').querySelectorAll('button').forEach((b,i)=>b.classList.toggle('now',i==nb))}}}
  $('grid').querySelectorAll('.pad').forEach((b,i)=>b.classList.toggle('hit',t-(hitAt[i]||-1e4)<90));
  if(!calm){const k=S.pads.some((p,i)=>p.type=='kick'&&t-(hitAt[i]??-1e4)<80);$('lg').classList.toggle('p',k);$('lu').classList.toggle('p',k)}
  if(!calm&&!M&&!hov&&!ride)yaw+=Math.cos(t/6000)*.0008;drawMap(t);drawDuel();requestAnimationFrame(frame)}

/* Kampf */
const HU={k:0,q:false},WT=['Fliegengewicht','Leichtgewicht','Mittelgewicht','Halbschwer','Schwergewicht'],FOE=['Techniker','Puncher','Tänzer'];let ride=null,gNow=0,lastC=0;
const foe=g=>!!(S.spar.on&&!songOn&&g>>4&1);
// Schritt im laufenden Takt -> Platz im Pattern (beim Sparring gehört jeder zweite Takt dem Gegner)
const recAt=(l,i)=>{if(i<0)i=0;const n=laneLen(P(),l);if(S.spar.on){if(foe(i))return-1;i=(i>>5)*16+i%16}return i%n};
let ko=on=>{if(!ready)return;$('ko').classList.toggle('on',on);if(on){audio();PF.ko=1;if(!playing)say('Halten lädt auf, loslassen schlägt zu. Läuft der Beat, landet der Treffer auf der nächsten Eins.')}else if(PF.ko==1){if(playing)PF.ko=2;else{PF.ko=0;G.play(S,{l:-2},ctx.currentTime);HU.drop=performance.now()}}};
function calmDown(){for(const k in PF)delete PF[k];HU.k=0;HU.q=false;if(G&&G.perf&&ctx)G.perf({drop:true,k:0,f:0},ctx.currentTime)}
let fire=c=>{if(!ready||!S.combos[c])return;audio();lastC=c;drawFight();if(playing)PF.want=c;else{const st=60/S.bpm/4,t=ctx.currentTime+.03;for(const h of comboHits(S,S.combos[c])){G.play(S,h,t+h.o*st);setTimeout(()=>hitAt[h.l]=performance.now(),(.03+h.o*st)*1000)}}};
function comboRec(c,n){if(!rec||songOn)return;let ch=false;for(const h of comboHits(S,S.combos[c])){const i=Math.floor(h.o),k=recAt(h.l,n+i);if(k>=0){const o=P().ln[h.l].st[k],fr=h.o-i;P().ln[h.l].st[k]=fr&&o?{...o,r:Math.max(2,o.r),v:Math.max(o.v,h.v)}:step(+h.v.toFixed(2),{p:h.p,n:+Math.min(.45,fr).toFixed(2)});ch=true}}if(ch){commit(false);drawGrid()}}
$('ko').onpointerdown=e=>{e.preventDefault();$('ko').setPointerCapture(e.pointerId);ko(true)};$('ko').onpointerup=$('ko').onpointercancel=()=>ko(false);addEventListener('blur',()=>{if($('ko').classList.contains('on'))ko(false)});
$('ko').onkeydown=e=>{if(e.key=='Enter'&&!e.repeat){e.preventDefault();ko(true)}};$('ko').onkeyup=e=>{if(e.key=='Enter')ko(false)};
function drawFight(){$('wt').value=S.weight*100;$('wn').textContent=WT[Math.round(S.weight*2)+2];$('cd').value=S.cond*100;$('cn').textContent=S.cond<.01?'frisch':'Runde '+Math.max(1,Math.round(S.cond*12));
  $('sp').setAttribute('aria-pressed',!!S.spar.on);$('sp').textContent=S.spar.on?'Sparring läuft':'Sparring starten';$('foes').innerHTML=FOE.map((f,i)=>`<button data-foe="${i}" aria-pressed="${i==S.spar.k}">${f}</button>`).join('');
  $('cbs').innerHTML=S.combos.map((c,i)=>`<button data-c="${i}" class="${i==lastC?'last':''}"><b>${i+1}</b>${esc(c.name)}</button>`).join('');$('cm').textContent=`Takt ${page+1} auf Taste ${lastC+1} legen`}
$('wt').oninput=()=>{S.weight=Math.abs($('wt').value)<6?0:$('wt').value/100;$('wn').textContent=WT[Math.round(S.weight*2)+2];if(G)G.apply(S)};$('cd').oninput=()=>{S.cond=$('cd').value/100;$('cn').textContent=S.cond<.01?'frisch':'Runde '+Math.max(1,Math.round(S.cond*12));if(G)G.apply(S)};$('wt').onchange=$('cd').onchange=()=>{commit(false);if(!playing)trig(sel)};
$('cbs').onpointerdown=e=>{const b=e.target.closest('button');if(b)fire(+b.dataset.c)};$('cbs').onkeydown=e=>{const b=e.target.closest('button');if(b&&e.key=='Enter')fire(+b.dataset.c)};
$('cm').onclick=()=>{const h=[];S.pads.forEach((p,l)=>{for(let i=0;i<16;i++){const s=P().ln[l].st[(page*16+i)%laneLen(P(),l)];if(s&&!p.m)for(let k=0;k<s.r;k++)h.push([p.type,Math.max(0,i+s.n+k/s.r),s.v,s.p])}});if(!h.length)return say('Dieser Takt ist leer.');S.combos[lastC]={name:'Eigene '+(lastC+1),len:16,h};commit(false);drawFight();say(`Takt ${page+1} liegt jetzt als Kombo auf Taste ${lastC+1}.`)};
$('sp').onclick=()=>{if(!ready)return;S.spar.on^=1;if(S.spar.on){S.spar.seed=Date.now()%1e6;if(songOn)$('son').onclick()}commit();if(S.spar.on){if(!playing)start();say(`Rote Ecke gegen ${FOE[S.spar.k]}: ein Takt du, ein Takt er. Mit Aufnahme spielst du live gegen ihn.`)}};
$('foes').onclick=e=>{const b=e.target.closest('button');if(b){S.spar.k=+b.dataset.foe;commit(false);drawFight()}};
$('keep').onclick=()=>{if(!S.spar.on)return say('Erst Sparring starten.');let r=gNow>>5;if(!foe(gNow)&&r)r--;const V=S.pats.findIndex((p,i)=>i!=S.cur&&isEmpty(p));if(V<0)return say('Kein leeres Pattern frei. Bitte eins leeren.');const a=counter(S,S.cur,r,S.spar.k,S.spar.seed+r*101),p=newPat(S.pads.length);p.ln.forEach((L,l)=>{for(let i=0;i<16;i++){const s=P().ln[l].st[(r*16+i)%laneLen(P(),l)];L.st[i]=s&&{...s};L.st[16+i]=a[l][i]&&{...a[l][i],v:+a[l][i].v.toFixed(2)}}});S.pats[V]=p;commit();say(`Runde ${r+1} liegt in Pattern ${PATN[V]}: erst dein Takt, dann der Konter.`)};
function drawDuel(){const c=$('duel');if(!c.clientWidth||!ready||!S.spar)return;const[x,w,h]=cv(c),g=playing?gNow:0,r=g>>5,A=counter(S,S.cur,r,S.spar.k,S.spar.seed+r*101),N=S.pads.length,m=w/2,cw=(m-10)/16,rh=(h-22)/N,on=S.spar.on&&playing&&!songOn,me=on&&!foe(g);
  x.font='600 13px Archivo,Arial,sans-serif';x.fillStyle=me?'#ff4a1f':'#8f8e88';x.fillText('Du',4,14);x.fillStyle=on&&!me?'#3f86ff':'#8f8e88';x.fillText(FOE[S.spar.k],m+6,14);x.fillStyle='#b5b4ad';x.textAlign='right';x.fillText('Runde '+(r+1),w-4,14);x.textAlign='left';
  for(let l=0;l<N;l++)for(let i=0;i<16;i++)for(const k of[0,1]){const s=k?A[l][i]:P().ln[l].st[(r*16+i)%laneLen(P(),l)],X=(k?m+6:4)+i*cw,Y=20+l*rh;x.globalAlpha=s?.35+.65*s.v:1;x.fillStyle=s?(k?'#3f86ff':'#ff4a1f'):i%8<4?'#2b2b29':'#1f1f1e';x.fillRect(X,Y,cw-2,rh-2)}x.globalAlpha=1;
  if(on){x.fillStyle='#fff';x.fillRect((me?4:m+6)+(g%16)*cw,19,2,h-21)}}
function stamina(x,w,h){const f=fatigue(S,playing?gNow>>4:0),B=(X,v,c)=>{x.fillStyle='#242422';x.fillRect(X,h-16,110,7);x.fillStyle=c;x.fillRect(X,h-16,110*v,7)};x.font='13px Archivo,Arial,sans-serif';x.fillStyle='#b5b4ad';x.textAlign='left';if(S.cond){x.fillText('Kondition',14,h-22);B(14,1-f*.9,'#ff4a1f')}if(HU.k){x.textAlign='right';x.fillText('K.O.',w-14,h-22);B(w-124,HU.k,'#ffc400')}}
// Ring-Fahrt: Pfad über die Karte ziehen
$('rd').onclick=()=>{ride=ride?null:true;$('rd').setAttribute('aria-pressed',!!ride);$('map').style.touchAction=ride?'none':'';if(ride&&!filt3){filt3=S.pads[sel].type;drawTf()}$('mi').textContent=ride?`Ziehe eine Linie durch die Klänge, ${T[S.pads[sel].type][0]} wandert dann beim Spielen daran entlang`:'Punkt anklicken: hören und aufs Pad legen'};
function rideAdd(e){const s=mapHit(e);if(Array.isArray(ride)&&s&&ride[ride.length-1]!=s.id&&ride.length<60)ride.push(s.id)}
function rideEnd(){let r=Array.isArray(ride)?ride:[];if(r.length>12)r=Array.from({length:12},(_,i)=>r[Math.round(i*(r.length-1)/11)]);if(r.length<2){ride=true;return say('Bitte über mindestens zwei Klänge ziehen.')}S.pads[sel].path=r;S.pads[sel].pb??=16;ride=null;filt3='';$('rd').setAttribute('aria-pressed',false);$('map').style.touchAction='';$('mi').textContent='Punkt anklicken: hören und aufs Pad legen';tab='form';commit();say(`Ring-Fahrt über ${r.length} Klänge gesetzt, ${S.pads[sel].pb} Takte hin und zurück.`)}

/* Start */
S={bpm:122,swing:16,cur:0,pads:['kick','clap','hat','open','rim','perc','shaker','snare'].map(t=>newPad(t,'')),pats:Array.from({length:8},()=>newPat(8)),song:[],master:{vol:0,tone:0,drive:.15,comp:.3,fb:.4},weight:0,cond:0,spar:{on:0,k:0,seed:7},combos:COMBOS()};
all();hist();new ResizeObserver(()=>drawWave()).observe($('wave'));requestAnimationFrame(frame);
(async()=>{const init=self.KO_BOOT?await KO_BOOT():null;const g=buildLib();let r,t=performance.now();while(!(r=g.next()).done)if(performance.now()-t>24){say(`Klangbibliothek wird berechnet: ${r.value} von 370`);await new Promise(r=>setTimeout(r));t=performance.now()}
  try{for(const s of init?init.samples:await idb(o=>o.getAll()))addSample(s.id,s.name,s.d,s.type)}catch(e){}
  let old=null;try{old=JSON.parse(init?init.state||'null':localStorage.getItem('knockout1'))}catch(e){}
  if(old&&old.pads&&old.pats&&old.pats.length==8){S=old;for(const p of S.pads){if(!SND[p.s])p.s=LIB.find(s=>s.type==p.type).id;if(p.s2&&!SND[p.s2])p.s2=null;if(p.path)p.path=p.path.filter(x=>SND[x]);if(p.path&&p.path.length<2)p.path=null;p.pb??=16}S.weight??=0;S.cond??=0;S.spar??={on:0,k:0,seed:7};S.combos??=COMBOS()}else generate(S,'90er House, warm',5);
  if(G)G.apply(S);ready=true;snap='';commit();if(self.KO_READY)KO_READY(init);say('Bereit: Start drücken oder einen Beat beschreiben.')})();
