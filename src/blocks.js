/* ---------- function blocks: logic with memory and time. One scan every 0.1 s, like a PLC task ---------- */
const GATES=Object.keys(OPS),ticks=s=>Math.round(s*10);
/* pins: names of the inputs. par: the numbers you set, [name, unit, first value]. go(memory of this block, inputs, numbers) -> output */
Object.assign(OPS,{
 RS:{n:2,pins:['S','R1'],go:(m,[s,r])=>m.q=+!!((m.q||s)&&!r)},
 SR:{n:2,pins:['S1','R'],go:(m,[s,r])=>m.q=+!!(s||(m.q&&!r))},
 TON:{n:1,pins:['IN'],par:[['PT','s',1]],go:(m,[i],[t])=>{m.n=i&&m.i?Math.min(m.n+1,ticks(t)):0;m.i=i;return+(!!i&&m.n>=ticks(t))}},
 TOF:{n:1,pins:['IN'],par:[['PT','s',1]],go:(m,[i],[t])=>{if(i){m.q=1;m.n=0}else if(m.q){m.n=m.i?0:m.n+1;if(m.n>=ticks(t))m.q=0}m.i=i;return m.q||0}},
 TP:{n:1,pins:['IN'],par:[['PT','s',1]],go:(m,[i],[t])=>{if(m.q){if(++m.n>=ticks(t))m.q=0}else if(i&&!m.i){m.q=1;m.n=0}m.i=i;return m.q||0}},
 EDGE:{n:1,pins:['CLK'],go:(m,[i])=>{const q=+(!!i&&!m.i);m.i=i;return q}},
 CTU:{n:2,pins:['CU','R'],par:[['PV','',2]],go:(m,[c,r],[n])=>{m.n=r?0:(m.n||0)+(c&&!m.i?1:0);m.i=c;return+(m.n>=n)}},
 LEVEL:{n:1,pins:['IN'],ana:1,par:[['ON','',50],['OFF','',60]],go:(m,[x],[on,off])=>{ // two switching points: hysteresis
  if(x==null)return m.q=0;if(on<off?x<=on:x>=on)m.q=1;else if(on<off?x>=off:x<=off)m.q=0;return m.q||0}}
});
const BLOCKS=Object.keys(OPS).filter(t=>OPS[t].go);
const outId=k=>k?'out'+k:'out',isOut=s=>s.startsWith('out'),outNo=s=>+s.slice(3)||0;

/* The scan: every gate and block once, sources first. A signal that runs back brings its value from the scan before. */
function compile(c,outs){
  const L=scanOrder(c,outs),pos={};L.forEach((g,i)=>pos[g.id]=i);
  const ref=s=>s==null?null:isIn(s)?[0,+s.slice(1)]:[1,pos[s]];
  return{L,pos,steps:L.map(g=>({o:OPS[g.t],a:g.a||[],from:Array.from({length:OPS[g.t].n},(_,p)=>ref(src(c,g.id,p)))})),outs:Array.from({length:outs},(_,k)=>ref(src(c,outId(k))))};
}
const powerOn=P=>({v:P.L.map(()=>0),m:P.L.map(()=>({}))});
function scanOnce(P,s,x){ // -> what each output gets
  const get=r=>r==null?null:r[0]?s.v[r[1]]:x[r[1]];
  P.steps.forEach((g,i)=>{const a=g.from.map(get),o=g.o;s.v[i]=o.go?o.go(s.m[i],o.ana?a:a.map(y=>y||0),g.a):o.n>1?o.f(a[0],a[1]):o.f(a[0])});
  return P.outs.map(get);
}

