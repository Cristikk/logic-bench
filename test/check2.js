// Checks the timed jobs without a browser. Run it from the folder above: node test/check2.js
const fs=require('fs'),vm=require('vm');
const M=vm.runInThisContext(fs.readFileSync('src/jobs.js','utf8').replace(/if\(typeof module[^\n]*/,'')+fs.readFileSync('src/jobs2.js','utf8')+fs.readFileSync('src/core.js','utf8')+fs.readFileSync('src/blocks.js','utf8')+';({JOBS,LEVELS,OPS,GATES,BLOCKS,flipsOf,answerOf,mainRun,runOf,wanted,play,faults,fair,chance,catchOut,dice,sane,inspect,asText,tagOf,ticks,fill})');
const{JOBS,OPS,flipsOf,answerOf,mainRun,runOf,wanted,play,faults,fair,chance,catchOut,dice,sane,inspect,asText,tagOf}=M;
const only=process.argv[2],T=JOBS.filter(j=>j.tm&&(!only||j.id===only));
const combos=j=>(j.p||[]).reduce((r,[,...v])=>r.flatMap(a=>v.map(x=>[...a,x])),[[]]);
const ids=JOBS.map(j=>j.id);ids.forEach((x,i)=>{if(ids.indexOf(x)!==i)throw Error('two jobs are called '+x)});
let bad=0,runs=0,circuits=0,unfair=0;const no=t=>{bad++;console.log('WRONG',t)};
for(const j of T){
  let share=0,tried=0;
  for(const p of combos(j)){
    const list=[mainRun(j,p),...(j.runs?j.runs(p).map(runOf):[])];
    list.forEach((run,k)=>{if(!sane(j,run))no(`${j.id} [${p}] run ${k}: a change that changes nothing or is not allowed`);if(!(j.fixed&&j.tol)&&!fair(j,p,run))no(`${j.id} [${p}] run ${k}: not a fair test`);if(run.n>900)no(`${j.id} [${p}] run ${k} is ${run.n/10} s long`)});
    for(const flip of flipsOf(j)){const c=answerOf(j,p,flip),f=inspect(c,j.out.length);circuits++;
      if(!f.wired||f.open.length)no(`${j.id} flip ${flip}: pins open`);if(c.g.some(g=>!f.used.has(g.id)))no(`${j.id} flip ${flip}: spare gate`);
      const tag=i=>j.in[i][3]&&flip>>i&1?j.in[i][3]:j.in[i][0];if(/undefined|NaN/.test(asText(j,flip,c,tag).code))no(`${j.id} text`);
      for(const run of list){runs++;const e=faults(wanted(j,p,run),play(j,flip,run,c).got,j.tol);if(e.length)no(`${j.id} [${p}] flip ${flip}: output ${e[0].k} differs from ${e[0].a/10} to ${e[0].b/10} s`)}
      if(!j.fixed){const r=dice(circuits);for(let k=0;k<25;k++){const run=chance(j,p,r);tried++;if(!fair(j,p,run)){unfair++;continue}share++;runs++;
        const e=faults(wanted(j,p,run),play(j,flip,run,c).got,j.tol);if(e.length){no(`${j.id} [${p}] flip ${flip} random run ${k}: output ${e[0].k} differs from ${e[0].a/10} to ${e[0].b/10} s  ${JSON.stringify(run.at)}`);break}}}}}
  if(!j.fixed&&share<tried*.3)console.log('note',j.id,'only',Math.round(share/tried*100)+'% of the random runs are fair');
}
console.log(`${T.length} jobs, ${circuits} circuits, ${runs} runs, wrong: ${bad}`);
// circuits with one mistake must not pass
const swap={AND:['OR','NAND','XOR'],OR:['AND','XOR'],XOR:['OR','AND'],RS:['SR'],SR:['RS'],TON:['TOF','TP'],TOF:['TON','TP'],TP:['TON','TOF'],EDGE:[],CTU:[],LEVEL:[]};let got=0;const missed=[];
for(const j of T){const p=combos(j)[0];for(const flip of flipsOf(j).slice(0,2)){const base=answerOf(j,p,flip),copy=()=>JSON.parse(JSON.stringify(base)),list=[];
  base.g.forEach((g,i)=>{(swap[g.t]||[]).forEach(t=>{const c=copy();c.g[i].t=t;list.push([`${g.id} ${g.t}->${t}`,c])});
    (g.a||[]).forEach((v,k)=>[.7,1.4].forEach(q=>{const c=copy(),w=Math.round(v*q*10)/10;if(g.t==='CTU'&&Math.round(v*q)===v)return;c.g[i].a[k]=g.t==='CTU'?Math.round(v*q):w;list.push([`${g.id} ${g.t} ${v}->${c.g[i].a[k]}`,c])}));
    if(g.t==='EDGE'||g.t==='NOT'){const c=copy(),s=c.w.find(w=>w.t===g.id);if(s&&s.f!==g.id){c.w.forEach(w=>{if(w.f===g.id)w.f=s.f});c.w=c.w.filter(w=>w!==s);c.g=c.g.filter(x=>x.id!==g.id);list.push([`${g.id} ${g.t} left out`,c])}}});
  for(const[what,c]of list)catchOut(j,p,flip,c)?got++:missed.push(`${j.id}/${flip} ${what}`)}}
console.log('mistakes caught',got,'not caught',missed.length);missed.forEach(x=>console.log('  ',x));
if(bad)process.exit(1);
