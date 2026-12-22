// Checks the logic without a browser. Run it from the folder above: node test/check.js
const fs=require('fs');const vm=require('vm');
const code=fs.readFileSync('src/jobs.js','utf8').replace(/if\(typeof module[^\n]*/,'')+fs.readFileSync('src/core.js','utf8')+';({JOBS,settle,inspect,flipsOf,mean,raw,sheet,runRow,counterexample,fromRef,ladder,closed,contacts,tagOf,OPS,src,gateOf,onlyNand})';
const M=vm.runInThisContext(code);
const {JOBS,settle,inspect,flipsOf,mean,sheet,runRow,counterexample,fromRef,ladder,closed,contacts,tagOf}=M;
const REF=JSON.parse(fs.readFileSync('src/solutions.json')),SHORT=JSON.parse(fs.readFileSync('src/shortest.json'));
let ok=0,bad=[],maxC=0,rowsN=0;
const perms=n=>n===1?[[0]]:perms(n-1).flatMap(p=>Array.from({length:n},(_,i)=>{const q=p.slice();q.splice(i,0,n-1);return q}));
function check(j,fl,text,label){
  const c=fromRef(text);
  for(const ord of perms(j.in.length)){
    const r={id:j.id,flip:fl,ord,c},rows=sheet(r);rowsN+=rows.length;
    const f=inspect(c);if(!f.wired||f.open.length||(!j.next&&f.loop.size))bad.push(label+' inspect');
    rows.forEach((w,k)=>{const s=runRow(r,rows,k);if(s.out!==w.want||s.hunting)bad.push(label+' row '+k)});
  }
  const r={id:j.id,flip:fl,ord:j.in.map((_,i)=>i),c};
  if(j.next){const p=counterexample(r);if(p)bad.push(label+' counterexample '+JSON.stringify(p))}
  // ladder must conduct exactly when the circuit gives 1
  const tags=j.in.map((_,i)=>tagOf(j,fl,i)),L=ladder(c,tags,j.out[0]);const n=L.reduce((a,x)=>a+contacts(x.t),0);maxC=Math.max(maxC,n);
  const rows=sheet(r);rows.forEach((w,k)=>{const s=runRow(r,rows,k);
    const on=name=>{const i=tags.indexOf(name);if(i>=0)return rows[k].bits[i];const g=L.find(x=>x.coil===name);return s.v[g.gate]};
    for(const x of L){const v=x.gate?s.v[x.gate]:s.out;if(+closed(x.t,on)!==v)bad.push(label+' ladder '+x.coil+' row '+k)}});
  ok++;return{L,n};
}
for(const j of JOBS)for(const fl of flipsOf(j)){
  check(j,fl,REF[j.id][fl],j.id+fl);
  if(SHORT[j.id]&&SHORT[j.id][fl])check(j,fl,SHORT[j.id][fl],j.id+fl+' short')}
console.log('circuits checked',ok,'rows',rowsN,'most contacts',maxC,'problems',bad.length,bad.slice(0,8));
// wrong circuits must fail: flip one gate type in every reference
let caught=0,same=0;const swap={AND:['OR','NAND','XOR'],OR:['AND','NAND','XOR'],NAND:['AND','OR'],XOR:['OR','AND'],NOT:[]};
for(const j of JOBS)for(const fl of flipsOf(j)){const base=fromRef(REF[j.id][fl]);
  base.g.forEach((g,i)=>{for(const t of swap[g.t]){const c=JSON.parse(JSON.stringify(base));c.g[i].t=t;const r={id:j.id,flip:fl,ord:j.in.map((_,i)=>i),c};
    const rows=sheet(r);let fail=rows.some((w,k)=>{const s=runRow(r,rows,k);return s.out!==w.want||s.hunting});if(!fail&&j.next)fail=!!counterexample(r);
    // independent truth check
    fail?caught++:same++}})}
console.log('mutants caught',caught,'equivalent or missed',same);
// NAND-only versions
let nb=0,mx=0;for(const j of JOBS)for(const fl of flipsOf(j)){const c=M.onlyNand(fromRef(REF[j.id][fl])),r={id:j.id,flip:fl,ord:j.in.map((_,i)=>i),c},rows=sheet(r),f=inspect(c);mx=Math.max(mx,c.g.length);
  if(c.g.some(g=>g.t!=='NAND')||f.open.length||(!j.next&&f.loop.size)||rows.some((w,k)=>{const s=runRow(r,rows,k);return s.out!==w.want||s.hunting})||(j.next&&counterexample(r))){nb++;console.log('NAND bad',j.id,fl,c.g.length)}}
console.log('NAND-only versions bad:',nb,'largest',mx);
if(bad.length||nb)process.exit(1);
