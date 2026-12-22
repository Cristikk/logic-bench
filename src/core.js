/* ---------- logic core: no DOM in here ---------- */
const no=a=>a==null?null:1-a;
const both=(a,b)=>a===0||b===0?0:a==null||b==null?null:1; // null = nothing connected
const OPS={
 AND:{sym:'&',n:2,f:both},
 OR:{sym:'≥1',n:2,f:(a,b)=>no(both(no(a),no(b)))},
 NOT:{sym:'1',n:1,inv:1,f:no},
 NAND:{sym:'&',n:2,inv:1,f:(a,b)=>no(both(a,b))},
 XOR:{sym:'=1',n:2,f:(a,b)=>a==null||b==null?null:a^b}
};
/* A circuit is {g:[{id,t,u,v}], w:[{f,t,p}]}. Sources are 'i0'.. or a gate id, targets a gate id (pin p) or 'out'. */
const src=(c,n,p=0)=>{const w=c.w.find(w=>w.t===n&&w.p===p);return w?w.f:null};
const gateOf=(c,id)=>c.g.find(g=>g.id===id);
const isIn=s=>s!=null&&s[0]==='i';
function scanOrder(c,outs=1){ // sources first, the gate at the output last, like a PLC scan
  const seen=new Set,list=[];
  const walk=id=>{const g=gateOf(c,id);if(!g||seen.has(id))return;seen.add(id);
    for(let p=0;p<OPS[g.t].n;p++){const s=src(c,id,p);if(s&&!isIn(s))walk(s)}list.push(g)};
  for(let k=0;k<outs;k++){const o=src(c,k?'out'+k:'out');if(o&&!isIn(o))walk(o)}
  c.g.forEach(g=>walk(g.id));
  return list;
}
function settle(c,bits,mem){ // scan until nothing changes; mem holds the gate states of the last scan
  const v={};c.g.forEach(g=>v[g.id]=mem&&g.id in mem?mem[g.id]:0);
  const val=s=>s==null?null:isIn(s)?bits[+s.slice(1)]:s in v?v[s]:null;
  const list=scanOrder(c);let moved=true,n=0;
  while(moved&&n++<60){moved=false;
    for(const g of list){const o=OPS[g.t],x=o.n>1?o.f(val(src(c,g.id,0)),val(src(c,g.id,1))):o.f(val(src(c,g.id,0)));
      if(x!==v[g.id]){v[g.id]=x;moved=true}}}
  return{v,out:val(src(c,'out')),hunting:moved,val};
}
function inspect(c,outs=1){ // what really reaches the output, empty pins on the way, and signals that run in a circle
  const used=new Set,open=[],loop=new Set,path=[],bare=[];
  const walk=id=>{
    if(path.includes(id)){path.slice(path.indexOf(id)).forEach(x=>loop.add(x));return}
    if(used.has(id))return;used.add(id);path.push(id);
    const g=gateOf(c,id);
    for(let p=0;p<OPS[g.t].n;p++){const s=src(c,id,p);if(s==null)open.push(id+':'+p);else if(!isIn(s))walk(s)}
    path.pop()};
  for(let k=0;k<outs;k++){const o=src(c,k?'out'+k:'out');if(o==null)bare.push(k);else if(!isIn(o))walk(o)}
  return{wired:!bare.length,bare,used,open,loop};
}
/* wiring variants: bit i of flip set = signal i uses its other tag, 1 and 0 swap meaning */
const jobOf=id=>JOBS.find(j=>j.id===id);
function flipsOf(j){const f=j.in.map((s,i)=>s[3]?1<<i:0).filter(Boolean);
  return j.tie?[0,f.reduce((a,b)=>a|b,0)]:f.reduce((r,b)=>r.concat(r.map(x=>x|b)),[0])}
