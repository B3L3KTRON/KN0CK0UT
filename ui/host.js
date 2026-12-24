// Brücke zwischen Oberfläche und C++-Engine. Wird nur in App und Plugin geladen, nicht im Browser-Prototyp.
{
const B=window.__JUCE__.backend,wait=new Map();let id=0;
B.addEventListener('__juce__complete',({promiseId,result})=>{wait.get(promiseId)?.(result);wait.delete(promiseId)});
const call=(...params)=>new Promise(r=>{wait.set(++id,r);B.emitEvent('__juce__invoke',{name:'ko',params,resultId:id})});
const pcm=async u=>{const i=new Int16Array(await(await fetch(u)).arrayBuffer()),o=new Float32Array(i.length);for(let k=0;k<i.length;k++)o[k]=i[k]/32767;return o};
const b64=d=>{const i=new Int16Array(d.length);for(let k=0;k<d.length;k++)i[k]=Math.max(-1,Math.min(1,d[k]))*32767;const u=new Uint8Array(i.buffer);let s='';for(let k=0;k<u.length;k+=32768)s+=String.fromCharCode(...u.subarray(k,k+32768));return btoa(s)};
let hostRuns=false,boxing=null;
self.KO_BOOT=async()=>{
  const st=document.createElement('style');st.textContent="@font-face{font-family:Archivo;src:url(/archivo.woff2);font-weight:100 900}claude-people,claude-share{display:none}#map{height:clamp(210px,29vh,370px)}body{user-select:none;-webkit-user-select:none}input{user-select:text;-webkit-user-select:text}";document.head.append(st);
  if(!CanvasRenderingContext2D.prototype.roundRect)CanvasRenderingContext2D.prototype.roundRect=function(x,y,w,h){this.rect(x,y,w,h)};
  const init=await call('init');init.samples=[];
  for(const s of init.own)try{init.samples.push({...s,d:await pcm('/sample/'+encodeURIComponent(s.id))})}catch(e){}
  PD.out=0;K['p.out']=['Ausgang',0,7,0,x=>x?'Out '+(x+1):'Main',2];
  ctx={outputLatency:0,get currentTime(){return performance.now()/1000}};
  let q=0,last='';const send=()=>{q=0;const j=JSON.stringify(S);if(j!==last){last=j;call('state',j)}};
  G={buf:()=>null,apply:()=>{if(ready&&!q)q=setTimeout(send,16)}};

  audio=()=>ctx;tick=()=>{};
  start=()=>{if(hostRuns)return say('Der Takt kommt gerade vom Host. Start und Stopp bitte in der DAW.');let n=0;if(songOn)for(let i=0;i<block;i++)n+=S.song[i].bars;clearTimeout(q);send();call('play',true,songOn,n)};
  stop=()=>{if(!hostRuns)call('play',false,songOn,0)};
  trig=(l,v=.9)=>{if(ready&&S.pads[l]){hitAt[l]=performance.now();call('trig',l,v)}};
  audition=s=>call('audition',s.id,10**(S.pads[sel].vol/20));
  ko=on=>{if(!ready)return;$('ko').classList.toggle('on',on);call('ko',on);if(!playing&&!on)HU.drop=performance.now()};
  fire=c=>{if(!ready||!S.combos[c])return;lastC=c;drawFight();clearTimeout(q);send();call('fire',c)};
  const click=$('son').onclick;$('son').onclick=()=>{click();call('song',songOn)};
  $('ex').onclick=async e=>{const x=e.target.dataset.x;if(!x||!ready)return;if((x=='song'||x=='smidi')&&!S.song.length)return say('Erst einen Song bauen.');clearTimeout(q);send();say('Export …');say(await call('export',x))};
  $('box').onclick=async()=>{if(!ready||boxing)return;if(hostRuns)return say('Bitte erst den Host stoppen.');stop();clearTimeout(q);send();const r=await call('mic');if(r)return say(r);boxing=true;$('box').setAttribute('aria-pressed',true)};
  const de=drawEd;drawEd=()=>{de();if(tab=='kanal'&&!init.app){const k=$('body').querySelector('.kn');k?.insertAdjacentHTML('beforeend',knob('p.out'))}};
  return init};
self.KO_READY=init=>{
  for(const p of S.pads)p.out??=0;if(init.song&&S.song.length){songOn=true;drawSong()}
  const add=addSample;addSample=(id,name,d,type)=>{const s=add(id,name,d,type);call('sample',id,name,s.type,b64(d));return s};
  $('make').querySelector('#gen').title='';
  B.addEventListener('ko',ev=>{
    hostRuns=ev.host;if(ev.host&&Math.abs(ev.bpm-S.bpm)>.01){S.bpm=Math.round(ev.bpm*100)/100;$('bpm').value=S.bpm}$('bpm').disabled=ev.host;
    if(ev.play!=playing){playing=ev.play;$('play').textContent=playing?(ev.host?'Host läuft':'Stopp'):'Start';$('play').classList.toggle('on',playing);if(!playing){vis.length=0;now=-1;HU.k=0;HU.q=false;document.querySelectorAll('.now').forEach(e=>e.classList.remove('now'))}}
    for(const l of ev.hits)vis.push({t:0,l});
    if(ev.step){const[s,pi,bi,p,k,q]=ev.step;vis.push({t:0,s,pi,bi,g:p,k,q,d:ev.drop});pos=p+1}
    for(const[c,n]of ev.combos)comboRec(c,n);
    if(ev.cur>=0&&ev.cur!=S.cur){S.cur=ev.cur;commit()}
    for(const[l,x,v]of ev.notes){hitAt[l]=performance.now();if(!rec||!playing||songOn||!S.pads[l])continue;const i=Math.round(x),k=recAt(l,i);if(k<0)continue;P().ln[l].st[k]=step(+v.toFixed(2),{n:+clamp(x-i,-.45,.45).toFixed(2)});commit(false);drawGrid()}
    if(boxing&&ev.box!=null){const b=ev.box;say(b<4?`Einzähler: ${4-Math.max(0,Math.floor(b))}`:`Aufnahme läuft, Schlag ${Math.min(8,Math.floor(b-4)+1)} von 8`)}
    if(boxing&&ev.mic){boxing=null;$('box').setAttribute('aria-pressed',false);pcm('/mic').then(d=>{let pk=0;for(const v of d)pk=Math.max(pk,Math.abs(v));if(pk<.02)return say('Es kam kaum Signal vom Mikrofon an. Eingang und Mikrofon-Freigabe prüfen.');const n=land(detect(d,{bpm:S.bpm,bars:2,mouth:true}),d,false);say(`${n} Schläge aus deiner Beatbox ins Raster gesetzt.`);if(n)start()})}
  })};
}