/* ---------- a timed job: numbers, wiring, test runs ---------- */
const isNum=(j,i)=>typeof j.in[i][1]==='object';            // an analog signal
const rawOf=(j,flip,i,v)=>isNum(j,i)?v:+(!!v!==!!(flip>>i&1));
const fill=(t,p)=>t.replace(/\{(\d)([+-][\d.]+)?\}/g,(_,k,d)=>+(p[k]+(d?+d:0)).toFixed(2));
function fromPlan(text,p){ // 'TON:{0} i0|AND g1 i1>g2' -> circuit
  const[a,o]=fill(text,p).split('>'),c={g:[],w:[]};
  a.split('|').forEach((s,k)=>{const[t,...f]=s.split(' '),[n,...v]=t.split(':'),id='g'+(k+1);
    c.g.push({id,t:n,u:.5,v:.5,...(v.length?{a:v.map(Number)}:{})});f.forEach((f,q)=>c.w.push({f,t:id,p:q}))});
  (o?o.split(' '):['g'+c.g.length]).forEach((f,k)=>c.w.push({f,t:outId(k),p:0}));return c;
}
function turnRound(c,flip){ // the same circuit for the other wiring: a NOT behind every flipped signal, or one less
  c=JSON.parse(JSON.stringify(c));let n=Math.max(0,...c.g.map(g=>+g.id.slice(1)));
  for(let i=0;flip>>i;i++)if(flip>>i&1){const s='i'+i,mine=c.w.filter(w=>w.f===s);let inv=null;
    for(const w of mine){const g=gateOf(c,w.t);
      if(g&&g.t==='NOT'){c.w=c.w.filter(x=>x!==w);c.g=c.g.filter(x=>x!==g);c.w.forEach(x=>{if(x.f===g.id)x.f=s;})}
      else{if(!inv){inv='g'+(++n);c.g.push({id:inv,t:'NOT',u:.5,v:.5});c.w.push({f:s,t:inv,p:0})}w.f=inv}}}
  return c;
}
const answerOf=(j,p,flip)=>turnRound(fromPlan(j.ref,p),flip);
/* a run: [[seconds after the last change, signal, meaning], ..., [tail]] -> {n, at:[[tick,signal,meaning]]} */
function runOf(list){let t=0;const at=[];for(const e of list){t+=ticks(e[0]);if(e.length>1)at.push([t,e[1],e[2]])}return{n:t,at}}
const helper=()=>({ // memory for the wanted behaviour, written without using any block
  held(k,c){const n=this['h'+k];return(this['h'+k]=c?(n==null||n<0?0:n+1):-1)/10},  // for how many seconds true, below 0 = not true
  rise(k,c){const r=!!c&&!this['r'+k];this['r'+k]=!!c;return r}});