const mean=(j,flip,bits)=>j.in.map((s,i)=>!!bits[i]!==!!(flip>>i&1));
const raw=(j,flip,m)=>j.in.map((s,i)=>+(!!m[i]!==!!(flip>>i&1)));
const tagOf=(j,flip,i)=>flip>>i&1?j.in[i][3]:j.in[i][0];
const wordOf=(j,flip,i,b)=>j.in[i][!!b!==!!(flip>>i&1)?1:2];
/* the test sheet: every combination, or the steps of a sequence; each row knows what is wanted */
function sheet(r){
  const j=jobOf(r.id),n=j.in.length;
  if(!j.next)return Array.from({length:1<<n},(_,k)=>{const bits=Array(n).fill(0);r.ord.forEach((s,i)=>bits[s]=k>>(n-1-i)&1);
    return{bits,want:+!!j.f(...mean(j,r.flip,bits))}});
  let q=0;
  return (r.path||j.seq.map(s=>raw(j,r.flip,[...s].map(Number)))).map((bits,i,all)=>{
    const m=mean(j,r.flip,bits);q=j.next(q,...m);
    const ch=i?bits.findIndex((b,x)=>b!==all[i-1][x]):-1;
    return{bits,want:+!!(j.o?j.o(q,...m):q),say:ch<0?'Power on':tagOf(j,r.flip,ch)+' '+wordOf(j,r.flip,ch,bits[ch])}});
}
function runRow(r,rows,k){ // the circuit in row k; for a sequence, everything before it is played first
  if(!jobOf(r.id).next)return settle(r.c,rows[k].bits,{});
  let s={v:{}};for(let i=0;i<=k;i++)s=settle(r.c,rows[i].bits,s.v);return s;
}
function counterexample(r){ // memory jobs: shortest switch sequence where circuit and job differ
  const j=jobOf(r.id),b0=raw(j,r.flip,[...j.seq[0]].map(Number)),m0=mean(j,r.flip,b0),q0=j.next(0,...m0);
  const outOf=(q,m)=>+!!(j.o?j.o(q,...m):q),key=(b,q,v)=>b.join('')+(+!!q)+Object.values(v).join('');
  const s0=settle(r.c,b0,{});if(s0.out!==outOf(q0,m0)||s0.hunting)return[b0];
  const todo=[{b:b0,q:q0,v:s0.v,path:[b0]}],seen=new Set([key(b0,q0,s0.v)]);
  while(todo.length&&seen.size<4000){const x=todo.shift(),mx=mean(j,r.flip,x.b);
    for(let i=0;i<x.b.length;i++){const b=x.b.slice();b[i]^=1;const m=mean(j,r.flip,b);if(j.free&&j.free(mx,m))continue;
      const q=j.next(x.q,...m),s=settle(r.c,b,x.v),path=[...x.path,b];
      if(s.out!==outOf(q,m)||s.hunting)return path;
      const k=key(b,q,s.v);if(!seen.has(k)){seen.add(k);todo.push({b,q,v:s.v,path})}}}
  return null;
}
function fromRef(text){ // 'NOT i1|AND i0 g1' -> circuit, last gate drives the output
  const c={g:[],w:[]};
  text.split('|').forEach((s,k)=>{const[t,...a]=s.split(' '),id='g'+(k+1);c.g.push({id,t,u:.5,v:.5});a.forEach((f,p)=>c.w.push({f,t:id,p}))});
  c.w.push({f:'g'+c.g.length,t:'out',p:0});return c;
}
function onlyNand(c){ // the same circuit built from NAND gates, without double inversions
  const list=[],key={},made={},wait=s=>isIn(s)?s:made[s]||'?'+s;
  const nand=(a,b)=>{const k=[a,b].sort().join();if(!key[k]){key[k]='n'+list.length;list.push([a,b])}return key[k]};
  const inv=x=>{const y=x[0]==='n'&&list[+x.slice(1)];return y&&y[0]===y[1]?y[0]:nand(x,x)};
  scanOrder(c).forEach(g=>{const a=wait(src(c,g.id,0)),b=OPS[g.t].n>1?wait(src(c,g.id,1)):a,m=()=>nand(a,b);
    made[g.id]={NOT:()=>inv(a),NAND:m,AND:()=>inv(m()),OR:()=>nand(inv(a),inv(b)),XOR:()=>nand(nand(a,m()),nand(b,m()))}[g.t]()});
  let top=made[src(c,'out')];const real=s=>s[0]==='?'?made[s.slice(1)]:s;
  if(isIn(top)||top[0]==='?')top=nand(nand(top,top),nand(top,top));
  const id={},r={g:[],w:[]},go=n=>{if(id[n])return;id[n]='g'+(r.g.length+1);r.g.push({id:id[n],t:'NAND',u:.5,v:.5});list[+n.slice(1)].forEach((s,p)=>{s=real(s);if(!isIn(s))go(s);r.w.push({f:isIn(s)?s:id[s],t:id[n],p})})};
  go(real(top));r.w.push({f:id[real(top)],t:'out',p:0});return r;
}
/* ---------- ladder: gates become contacts in series and parallel ---------- */
const C=(name,nc)=>({k:'c',name,nc:!!nc});
const keyOf=t=>t.k==='c'?(t.nc?'/':'')+t.name:t.k+'('+t.a.map(keyOf).sort().join(',')+')';
const NEVER={k:'0',a:[]},ALWAYS={k:'1',a:[]};
function join(k,a){ // k 'S' series or 'P' parallel; drops doubles and branches that change nothing
  const zero=k==='S'?'0':'1',one=k==='S'?'1':'0',other=k==='S'?'P':'S',list=[],keys=[];
  for(const x of a.flatMap(x=>x.k===k?x.a:[x])){if(x.k===zero)return x;if(x.k===one)continue;const y=keyOf(x);if(!keys.includes(y)){keys.push(y);list.push(x)}}
  for(const x of list)if(x.k==='c'&&keys.includes((x.nc?'':'/')+x.name))return k==='S'?NEVER:ALWAYS;
  const parts=x=>x.k===other?x.a.map(keyOf):[keyOf(x)];
  const keep=list.filter((x,i)=>!list.some((y,m)=>m!==i&&parts(y).every(q=>parts(x).includes(q))&&(parts(y).length<parts(x).length||m<i)));
  return keep.length>1?{k,a:keep}:keep[0]||(k==='S'?ALWAYS:NEVER);
}
const contacts=t=>t.k==='c'?1:t.a.reduce((n,x)=>n+contacts(x),0);
function ladder(c,tags,outTag){ // -> [{coil,gate,t}], helper relays first
  const top=src(c,'out');if(top==null)return[];
  if(isIn(top))return[{coil:outTag,gate:null,t:C(tags[+top.slice(1)])}];
  const cut=new Map;
  const cycle=()=>{const done=new Set,path=[];let hit=null;
    const walk=(id,first)=>{if(hit||isIn(id)||(cut.has(id)&&!first))return;if(path.includes(id)){hit=path.slice(path.indexOf(id));return}
      if(done.has(id))return;path.push(id);const g=gateOf(c,id);for(let p=0;p<OPS[g.t].n;p++)walk(src(c,id,p));path.pop();done.add(id)};
    walk(top,true);for(const id of [...cut.keys()])if(!hit){done.delete(id);walk(id,true)}
    return hit};
  let ring,n=0;
  while((ring=cycle())&&n<9){const id=ring.includes(top)?top:ring.find(g=>c.w.some(w=>w.f===g&&!ring.includes(w.t)))||ring[0];
    cut.set(id,id===top?outTag:'M'+(++n))}
  const ex=(s,neg,first)=>{
    if(isIn(s))return C(tags[+s.slice(1)],neg);
    if(cut.has(s)&&!first)return C(cut.get(s),neg);
    const g=gateOf(c,s),a=src(c,s,0),b=src(c,s,1);
    if(g.t==='NOT')return ex(a,!neg);
    if(g.t==='XOR')return join('P',[join('S',[ex(a),ex(b,!neg)]),join('S',[ex(a,true),ex(b,neg)])]);
    const flip=neg!==(g.t==='NAND');
    return join((g.t==='OR')!==flip?'P':'S',[ex(a,flip),ex(b,flip)]);
  };
  const rungs=[];for(const[id,name]of cut)if(id!==top)rungs.push({coil:name,gate:id,t:ex(id,false,true)});
  rungs.push({coil:outTag,gate:top,t:ex(top,false,true)});
  return rungs;
}
const closed=(t,on)=>t.k==='c'?!!on(t.name)!==t.nc:t.k==='1'||t.k!=='0'&&(t.k==='S'?t.a.every(x=>closed(x,on)):t.a.some(x=>closed(x,on)));
