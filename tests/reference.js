// Erzeugt tests/reference.json aus der JS-Fassung: node tests/reference.js
const fs=require('fs'),vm=require('vm'),c={console,Math,performance};vm.createContext(c);
vm.runInContext(fs.readFileSync(__dirname+'/../ui/net.js','utf8')+fs.readFileSync(__dirname+'/../ui/engine.js','utf8')+`
;(()=>{const g=buildLib();while(!g.next().done);})();
var S={bpm:122,swing:16,cur:0,pads:['kick','clap','hat','open','rim','perc','shaker','snare'].map(t=>newPad(t,'')),pats:Array.from({length:8},()=>newPat(8)),song:[],master:{vol:0,tone:0,drive:.15,comp:.3,fb:.4}};
generate(S,'90er House, warm',5);S.pads[0].ks=cloneKick(SND[S.pads[0].s].d);S.pats[0].ln[2].st[3]=step(.7,{r:3,w:2});S.pats[0].ln[3].len=12;makeSong(S,'club');
S.combos=COMBOS();S.combos[3]={name:'Eigene',len:16,h:[['kick',0,1,0],['clap',4.5,.9,2],['hat',7.25,.4,0]]};S.pads[2].path=['f130','f140','f150','f160'];S.pads[2].pb=2;
// Kampf-Vergleich: jeder Gegner, Kondition, Kombos und K.O. in einem Ablauf
var fights=[0,1,2].map(k=>{const X=JSON.parse(JSON.stringify(S));X.cond=.8;X.weight=.5;X.spar={on:1,k,seed:4711};const r=rng(5),F={},hs=[],info=[];for(let n=0;n<320;n++){if(n==21)F.want=k;if(n==50)F.want=3;if(n==150)F.want=7;if(n==70)F.ko=1;if(n==122)F.ko=2;if(n==200)F.ko=1;if(n==205)F.ko=2;const q=seqStep(X,n,false,r,F);info.push([q.k,q.quiet?1:0,q.drop?1:0,q.who,q.combo??-1]);for(const h of q.hs)hs.push([n,h.l,h.o,h.v,h.p])}return{state:JSON.stringify(X),hs,info}});
var out={fights,state:JSON.stringify(S),lib:LIB.map(s=>[s.d.length,...[100,500,2000].map(i=>s.d[i]||0),s.d.reduce((a,x)=>a+x*x,0)]),
 loop:(()=>{const r=rng(42),o=[];for(let i=0;i<64;i++)for(const h of hits(S,0,i,r))o.push([i,h.l,h.o,h.v,h.p,h.a]);return o})(),
 song:(()=>{const r=rng(42),o=[],b=songBars(S);for(let i=0;i<b.length*16;i++)for(const h of hits(S,b[i>>4].e.pat,b[i>>4].b*16+i%16,r,b[i>>4].e))o.push([i,h.l,h.o,h.v,h.p,h.a]);return o})()};`,c);
fs.writeFileSync(__dirname+'/reference.json',JSON.stringify(c.out));