function wanted(j,p,run){ // outputs per tick from the job text
  const m=helper(),x=j.x0?j.x0.slice():j.in.map(()=>0),o=j.out.map(()=>[]);let e=0;
  for(let t=0;t<=run.n;t++){while(e<run.at.length&&run.at[e][0]<=t){x[run.at[e][1]]=run.at[e][2];e++}
    j.spec(m,x.map((v,i)=>isNum(j,i)?v:!!v),p).forEach((v,k)=>o[k].push(+!!v))}
  return o;
}
function signals(j,flip,run){ // raw inputs per tick
  const x=(j.x0||j.in.map(()=>0)).map((v,i)=>rawOf(j,flip,i,v)),r=j.in.map(()=>[]);let e=0;
  for(let t=0;t<=run.n;t++){while(e<run.at.length&&run.at[e][0]<=t){const[,i,v]=run.at[e++];x[i]=rawOf(j,flip,i,v)}x.forEach((v,i)=>r[i].push(v))}
  return r;
}
function play(j,flip,run,c,upto){ // the circuit over a run; upto: stop there and hand back the state
  const P=compile(c,j.out.length),s=powerOn(P),X=signals(j,flip,run),o=j.out.map(()=>[]),end=upto==null?run.n:upto;let y;
  for(let t=0;t<=end;t++){y=scanOnce(P,s,X.map(r=>r[t]));y.forEach((v,k)=>o[k].push(v))}
  return{got:o,P,s,x:X.map(r=>r[end]),y};
}
function faults(want,got,tol=2){ // where they differ for longer than a scan or two, or where the output chatters
  const f=[];want.forEach((w,k)=>{const g=got[k],turns=[];let a=-1;
    for(let t=0;t<=w.length;t++){const bad=t<w.length&&w[t]!==g[t];if(bad&&a<0)a=t;if(!bad&&a>=0){if(t-a>tol)f.push({k,a,b:t-1});a=-1}
      if(t&&t<w.length&&g[t]!==g[t-1])turns.push(t)}
    for(let i=4;i<turns.length;i++)if(turns[i]-turns[i-4]<9&&!f.some(x=>x.chatter&&x.k===k&&turns[i-4]<=x.b+9&&(x.b=turns[i])))f.push({k,a:turns[i-4],b:turns[i],chatter:1})});
  return f.sort((a,b)=>a.a-b.a);
}
const times=j=>(j.p||[]).map(([u])=>u==='s');
function fair(j,p,run){ // a run where a tenth more or less would change the story is no fair test
  run={...run,n:run.n+25}; // look a bit further, so a change right at the end shows too
  const w=wanted(j,p,run),t=times(j);
  return[.3,-.3].every(d=>!t.some(x=>x)||!faults(w,wanted(j,p.map((v,i)=>t[i]?v+d:v),run),6).length);
}
const dice=n=>()=>{n=n+0x6D2B79F5|0;let t=Math.imul(n^n>>>15,1|n);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};
function chance(j,p,r){ // a random run that visits the interesting lengths and levels
  const S=times(j).map((t,i)=>t?p[i]:0).filter(Boolean),pick=a=>a[Math.floor(r()*a.length)],at=[],x=(j.x0||j.in.map(()=>0)).slice(),n=ticks(24+Math.max(4,...S)*5);
  const stay=()=>pick([.8,1.1,1.7,2.6,...S.flatMap(a=>[a-.7,a+.8,a+2.3,2*a+1.6])].filter(d=>d>=.8)),next=j.in.map(()=>1+r()*4);
  const level=i=>{const s=j.in[i][1],c=(j.p||[]).map(([u],k)=>u===s.u?p[k]:null).filter(v=>v!=null).concat(j.at&&j.at[i]||[]).sort((a,b)=>a-b),e=[s.lo,...c,s.hi],k=Math.floor(r()*(e.length-1)),w=e[k+1]-e[k],g=Math.min(w*.3,(s.hi-s.lo)*.03);
    return Math.round((e[k]+g+r()*(w-2*g))/s.st)*s.st};
  for(let t=0;t<n;){const i=next.indexOf(Math.min(...next));t=ticks(next[i]);if(t>=n)break;
    const y=x.slice();y[i]=isNum(j,i)?+level(i).toFixed(2):x[i]?0:1;
    if(y[i]!==x[i]&&!(j.free&&j.free(x,y))&&(!at.length||t-at[at.length-1][0]>=3)){x[i]=y[i];at.push([t,i,y[i]]);next[i]+=stay()}else next[i]+=.4}
  return{n,at};
}
function catchOut(j,p,flip,c,tries=60,seed=1){ // the shortest run found where the circuit and the job differ
  const ok=run=>!faults(wanted(j,p,run),play(j,flip,run,c).got,j.tol).length;
  for(const l of [j.run(p),...(j.runs?j.runs(p):[])]){const run=runOf(l);if(!ok(run))return run}
  if(j.fixed)return null;
  const r=dice(seed),mine=answerOf(j,p,flip),sure=run=>!faults(wanted(j,p,run),play(j,flip,run,mine).got,j.tol).length; // what my own circuit fails cannot count either
  for(let k=0;k<tries;k++){let run=chance(j,p,r);if(!fair(j,p,run)||ok(run)||!sure(run))continue;
    const f=faults(wanted(j,p,run),play(j,flip,run,c).got,j.tol)[0];run={n:Math.min(run.n,f.a+30),at:run.at.filter(e=>e[0]<=f.a)};
    for(let i=run.at.length-1;i>=0;i--){const less={n:run.n,at:run.at.filter((_,q)=>q!==i)};if(sane(j,less)&&fair(j,p,less)&&!ok(less)&&sure(less))run=less}
    return run}
  return null;
}
function sane(j,run){ // no change to the same value twice, nothing the job forbids
  const x=(j.x0||j.in.map(()=>0)).slice();
  return run.at.every(([,i,v])=>{const y=x.slice();y[i]=v;const good=v!==x[i]&&!(j.free&&j.free(x,y));x[i]=v;return good});
}
const mainRun=(j,p)=>runOf(j.run(p));

