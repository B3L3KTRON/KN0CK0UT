// Erzeugt tests/reference.json aus der JS-Fassung: node tests/reference.js
const fs=require('fs'),vm=require('vm'),c={console,Math,performance};vm.createContext(c);
vm.runInContext(fs.readFileSync(__dirname+'/../ui/net.js','utf8')+fs.readFileSync(__dirname+'/../ui/engine.js','utf8')+`
;(()=>{const g=buildLib();while(!g.next().done);})();
var S={bpm:122,swing:16,cur:0,pads:['kick','clap','hat','open','rim','perc','shaker','snare'].map(t=>newPad(t,'')),pats:Array.from({length:8},()=>newPat(8)),song:[],master:{vol:0,tone:0,drive:.15,comp:.3,fb:.4}};
generate(S,'90er House, warm',5);S.pads[0].ks=cloneKick(SND[S.pads[0].s].d);S.pats[0].ln[2].st[3]=step(.7,{r:3,w:2});S.pats[0].ln[3].len=12;makeSong(S,'club');
var out={state:JSON.stringify(S),lib:LIB.map(s=>[s.d.length,...[100,500,2000].map(i=>s.d[i]||0),s.d.reduce((a,x)=>a+x*x,0)]),
 loop:(()=>{const r=rng(42),o=[];for(let i=0;i<64;i++)for(const h of hits(S,0,i,r))o.push([i,h.l,h.o,h.v,h.p,h.a]);return o})(),
 song:(()=>{const r=rng(42),o=[],b=songBars(S);for(let i=0;i<b.length*16;i++)for(const h of hits(S,b[i>>4].e.pat,b[i>>4].b*16+i%16,r,b[i>>4].e))o.push([i,h.l,h.o,h.v,h.p,h.a]);return o})()};`,c);
fs.writeFileSync(__dirname+'/reference.json',JSON.stringify(c.out));