/* ---------- the same circuit as CODESYS structured text ---------- */
const FB={EDGE:'R_TRIG',LEVEL:'LEVEL'};
function asText(j,flip,c,tag){
  const L=scanOrder(c,j.out.length),pos={},name={},num={},say=[],vars=[];L.forEach((g,i)=>pos[g.id]=i);
  const uses=id=>c.w.filter(w=>w.f===id),back=g=>uses(g.id).some(w=>!isOut(w.t)&&pos[w.t]<=pos[g.id]);
  for(const g of L){const o=OPS[g.t];if(o.go||uses(g.id).length>1||back(g)){const k=o.go?(FB[g.t]||g.t):'M';num[k]=(num[k]||0)+1;name[g.id]=k+(o.go?'_':'')+num[k];vars.push([name[g.id],o.go&&g.t!=='LEVEL'?FB[g.t]||g.t:'BOOL'])}}
  const time=s=>'T#'+(Number.isInteger(s)?s+'s':Math.round(s*1000)+'ms');
  const see=(s,top)=>{if(s==null)return'FALSE';if(isIn(s))return tag(+s.slice(1));const g=gateOf(c,s),o=OPS[g.t];
    if(name[s])return o.go&&g.t!=='LEVEL'?name[s]+(g.t==='RS'||g.t==='SR'?'.Q1':'.Q'):name[s];return expr(g,top)};
  const expr=(g,top)=>{const a=[...Array(OPS[g.t].n)].map((_,p)=>src(c,g.id,p));
    if(g.t==='NOT')return'NOT '+see(a[0]);const s=see(a[0])+(g.t==='NAND'?' AND ':' '+g.t+' ')+see(a[1]);return g.t==='NAND'?`NOT (${s})`:top?s:`(${s})`};
  const call=(n,...q)=>{const one=`${n}(${q.join(', ')});`;return one.length<=68?one:`${n}(${q.join(',\n'+' '.repeat(n.length+1))});`}; // long calls go over several lines
  for(const g of L){if(!name[g.id])continue;const a=[...Array(OPS[g.t].n)].map((_,p)=>see(src(c,g.id,p),true)),n=name[g.id],v=g.a||[];
    say.push({RS:()=>call(n,'SET := '+a[0],'RESET1 := '+a[1]),SR:()=>call(n,'SET1 := '+a[0],'RESET := '+a[1]),EDGE:()=>call(n,'CLK := '+a[0]),CTU:()=>call(n,'CU := '+a[0],'RESET := '+a[1],'PV := '+v[0]),
      LEVEL:()=>{const[on,off]=v,up=on>=off;return`IF ${a[0]} ${up?'>=':'<='} ${on} THEN ${n} := TRUE;\nELSIF ${a[0]} ${up?'<=':'>='} ${off} THEN ${n} := FALSE;\nEND_IF;`}}[g.t]?.()||(OPS[g.t].go?call(n,'IN := '+a[0],'PT := '+time(v[0])):`${n} := ${expr(g,true)};`))}
  j.out.forEach((o,k)=>say.push(`${o[0]} := ${see(src(c,outId(k)),true)};`));
  const ana=j.in.map((_,i)=>i).filter(i=>isNum(j,i)),bit=j.in.map((_,i)=>i).filter(i=>!isNum(j,i)),kinds={};
  vars.forEach(([n,t])=>(kinds[t]=kinds[t]||[]).push(n));
  return{vars:['VAR',...(bit.length?[`  ${bit.map(tag).join(', ')} : BOOL;`]:[]),...(ana.length?[`  ${ana.map(tag).join(', ')} : REAL;`]:[]),`  ${j.out.map(o=>o[0]).join(', ')} : BOOL;`,...Object.entries(kinds).map(([t,n])=>`  ${n.join(', ')} : ${t};`),'END_VAR'].join('\n'),code:say.join('\n')};
}
