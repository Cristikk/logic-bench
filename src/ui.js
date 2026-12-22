/* ---------- small helpers ---------- */
const $=id=>document.getElementById(id);
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const calm=matchMedia('(prefers-reduced-motion:reduce)');
const cl=x=>Math.max(0,Math.min(1,x));
const rnd=n=>Math.floor(Math.random()*n);
const mix=a=>{a=a.slice();for(let i=a.length-1;i>0;i--){const k=rnd(i+1);[a[i],a[k]]=[a[k],a[i]]}return a};
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const wbr=t=>esc(t).replace(/_/g,'_<wbr>');
const whole=t=>esc(t).replace(/\S+-\S+/g,'<span class="nb">$&</span>'); // keeps E-stop on one line
const plural=(n,w)=>n+' '+w+(n===1?'':'s');
const KEY='logicbench.v2';

/* ---------- state: st is saved, S is the job on the bench ---------- */
let st,S;
let mem={},now={v:{},out:null,val:()=>null},step=null;      // gate states, last scan, step shown (memory jobs)
let res=null,fails=[],flags=new Set,wrongPlan=new Set;       // last test
let hist=[],fut=[],sel=null,arm=null,act=null,sweep=null,left=null; // left: a half-built job that was shuffled away
const job=()=>jobOf(S.id);
const tags=()=>job().in.map((_,i)=>tagOf(job(),S.flip,i));
const solved=id=>(st.jobs[id]||{}).s||0;                     // 0 no, 1 with help, 2 alone, 3 right first time
const blank=()=>({v:2,jobs:{},q:[],lv:[0,1,1,1,1],nand:false,epoch:0,log:[],cur:null});

function bench(id,flip,ord){const j=jobOf(id);return{id,flip,ord,bits:j.next?raw(j,flip,[...j.seq[0]].map(Number)):j.in.map(()=>0),
  c:{g:[],w:[]},n:1,help:0,peek:false,known:false,plan:[],tests:0,done:0,path:null}}
function deal(id){ // a job with freshly shuffled wiring and switch order
  const j=jobOf(id),all=flipsOf(j),was=(st.jobs[id]||{}).f,pool=all.length>1?all.filter(f=>f!==was):all;
  const flip=pool[rnd(pool.length)];
  st.jobs[id]={...st.jobs[id],f:flip};left=S&&!S.done&&S.c.g.length?S:null;
  S=st.cur=bench(id,flip,mix(j.in.map((_,i)=>i)));fresh();
}
function refill(){ // open jobs first, easy ones early; when all are solved alone, any order
  const on=JOBS.filter(j=>st.lv[j.lv]),open=on.filter(j=>solved(j.id)<2);
  st.q=(open.length?open.map(j=>[j.lv+Math.random()*1.5,j.id]).sort((a,b)=>a[0]-b[0]).map(x=>x[1]):mix(on.map(j=>j.id))).filter(id=>!S||id!==S.id);
}
function next(){
  if(S&&!S.done&&solved(S.id)<2&&!st.q.includes(S.id)&&st.lv[job().lv])st.q.splice(Math.min(4+rnd(4),st.q.length),0,S.id); // skipped: later again
  if(!st.q.length)refill();
  deal(st.q.shift()||(S?S.id:'lamp'));
}
function fresh(){mem={};step=job().next?0:null;res=null;fails=[];flags.clear();wrongPlan.clear();hist=[];fut=[];sel=arm=act=null;shut();
  scan();drawJob();drawSheet();build();drawRung();drawTally();drawWins();idle();save()}
function scan(){now=settle(S.c,S.bits,mem);mem=now.v}

let timer;
function save(){clearTimeout(timer);timer=setTimeout(flush,120)}
function flush(){clearTimeout(timer);if(st)try{localStorage.setItem(KEY,JSON.stringify(st))}catch(e){}}
addEventListener('pagehide',flush);

/* ---------- job card ---------- */
const STEPS=['Give me a hint','Another hint','Which gates do I need?','Show me a solution'];
const solution=()=>{const c=fromRef(REF[S.id][S.flip]);return st.nand?onlyNand(c):c};
const parts=c=>{const n={};c.g.forEach(({t})=>n[t]=(n[t]||0)+1);const a=Object.entries(n).map(([t,k])=>k+' '+t);return a.length>1?a.slice(0,-1).join(', ')+' and '+a[a.length-1]:a[0]};
function drawJob(){
  const j=job();$('name').innerHTML=whole(j.name);$('say').textContent=j.say;
  $('io').innerHTML=S.ord.map(i=>`<li><span class="tag">${wbr(tagOf(j,S.flip,i))}</span>${[1,0].map(b=>`<button data-i="${i}" data-b="${b}"><b>${b}</b>${esc(wordOf(j,S.flip,i,b))}</button>`).join('')}</li>`).join('')
    +`<li class="o"><span class="tag">${wbr(j.out[0])}</span>${[1,0].map(b=>`<span data-o="${b}"><b>${b}</b>${esc(j.out[b?1:2])}</span>`).join('')}</li>`;
  drawHints();
}
function drawHints(){
  const h=S.help,p=job().hint.slice(0,h);
  if(h>2)p.push('For this wiring you can do it with '+parts(solution())+'.');
  if(h>3)p.push('This is one way to build it. Follow each signal on the plate, then clear the plate and build it again from memory.');
  $('hints').innerHTML=p.map(t=>`<p>${esc(t)}</p>`).join('')+(h<4?`<button class="btn" id="hint">${STEPS[h]}</button>`:'');
}
$('io').onclick=e=>{const b=e.target.closest('button');if(b)setBit(+b.dataset.i,+b.dataset.b)};
$('hints').onclick=e=>{if(e.target.id!=='hint')return;S.help++;if(S.help>3)load(solution());drawHints();save();const b=$('hint');if(b)b.focus()};
function load(c){ // puts a finished circuit on the plate, wires crossing as little as possible
  const before=pic(),lay=()=>{const to=arrange();c.g.forEach(g=>Object.assign(g,to[g.id]))};S.c=c;S.n=c.g.length+1;measure();lay();
  const across=s=>B.V?tapAt(s).x:tapAt(s).y;
  c.g.forEach(g=>{const w=c.w.filter(w=>w.t===g.id).sort((a,b)=>across(a.f)-across(b.f));if(w.length>1)w.forEach((x,p)=>x.p=p)});lay();
  commit(before)}

/* ---------- truth table or test steps ---------- */
const rowNow=()=>job().next?step:S.ord.reduce((k,s)=>k*2+S.bits[s],0);
function drawSheet(){
  const j=job(),seq=!!j.next,rows=sheet(S),o=j.out[0];
  $('shead').textContent=seq?'Test steps':'Truth table';
  $('plan').textContent=S.known?(seq?'Tap a step to play the test up to that point.':'Tap a row to set the switches to it.')
    :(seq?`What should ${o} do at each step?`:`What should ${o} be in each row?`)+' Fill in "Want" first to plan it, or just start wiring.';
  $('tt').innerHTML=`<thead><tr><th class="k"><span hidden>Row</span></th>${seq?'<th class="st">Step</th>':S.ord.map(i=>`<th>${wbr(tagOf(j,S.flip,i))}</th>`).join('')}<th class="want">Want</th><th class="got">Got</th></tr></thead><tbody>`+
    rows.map((r,k)=>{const x=res&&res[k];
      return`<tr data-k="${k}"${x&&!x.ok?' class="miss"':''}><td class="k"><button aria-label="Go to ${seq?'step':'row'} ${k+1}">${k+1}</button></td>`+
      (seq?`<td class="st">${wbr(r.say)}</td>`:S.ord.map(i=>`<td class="${r.bits[i]?'one':''}">${r.bits[i]}</td>`).join(''))+
      `<td class="want">${S.known?`<span class="${r.want?'one':''}">${r.want}</span>`:`<button data-w="${k}" class="${wrongPlan.has(k)?'no':''}" aria-label="Wanted in ${seq?'step':'row'} ${k+1}">${S.plan[k]==null?'?':S.plan[k]}</button>`}</td>`+
      `<td class="got">${x?gotCell(x):''}</td></tr>`}).join('')+'</tbody>';
  $('pbtns').hidden=S.known;$('check').disabled=!S.plan.some(x=>x!=null);
  markRow();
}
const gotCell=x=>x.hunting?'<b>?</b> ✗':`${x.got} ${x.ok?'<span class="good">✓</span>':'✗'}`;
function markRow(){const k=rowNow();$('tt').querySelectorAll('tbody tr').forEach((r,i)=>r.classList.toggle('cur',i===k))}
$('tt').onclick=e=>{if(sweep)return hurry();
  const w=e.target.closest('[data-w]');
  if(w){const k=+w.dataset.w;S.plan[k]=S.plan[k]==null?1:S.plan[k]===1?0:null;wrongPlan.delete(k);w.textContent=S.plan[k]==null?'?':S.plan[k];w.className='';$('check').disabled=!S.plan.some(x=>x!=null);save();return}
  const r=e.target.closest('tbody tr');if(r){goRow(+r.dataset.k);speak()}};
$('check').onclick=()=>{const rows=sheet(S);wrongPlan.clear();let n=0;rows.forEach((r,k)=>{if(S.plan[k]!=null){n++;if(S.plan[k]!==r.want)wrongPlan.add(k)}});
  const bad=wrongPlan.size,all=n===rows.length;if(all&&!bad)S.known=true;drawSheet();
  $('plan').textContent=all&&!bad?'Your column is right. Now build it.':bad?`${bad} of ${n} ${bad===1?'is':'are'} wrong, marked in red. Read the job again for ${bad===1?'that row':'those rows'}.`:`All ${n} are right so far.`;save()};
$('fill').onclick=()=>{S.known=S.peek=true;wrongPlan.clear();drawSheet();save()};

/* ---------- switches ---------- */
function setBit(i,b){if(sweep)return hurry();S.bits[i]=b;step=null;scan();paint();speak();save()}
function goRow(k){const rows=sheet(S);S.bits=rows[k].bits.slice();now=runRow(S,rows,k);mem=now.v;step=k;paint();save()}

/* ---------- plate geometry: u runs from the switches to the output, v across ---------- */
const svg=$('b'),bw=$('bw'),B={};
function measure(){
  const W=bw.clientWidth,H=bw.clientHeight;if(!W||!H)return false;
  const V=W<600,n=S.ord.length,big=W>=800;
  Object.assign(B,{W,H,V,gw:V?72:big?88:74,gh:V?46:big?62:54,dp:V?18:big?16:14,ld:V?17:19});
  if(V){const g=6,w=Math.min(136,(W-g*(n+1))/n),h=86,y=H-h-7,x0=(W-w*n-g*(n-1))/2;
    B.in=S.ord.map((s,i)=>({s,x:x0+i*(w+g),y,w,h,px:x0+i*(w+g)+w/2,py:y-14}));
    const ow=Math.min(236,W-20),oh=68;B.out={x:(W-ow)/2,y:7,w:ow,h:oh,px:W/2,py:7+oh+14};
    B.m0=y-14-19-B.gh/2;B.m1=B.out.py+19+B.ld+B.gh/2;B.c0=B.gw/2+8;B.c1=W-B.gw/2-8;
  }else{const w=big?172:132,p=H/n,h=Math.min(72,p-10);
    B.in=S.ord.map((s,i)=>({s,x:9,y:p*(i+.5)-h/2,w,h,px:9+w+14,py:p*(i+.5)}));
    const ow=big?118:92,oh=126;B.out={x:W-9-ow,y:H/2-oh/2,w:ow,h:oh,px:W-9-ow-14,py:H/2};
    B.m0=9+w+14+(big?44:24)+B.gw/2;B.m1=B.out.px-(big?40:22)-B.ld-B.gw/2;B.c0=B.gh/2+8;B.c1=H-B.gh/2-8}
  return true;
}
const at=g=>{const m=B.m0+g.u*(B.m1-B.m0),c=B.c0+g.v*(B.c1-B.c0);return B.V?{x:c,y:m}:{x:m,y:c}};
const uv=(x,y)=>{const m=B.V?y:x,c=B.V?x:y;return{u:cl((m-B.m0)/(B.m1-B.m0)),v:cl((c-B.c0)/(B.c1-B.c0))}};
function pinAt(id,p){ // where a signal goes in
  if(id==='out')return{x:B.out.px,y:B.out.py};
  const g=gateOf(S.c,id),c=at(g),d=OPS[g.t].n<2?0:p?B.dp:-B.dp;return B.V?{x:c.x+d,y:c.y+B.gh/2}:{x:c.x-B.gw/2,y:c.y+d}}
function tapAt(s){ // where a signal comes out
  if(isIn(s)){const i=B.in.find(i=>i.s===+s.slice(1));return{x:i.px,y:i.py}}
  const c=at(gateOf(S.c,s));return B.V?{x:c.x,y:c.y-B.gh/2-B.ld}:{x:c.x+B.gw/2+B.ld,y:c.y}}
function route(a,b,k=0){
  const f=n=>Math.round(n*10)/10,M=B.V?p=>[-p.y,p.x]:p=>[p.x,p.y],P=(m,c)=>B.V?f(c)+','+f(-m):f(m)+','+f(c);
  const[am,ac]=M(a),[bm,bc]=M(b);
  if(bm>am+4||bm>am-34&&Math.abs(ac-bc)>24){const d=bm>am+40?Math.min(150,(bm-am)*.5):Math.max(9,Math.min(36,Math.abs(ac-bc)*.45));return`M${P(am,ac)}C${P(am+d,ac)} ${P(bm-d,bc)} ${P(bm,bc)}`}
  // the signal runs back: take a lane beside the gates that is as free as possible
  const half=(B.V?B.gw:B.gh)/2,lim=B.V?B.W:B.H,e=30;
  const lanes=[Math.max(ac,bc)+half+18+k*8,Math.min(ac,bc)-half-18-k*8,Math.max(ac,bc)+half+44,Math.min(ac,bc)-half-44].map(l=>{
    const hits=S.c.g.filter(g=>{const[m,c]=M(at(g));return m>bm-20&&m<am+20&&Math.abs(c-l)<half+5}).length;
    return[Math.abs(l-ac)+Math.abs(l-bc)+hits*400+(l<7||l>lim-7?5000:0),l]}).sort((x,y)=>x[0]-y[0]);
  const l=Math.max(6,Math.min(lim-6,lanes[0][1]));
  return`M${P(am,ac)}C${P(am+e,ac)} ${P(am+e,l)} ${P(am,l)}L${P(bm,l)}C${P(bm-e,l)} ${P(bm-e,bc)} ${P(bm,bc)}`}

/* ---------- what the output drives ---------- */
const LAMP={w:'#ffe9a3',g:'#22d469',r:'#ff3b46',a:'#ffae1a'};
const turn=(n,d,c)=>Array.from({length:n},(_,i)=>`<path class="${c}" d="${d}" transform="rotate(${360/n*i})"/>`).join('');
const DEVICE={
 lamp:c=>`<circle class="halo" r="35" style="--c:${LAMP[c]}"/><circle class="body" r="28"/><circle class="eye" r="23"/><circle class="lens" r="20" style="--c:${LAMP[c]}"/><path d="M-12,-7a14,14 0 0 1 9,-7" fill="none" stroke="#fff" stroke-opacity=".7" stroke-width="3" stroke-linecap="round"/>`,
 pump:()=>`<path class="body" d="M0,-27H29V-11H22A27,27 0 1 1 0,-27Z"/><circle class="eye" r="18"/><g class="spin">${turn(5,'M0,-4C8,-6 11,-11 7,-16','ln')}</g><circle class="body" r="4.5"/>`,
 fan:()=>`<rect class="body" x="-30" y="-30" width="60" height="60" rx="8"/><circle class="eye" r="26"/><g class="spin">${turn(4,'M0,0C-7,-9 -5,-21 7,-23C14,-16 10,-6 0,0Z','bl')}</g><circle class="body" r="5"/>`,
 horn:()=>`<path class="body" d="M-30,-9H-17L4,-25V25L-17,9H-30Z"/><path class="wave" d="M12,-11a15,15 0 0 1 0,22"/><path class="wave" d="M20,-19a26,26 0 0 1 0,38"/>`,
 valve:()=>`<path class="body" d="M-3,-10H3V10H-3Z"/><rect class="flow" x="-15" y="-30" width="30" height="22" rx="3"/><path class="flow" d="M-29,2V28L0,15ZM29,2V28L0,15Z"/>`,
 breaker:()=>`<rect class="body" x="-24" y="-31" width="48" height="62" rx="5"/><rect class="eye" x="-10" y="-20" width="20" height="40" rx="4"/><rect class="flow han" x="-8" y="-7" width="16" height="14" rx="3"/>`,
 engine:()=>`<circle r="29" fill="none" stroke-width="5" stroke-dasharray="5 4.11" class="body" style="fill:none"/><g class="spin"><circle class="body" r="25"/><path class="eye" d="M-4,-22H4V-16H-4Z"/>${turn(6,'M0,-14.5a3,3 0 1 0 .01,0Z','eye')}</g><circle class="eye" r="7"/>`,
 heater:()=>`<rect class="eye" x="-31" y="-23" width="62" height="46" rx="6"/><path class="hot2" d="M-22,11L-15,-11L-7.5,11L0,-11L7.5,11L15,-11L22,11"/>`
};

/* ---------- plate drawing ---------- */
const pin=(key,x,y)=>`<g class="pin" data-p="${key}" transform="translate(${x},${y})"><circle class="hot" r="21"/><circle class="p" r="9.5"/><text y="4.7"></text></g>`;
function build(){
  if(!measure())return;const j=job(),V=B.V,small=V&&S.ord.length>3;
  svg.setAttribute('viewBox',`0 0 ${B.W} ${B.H}`);
  let h=`<defs><pattern id="hp" width="24" height="24" patternUnits="userSpaceOnUse"><circle cx="12" cy="12" r="1.7" class="hole"/></pattern></defs><rect width="${B.W}" height="${B.H}" fill="url(#hp)"/><g id="Lw"></g>`;
  B.in.forEach(b=>{const lx=V?b.w/2:26,ly=V?23:b.h/2,tx=V?b.w/2:47,ty=V?61:b.h/2-3,a=V?' text-anchor="middle"':'';
    h+=`<line class="stub" x1="${V?b.px:b.x+b.w}" y1="${V?b.y:b.py}" x2="${b.px}" y2="${b.py}"/><g class="sw" data-s="${b.s}" transform="translate(${b.x},${b.y})"><rect class="pl" width="${b.w}" height="${b.h}" rx="2"/><g transform="translate(${lx},${ly}) scale(${V?.9:1})"><circle class="nut" r="11"/><circle class="hub" r="6"/><path class="lev" d="M-3.4,0L-5.6,-17a5.6,5.6 0 0 1 11.2,0L3.4,0Z"/></g><text class="t1" x="${tx}" y="${ty}"${a}${small?' style="font-size:13px"':''}>${esc(tagOf(j,S.flip,b.s))}</text><text class="t2" x="${tx}" y="${ty+17}"${a}${small?' style="font-size:13px"':''}></text></g>${pin('s:i'+b.s,b.px,b.py)}`});
  const o=B.out,cx=V?38:o.w/2,cy=V?o.h/2:41;
  h+=`<line class="stub" x1="${V?o.px:o.x}" y1="${V?o.y+o.h:o.py}" x2="${o.px}" y2="${o.py}"/><g class="dev" transform="translate(${o.x},${o.y})"><rect class="pl" width="${o.w}" height="${o.h}" rx="2"/><g transform="translate(${cx},${cy}) scale(${V?.86:1})">${DEVICE[j.out[3]](j.out[4])}</g><text class="t1" x="${V?78:cx}" y="${V?31:94}"${V?'':' text-anchor="middle"'}>${esc(j.out[0])}</text><text class="t2" x="${V?78:cx}" y="${V?49:112}"${V?'':' text-anchor="middle"'}></text></g>${pin('d:out:0',o.px,o.py)}<g id="Lg"></g><path id="tmp" class="tmp" hidden/><circle id="ring" class="ring" r="16" hidden/>`;
  svg.innerHTML=h;gates();
}
function gates(){ // everything that depends on the circuit
  const c=S.c,{gw,gh,dp,ld,V}=B;
  $('Lg').innerHTML=c.g.map(g=>{const o=OPS[g.t],n=o.n,id=g.id,q=V?[0,-gh/2]:[gw/2,0],e=V?[0,-gh/2-ld]:[gw/2+ld,0],u=V?[0,-gh/2-5]:[gw/2+5,0];
    return`<g class="gate" data-g="${id}" tabindex="0" role="button"><line class="stub" x1="${q[0]}" y1="${q[1]}" x2="${e[0]}" y2="${e[1]}"/><rect class="mod" x="${-gw/2}" y="${-gh/2}" width="${gw}" height="${gh}" rx="2"/>${o.inv?`<circle class="bub" cx="${u[0]}" cy="${u[1]}" r="5"/>`:''}<text class="sym" y="${V?-2:3}"${V?' style="font-size:20px"':''}>${esc(o.sym)}</text><text class="nm" y="${V?11:gh/2-9}">${g.t}</text><text class="num" x="${-gw/2+6}" y="${-gh/2+14}">${id.slice(1)}</text>`+
      Array.from({length:n},(_,p)=>{const d=n<2?0:p?dp:-dp;return pin(`d:${id}:${p}`,V?d:-gw/2,V?gh/2:d)}).join('')+pin('s:'+id,e[0],e[1])+'</g>'}).join('');
  $('Lw').innerHTML=c.w.map((w,i)=>`<g data-n="${i}"><path class="cas"/><path class="wi"/><path class="fl"/><path class="wh" data-w="${i}"/></g>`).join('');
  $('start').hidden=c.g.length>0||c.w.length>0;
  $('undo').disabled=!hist.length;$('redo').disabled=!fut.length;$('tidy').disabled=!c.g.length;$('clear').disabled=!c.g.length&&!c.w.length;
  place();paint();drawList();
}
function place(){
  S.c.g.forEach(g=>{const p=at(g),e=$('Lg').querySelector(`[data-g="${g.id}"]`);if(e)e.setAttribute('transform',`translate(${p.x},${p.y})`)});
  let back=0;
  $('Lw').childNodes.forEach((e,i)=>{const w=S.c.w[i];if(!w)return;const a=tapAt(w.f),b=pinAt(w.t,w.p),far=B.V?a.y<b.y-34:b.x<a.x-34,d=route(a,b,far?back++:0);e.childNodes.forEach(x=>x.setAttribute('d',d))});
}
function paint(){ // signals only
  const j=job(),v=now.val;
  $('Lw').childNodes.forEach((e,i)=>{const w=S.c.w[i];if(!w)return;const x=v(w.f),[,a,f]=e.childNodes;
    a.setAttribute('class','wi'+(x?' on':x==null?' nc':'')+(sel&&sel.w===i?' wsel':''));f.setAttribute('class','fl'+(x?' on':''))});
  svg.querySelectorAll('.pin').forEach(e=>{const[k,id,p]=e.dataset.p.split(':'),s=k==='s'?id:src(S.c,id,+p),x=s==null?null:v(s);
    e.setAttribute('class','pin'+(x==null?'':' v')+(x?' on':'')+(flags.has(id+':'+p)&&k==='d'?' flag':''));e.lastChild.textContent=x==null?'':x});
  svg.querySelectorAll('.sw').forEach(e=>{const i=+e.dataset.s,b=S.bits[i];e.classList.toggle('on',!!b);e.lastChild.textContent=b+' '+wordOf(j,S.flip,i,b)});
  const d=svg.querySelector('.dev'),o=now.out;if(d){d.classList.toggle('on',!!o);d.lastChild.textContent=o==null?'no signal':o+' '+j.out[o?1:2]}
  svg.querySelectorAll('.gate').forEach(e=>{const g=gateOf(S.c,e.dataset.g),x=now.v[g.id];e.classList.toggle('sel',!!sel&&sel.g===g.id);e.classList.toggle('flag',flags.has(g.id));
    e.setAttribute('aria-label',`Gate ${g.id.slice(1)}, ${g.t}, gives ${x==null?'nothing':x}`)});
  $('io').querySelectorAll('button').forEach(e=>{const is=S.bits[+e.dataset.i]===+e.dataset.b;e.className=is?'is'+(+e.dataset.b?' one':''):'';e.setAttribute('aria-pressed',is)});
  $('io').querySelectorAll('[data-o]').forEach(e=>{e.className=o===+e.dataset.o?'is'+(o?' one':''):''});
  markRow();if(!$('rungbox').hidden)drawContacts();
}

function apart(P,rounds=80){ // gates that touch step aside, across the signal direction; P: [{m,c}] in pixels
  const nm=(B.V?B.gh:B.gw)+B.ld+6,gap=(B.V?B.gw:B.gh)+8;let hit=false;
  for(let r=0;r<rounds;r++)for(let a=0;a<P.length;a++)for(let b=a+1;b<P.length;b++){const dc=P[b].c-P[a].c;
    if(Math.abs(P[a].m-P[b].m)<nm&&Math.abs(dc)<gap){hit=true;const push=(gap-Math.abs(dc))/2+.2,s=dc<0?-1:1,to=x=>Math.max(B.c0,Math.min(B.c1,x));P[a].c=to(P[a].c-s*push);P[b].c=to(P[b].c+s*push)}}
  return hit}
function fit(){ // the plate changed size
  if(bw.clientWidth===B.W&&bw.clientHeight===B.H||!measure())return;shut();
  const P=S.c.g.map(g=>{const p=at(g);return B.V?{m:p.y,c:p.x}:{m:p.x,c:p.y}});
  if(apart(P))S.c.g.forEach((g,i)=>Object.assign(g,B.V?uv(P[i].c,P[i].m):uv(P[i].m,P[i].c)));
  build()}

/* ---------- changes and undo ---------- */
const pic=()=>JSON.stringify(S.c);
const shape=c=>JSON.stringify([c.g.map(g=>g.id+g.t),c.w]);
function commit(before){if(pic()===before)return;hist.push(before);if(hist.length>200)hist.shift();fut=[];changed(JSON.parse(before))}
function changed(old){
  sel=null;shut();
  if(shape(old)!==shape(S.c)){res=null;fails=[];flags.clear();S.path=null;if(job().next&&step!=null)step=null;scan();drawSheet();gates();drawRung();idle()}else gates();
  save()}
function edit(f){const b=pic();f(S.c);commit(b)}
$('undo').onclick=()=>{if(!hist.length)return;const o=S.c;fut.push(pic());S.c=JSON.parse(hist.pop());changed(o)};
$('redo').onclick=()=>{if(!fut.length)return;const o=S.c;hist.push(pic());S.c=JSON.parse(fut.pop());changed(o)};
$('clear').onclick=()=>edit(c=>{c.g=[];c.w=[]});
const drop=id=>edit(c=>{c.g=c.g.filter(g=>g.id!==id);c.w=c.w.filter(w=>w.f!==id&&w.t!==id)});
const cutWire=i=>edit(c=>c.w.splice(i,1));
const swap=(id,t)=>edit(c=>{gateOf(c,id).t=t;if(OPS[t].n<2)c.w=c.w.filter(w=>!(w.t===id&&w.p>0))});
const link=(f,t,p)=>edit(c=>{c.w=c.w.filter(w=>!(w.t===t&&w.p===p));if(f)c.w.push({f,t,p})});
function addGate(t,q){ // where it was dropped, or the first free place
  if(st.nand&&t!=='NAND')return;
  let pos=q&&uv(q.x,q.y);
  if(!pos){const have=S.c.g.map(at),w=B.gw+B.ld+8,h=B.gh+12,near=p=>{const a=at(p);return have.some(b=>Math.abs(a.x-b.x)<(B.V?B.gw+10:w)&&Math.abs(a.y-b.y)<(B.V?B.gh+B.ld+6:h))};
    const list=[[.3,.5],[.75,.5],[.3,.14],[.3,.86],[.75,.14],[.75,.86],[.5,.32],[.5,.68],[1,.32],[1,.68],[0,.32],[0,.68]].concat(Array.from({length:40},()=>[Math.random(),Math.random()])).map(([u,v])=>({u,v}));
    pos=list.find(p=>!near(p))||list[rnd(12)]}
  edit(c=>c.g.push({id:'g'+S.n++,t,...pos}));
}

/* ---------- tidy: columns by depth, rows by where the signals come from; long wires keep a lane free ---------- */
function arrange(){
  const c=S.c,list=scanOrder(c),no=id=>list.findIndex(g=>g.id===id),deep={},col={},pos={},up={},down={},cells=[];
  const ins=g=>c.w.filter(w=>w.t===g.id).map(w=>w.f),outs=g=>c.w.filter(w=>w.f===g.id&&w.t!=='out'&&no(w.t)>no(g.id)).map(w=>w.t),top=src(c,'out');
  list.forEach(g=>{deep[g.id]=1+Math.max(0,...ins(g).filter(s=>!isIn(s)&&no(s)<no(g.id)).map(s=>deep[s]))});
  const cols=Math.max(1,...Object.values(deep));
  [...list].reverse().forEach(g=>{const o=outs(g).map(t=>col[t]);col[g.id]=o.length?Math.min(...o)-1:top===g.id?cols:deep[g.id]});
  const X=p=>B.V?p.x:p.y,big=B.V?B.gw:B.gh,mid=(B.c0+B.c1)/2;
  const add=(id,k,s)=>{(cells[k]=cells[k]||[]).push({id,s});up[id]=up[id]||[];down[id]=down[id]||[]};
  const tie=(a,b,o)=>{(down[a]=down[a]||[]).push([b,o]);up[b].push([a,o])};
  S.ord.forEach(s=>pos['i'+s]=X(tapAt('i'+s)));list.forEach(g=>add(g.id,col[g.id],big));
  c.w.forEach((w,i)=>{if(w.t==='out'||!isIn(w.f)&&no(w.f)>=no(w.t))return;
    let a=w.f;for(let k=(isIn(a)?0:col[a])+1;k<col[w.t];k++){const d='~'+i+'.'+k;add(d,k,8);tie(a,d,0);a=d}
    tie(a,w.t,OPS[gateOf(c,w.t).t].n<2?0:w.p?B.dp:-B.dp)});
  const spread=(ns,want)=>{const o=ns.map((n,i)=>({n,i,w:want(n)})).sort((a,b)=>a.w-b.w||a.i-b.i),y=o.map(x=>x.w),gap=i=>(o[i].n.s+o[i-1].n.s)/2+13;
    for(let i=1;i<y.length;i++)y[i]=Math.max(y[i],y[i-1]+gap(i));
    const shift=o.reduce((s,x,i)=>s+x.w-y[i],0)/y.length;for(let i=0;i<y.length;i++)y[i]+=shift;
    const z=y.length-1;if(y[z]>B.c1){y[z]=B.c1;for(let i=z-1;i>=0;i--)y[i]=Math.min(y[i],y[i+1]-gap(i+1))}
    if(y[0]<B.c0){y[0]=B.c0;for(let i=1;i<=z;i++)y[i]=Math.max(y[i],y[i-1]+gap(i))}
    o.forEach((x,i)=>pos[x.n.id]=y[i])};
  for(let r=0;r<7;r++)for(let q=0;q<cols;q++)spread(cells[r%2?cols-q:q+1]||[],n=>{
    const a=[...up[n.id].map(([x,o])=>pos[x]-o),...down[n.id].map(([x,o])=>pos[x]+o),...(n.id===top?[X(pinAt('out'))]:[])].filter(x=>x===x);
    return a.length?a.reduce((x,y)=>x+y,0)/a.length:mid});
  const P=list.map(g=>({id:g.id,m:B.m0+(cols<2?.5:(col[g.id]-1)/(cols-1))*(B.m1-B.m0),c:Math.max(B.c0,Math.min(B.c1,pos[g.id]))}));apart(P);
  return Object.fromEntries(P.map(p=>[p.id,B.V?uv(p.c,p.m):uv(p.m,p.c)]));
}
$('tidy').onclick=()=>{
  const before=pic(),a=S.c.g.map(g=>({u:g.u,v:g.v})),to=arrange(),b=S.c.g.map(g=>to[g.id]),c=S.c;
  c.g.forEach((g,i)=>Object.assign(g,b[i]));commit(before);if(calm.matches)return;
  const t0=performance.now();const go=t=>{if(S.c!==c||act)return;const k=Math.min(1,Math.max(0,(t-t0)/240)),e=1-(1-k)**3;
    c.g.forEach((g,i)=>{g.u=a[i].u+(b[i].u-a[i].u)*e;g.v=a[i].v+(b[i].v-a[i].v)*e});place();if(k<1)requestAnimationFrame(go);else{c.g.forEach((g,i)=>Object.assign(g,b[i]));place()}};
  requestAnimationFrame(go);
};

/* ---------- pointer: drag gates, pull wires, or tap one pin and then the other ---------- */
const spot=e=>{const r=svg.getBoundingClientRect();return{x:(e.clientX-r.left)*B.W/r.width,y:(e.clientY-r.top)*B.H/r.height}};
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const inBox=(b,q,m=0)=>q.x>=b.x-m&&q.x<=b.x+b.w+m&&q.y>=b.y-m&&q.y<=b.y+b.h+m;
const gateBox=g=>{const p=at(g);return{x:p.x-B.gw/2,y:p.y-B.gh/2,w:B.gw,h:B.gh}};
const gateUnder=(q,m,not)=>[...S.c.g].reverse().find(g=>g.id!==not&&inBox(gateBox(g),q,m));
const goals=()=>[{n:'out',p:0},...S.c.g.flatMap(g=>Array.from({length:OPS[g.t].n},(_,p)=>({n:g.id,p})))]; // pins that take a signal
const springs=()=>[...S.ord.map(s=>({n:'i'+s})),...S.c.g.map(g=>({n:g.id}))];                              // pins that give one
function closest(list,where,q,R){let b=null,d=R;for(const x of list){const k=dist(where(x),q);if(k<d){d=k;b=x}}return b&&{...b,d}}
const goalAt=x=>pinAt(x.n,x.p),springAt=x=>tapAt(x.n);
function touchAt(q,finger){
  const body=gateUnder(q,0),R=finger?(body?14:25):(body?12:16);
  const a=closest(springs(),springAt,q,R),b=closest(goals(),goalAt,q,R);
  if(a&&(!b||a.d<=b.d))return{k:'pin',end:'s',n:a.n};
  if(b)return{k:'pin',end:'d',n:b.n,p:b.p};
  if(body)return{k:'gate',n:body.id};
  const s=B.in.find(b=>inBox(b,q,2));if(s)return{k:'sw',n:'i'+s.s,i:s.s};
  if(inBox(B.out,q))return{k:'dev'};
  return null}
function partner(from,q,R){ // the pin a wire end would snap to: the one right under the pointer, else a free pin of the gate, else one in reach
  if(from.end==='s'){const all=goals(),open=x=>!src(S.c,x.n,x.p),near=closest(all,goalAt,q,16);if(near)return near;
    const u=gateUnder(q,6,from.n),own=u&&all.filter(x=>x.n===u.id);if(u)return closest(own.some(open)?own.filter(open):own,goalAt,q,1e4);
    if(inBox(B.out,q,8))return{n:'out',p:0};
    const far=all.filter(x=>x.n!==from.n);return closest(far.filter(open),goalAt,q,R)||closest(far,goalAt,q,R)}
  const s=closest(springs(),springAt,q,R);if(s&&(s.n!==from.n||s.d<16))return s;
  const b=B.in.find(b=>inBox(b,q,6));if(b)return{n:'i'+b.s};const u=gateUnder(q,6,from.n);return u?{n:u.id}:null}
const plug=(from,to)=>from.end==='s'?link(from.n,to.n,to.p):link(to.n,from.n,from.p);
const ends=(from,q)=>from.end==='s'?[tapAt(from.n),q]:[q,pinAt(from.n,from.p)];
function pull(){const f=act.wire,q={x:act.x,y:act.y},t=partner(f,q,act.finger?46:32),e=t&&(f.end==='s'?goalAt(t):springAt(t));
  const[a,b]=ends(f,e||q);$('tmp').setAttribute('d',route(a,b));$('tmp').removeAttribute('hidden');ringOn(e)}
function ringOn(p){const r=$('ring');if(!r)return;if(p){r.setAttribute('cx',p.x);r.setAttribute('cy',p.y);r.removeAttribute('hidden')}else r.setAttribute('hidden','')}
function unpull(){const t=$('tmp');if(t)t.setAttribute('hidden','');ringOn(null)}
function setArm(a){arm=a;ringOn(a&&(a.end==='s'?springAt(a):goalAt(a)));if(a)tell('',a.end==='s'?'Now tap the pin this signal should go to.':'Now tap the signal this pin should get.');else speak()}

svg.addEventListener('touchstart',e=>{if(e.touches.length<2&&(arm||touchAt(spot(e.touches[0]),true)||e.target.closest('[data-w]')))e.preventDefault()},{passive:false});
svg.addEventListener('pointerdown',e=>{
  if(e.button||act)return;if(sweep){hurry();return}shut();
  if(document.activeElement&&document.activeElement!==document.body)document.activeElement.blur();
  const q=spot(e),finger=e.pointerType!=='mouse',h=touchAt(q,finger);
  if(arm){const a=arm,t=partner(a,q,finger?36:26);setArm(null);if(t){plug(a,t);return}if(!h)return}
  if(!h){const w=e.target.closest('[data-w]');if(w){sel={w:+w.dataset.w};paint();menu(q)}else if(sel){sel=null;paint()}return}
  if(sel){sel=null;paint()}
  act={...h,id:e.pointerId,finger,x0:q.x,y0:q.y,x:q.x,y:q.y,moved:false,before:pic()};
  if(h.k==='gate'){const c=at(gateOf(S.c,h.n));act.dx=q.x-c.x;act.dy=q.y-c.y}
  try{svg.setPointerCapture(e.pointerId)}catch(x){}
  e.preventDefault();
});
svg.addEventListener('pointermove',e=>{
  if(!act||e.pointerId!==act.id)return;const q=spot(e);act.x=q.x;act.y=q.y;
  if(!act.moved){if(Math.hypot(q.x-act.x0,q.y-act.y0)<(act.finger?9:4))return;act.moved=true;
    if(act.k==='gate')$('Lg').append($('Lg').querySelector(`[data-g="${act.n}"]`));
    else{const d=act.k==='dev'?{n:'out',p:0}:act.end==='d'?act:null,has=d&&src(S.c,d.n,d.p);
      if(has){S.c.w=S.c.w.filter(w=>!(w.t===d.n&&w.p===d.p));act.wire={end:'s',n:has};scan();gates()}
      else act.wire=d?{end:'d',n:d.n,p:d.p}:{end:'s',n:act.n}}}
  if(act.k==='gate'){Object.assign(gateOf(S.c,act.n),uv(q.x-act.dx,q.y-act.dy));place()}else pull();
});
svg.addEventListener('pointerup',e=>{
  if(!act||e.pointerId!==act.id)return;const a=act;act=null;unpull();
  if(a.moved){if(a.wire){const t=partner(a.wire,{x:a.x,y:a.y},a.finger?46:32),b=a.before;if(t){hist.push(b);const f=hist.length;plug(a.wire,t);
        // picking a wire up and plugging it in again is one step for undo
        if(hist.length>f)hist.splice(f,1);if(pic()===b){hist.pop();gates()}else gates();fut=[];$('redo').disabled=true}
      else if(pic()!==b)commit(b)}
    else commit(a.before);return}
  if(a.k==='sw')setBit(a.i,1-S.bits[a.i]);
  else if(a.k==='gate'){sel={g:a.n};paint();const g=gateBox(gateOf(S.c,a.n));menu({x:g.x+g.w/2,y:g.y,b:g.y+g.h})}
  else if(a.k==='pin'){const has=a.end==='d'&&src(S.c,a.n,a.p);
    if(has){sel={w:S.c.w.findIndex(w=>w.t===a.n&&w.p===a.p)};paint();menu({x:a.x0,y:a.y0})}else setArm({end:a.end,n:a.n,p:a.p})}
  else if(a.k==='dev'&&!src(S.c,'out'))setArm({end:'d',n:'out',p:0});
});
svg.addEventListener('pointercancel',()=>{if(!act)return;const a=act;act=null;unpull();S.c=JSON.parse(a.before);scan();gates()});
svg.addEventListener('keydown',e=>{const g=e.target.closest&&e.target.closest('.gate');if(!g)return;const id=g.dataset.g,m={ArrowLeft:[-12,0],ArrowRight:[12,0],ArrowUp:[0,-12],ArrowDown:[0,12]}[e.key];
  if(m){e.preventDefault();const o=gateOf(S.c,id),p=at(o);edit(()=>Object.assign(o,uv(p.x+m[0],p.y+m[1])));$('Lg').querySelector(`[data-g="${id}"]`).focus()}
  else if(e.key==='Enter'||e.key===' '){e.preventDefault();sel={g:id};paint();const b=gateBox(gateOf(S.c,id));menu({x:b.x+b.w/2,y:b.y,b:b.y+b.h});$('pop').querySelector('button').focus()}
  else if(e.key==='Delete'||e.key==='Backspace'){e.preventDefault();e.stopPropagation();drop(id)}});

/* small menu on a gate or a wire */
function menu(q){const g=sel&&sel.g&&gateOf(S.c,sel.g),p=$('pop');
  p.innerHTML=(g?Object.keys(OPS).filter(t=>!st.nand||t==='NAND'||t===g.t).map(t=>`<button data-t="${t}" class="${t===g.t?'now':''}">${t}</button>`).join(''):'')+`<button data-x>Remove</button>`;
  p.hidden=false;const w=p.offsetWidth,h=p.offsetHeight,up=q.y-h-12;
  p.style.left=Math.max(4,Math.min(B.W-w-4,q.x-w/2))+'px';p.style.top=Math.max(4,Math.min(B.H-h-4,up>4?up:(q.b||q.y)+14))+'px'}
function shut(){$('pop').hidden=true}
$('pop').onclick=e=>{const b=e.target.closest('button');if(!b||!sel)return;const s=sel;if(b.dataset.t)swap(s.g,b.dataset.t);else if(s.g)drop(s.g);else cutWire(s.w);sel=null;shut();paint()};
addEventListener('pointerdown',e=>{if(!$('pop').hidden&&!$('pop').contains(e.target)&&!svg.contains(e.target)){shut();sel=null;paint()}});

/* toolbox: tap to add, or drag onto the plate */
$('keys').innerHTML=Object.entries(OPS).map(([t,o],i)=>`<button data-t="${t}" title="${t} (key ${i+1})"><b>${esc(o.sym)}</b>${t}</button>`).join('');
{let d=null,done=-1e4;const keys=$('keys');
keys.addEventListener('touchstart',e=>{if(e.touches.length<2)e.preventDefault()},{passive:false});
keys.addEventListener('pointerdown',e=>{const b=e.target.closest('button');if(!b||b.disabled||e.button||d)return;hurry();d={b,x:e.clientX,y:e.clientY,id:e.pointerId,g:null};try{b.setPointerCapture(e.pointerId)}catch(x){}});
keys.addEventListener('pointermove',e=>{if(!d||e.pointerId!==d.id)return;
  if(!d.g&&Math.hypot(e.clientX-d.x,e.clientY-d.y)>8){d.g=document.createElement('div');d.g.className='ghost';d.g.innerHTML=d.b.innerHTML;document.body.append(d.g)}
  if(d.g){d.g.style.left=e.clientX+'px';d.g.style.top=e.clientY+'px'}});
keys.addEventListener('pointerup',e=>{if(!d||e.pointerId!==d.id)return;const x=d,r=svg.getBoundingClientRect();d=null;done=e.timeStamp;
  if(!x.g)return addGate(x.b.dataset.t);
  x.g.remove();if(e.clientX>r.left&&e.clientX<r.right&&e.clientY>r.top&&e.clientY<r.bottom)addGate(x.b.dataset.t,spot(e))});
keys.addEventListener('pointercancel',()=>{if(d&&d.g)d.g.remove();d=null});
keys.addEventListener('click',e=>{const b=e.target.closest('button');if(b&&e.timeStamp-done>600)addGate(b.dataset.t)})} // keyboard and screen readers

/* ---------- wiring list: the same circuit with menus ---------- */
function drawList(){
  $('rig').classList.toggle('numbers',$('wl').open);if(!$('wl').open)return;
  const c=S.c,t=tags(),name=g=>`Gate ${g.id.slice(1)} ${g.t}`;
  const pick=(id,p,label)=>{const s=src(c,id,p);return`<select data-to="${id}" data-p="${p}" aria-label="${label}"><option value="">nothing</option>${S.ord.map(i=>`<option value="i${i}"${s==='i'+i?' selected':''}>${esc(t[i])}</option>`).join('')}${c.g.map(g=>`<option value="${g.id}"${s===g.id?' selected':''}>${name(g)}</option>`).join('')}</select>`};
  $('list').innerHTML=c.g.map(g=>`<div><b>${name(g)} gets</b>${Array.from({length:OPS[g.t].n},(_,p)=>pick(g.id,p,`${name(g)}, input ${p+1}`)).join('')}</div>`).join('')+`<div><b>${esc(job().out[0])} gets</b>${pick('out',0,job().out[0]+' gets')}</div>`;
}
$('wl').ontoggle=drawList;
$('list').onchange=e=>{const s=e.target.closest('select');if(!s)return;const k=`[data-to="${s.dataset.to}"][data-p="${s.dataset.p}"]`;link(s.value,s.dataset.to,+s.dataset.p);const n=$('list').querySelector(k);if(n)n.focus()};

/* ---------- test ---------- */
function tell(kind,text){$('msg').className=kind;$('msg').textContent=text;buttons()}
function buttons(){const n=sheet(S).length,seq=!!job().next;
  $('test').textContent=seq?`Run the ${n}-step test`:`Test all ${n} rows`;$('test').classList.toggle('go',!S.done);
  $('back').hidden=!left||!!S.c.g.length;$('next').hidden=!S.done;$('power').hidden=!seq||!!S.done;$('prev').hidden=$('foll').hidden=fails.length<2}
function idle(){tell('',!S.c.g.length&&!S.c.w.length?'Read the job, then wire it up.':now.hunting?'This loop never settles. It flips on every scan, like a hunting governor.':'Try it with the switches. When it does what the job says, test it.')}
function verdict(k){const j=job(),rows=sheet(S),seq=!!j.next,x=res[k],where=seq?`Step ${k+1}, ${rows[k].say}`:`Row ${k+1}`,w=b=>j.out[b?1:2];
  return x.hunting?`${where}: the loop never settles. It flips on every scan, like a hunting governor.`:x.ok?`${where} is right.`:`${where}: ${j.out[0]} is ${w(x.got)}, but it should be ${w(rows[k].want)}.`}
function speak(){ // the message that fits what the plate shows
  const k=rowNow();if(!res||k==null)return idle();
  if(!fails.length)return tell('ok',passText());
  tell(res[k].ok?'':'bad',(res[k].ok?'':fails.length>1?`${fails.length} of ${res.length} are wrong. `:'')+verdict(k))}
const passText=()=>job().next?`All ${res.length} steps pass.`:`All ${res.length} rows pass.`;
function hurry(){if(sweep)sweep.quick=true}
const judge=rows=>rows.map((w,k)=>{const s=runRow(S,rows,k);return{got:s.out,ok:s.out===w.want&&!s.hunting,hunting:s.hunting}});
function passes(){const f=inspect(S.c);if(!f.wired||f.open.length||(!job().next&&f.loop.size))return false;const r={...S,path:null};
  return sheet(r).every((w,k,all)=>{const s=runRow(r,all,k);return s.out===w.want&&!s.hunting})&&!(job().next&&counterexample(r))}
async function test(){
  if(sweep)return hurry();if(arm)setArm(null);shut();sel=null;
  const j=job(),f=inspect(S.c),o=j.out[0];flags.clear();
  const stop=t=>{paint();tell('bad',t)};
  if(!f.wired)return stop(`${o} has no signal yet. Run a wire to its pin.`);
  if(!j.next&&f.loop.size){f.loop.forEach(x=>flags.add(x));return stop('A signal runs in a circle here. This job needs no memory, so signals only go one way.')}
  if(f.open.length){f.open.forEach(x=>flags.add(x));return stop(`${f.open.length===1?'One pin is':f.open.length+' pins are'} still open, marked in red. On a real board an open input picks up noise and reads 0 or 1 at random.`)}
  if(st.nand&&[...f.used].some(id=>gateOf(S.c,id).t!=='NAND')){f.used.forEach(id=>{if(gateOf(S.c,id).t!=='NAND')flags.add(id)});return stop('Hard mode is on: only NAND gates count. Replace the marked ones.')}
  const me=S,was=shape(S.c),same=()=>S===me&&shape(S.c)===was;
  S.tests++;S.path=null;let rows=sheet(S);const all=judge(rows);let pass=all.every(x=>x.ok),extra=false;
  if(pass&&j.next){const p=counterexample(S);if(p){S.path=p;rows=sheet(S);all.splice(0,all.length,...judge(rows));pass=false;extra=true}}
  if(!calm.matches){sweep={quick:false};res=[];fails=[];drawSheet();tell('','Testing…');const ms=Math.max(60,Math.min(190,1500/rows.length)),cells=$('tt').querySelectorAll('.got');
    for(let k=0;k<rows.length&&!sweep.quick&&same();k++){goRow(k);cells[k+1].innerHTML=gotCell(all[k]);cells[k+1].parentNode.classList.toggle('miss',!all[k].ok);await wait(ms)}
    sweep=null;if(!same()){if(S===me)S.tests--;return}}
  res=all;fails=all.flatMap((x,k)=>x.ok?[]:[k]);S.known=true;wrongPlan.clear();
  if(!pass&&!S.miss)S.miss=fails.slice(0,6).map(k=>rows[k].bits.join('')+'>'+rows[k].want);
  if(pass){
    if(!S.done){S.done=S.help||S.peek?1:S.tests===1?3:2;record()}
    let k=rows.length-1;while(k>0&&!rows[k].want)k--;goRow(k);drawSheet();tell('ok',passText());drawRung();drawTally();drawWins();
    look();
  }else{goRow(fails[0]);drawSheet();speak();if(extra)$('msg').textContent='The standard steps pass, but this order does not. '+verdict(fails[0])}
  save()}
function look(){ // plate and rung on one screen if they fit, otherwise the rung and the buttons above it
  const a=$('rig').getBoundingClientRect(),b=$('rungbox').getBoundingClientRect(),up=a.top-8,down=b.bottom+8-innerHeight;
  const dy=down<=up?Math.max(down,Math.min(0,up)):Math.min(down,b.top-70);if(Math.abs(dy)>4)scrollBy({top:dy,behavior:calm.matches?'auto':'smooth'})}
$('test').onclick=test;
const hop=d=>{const k=rowNow(),i=fails.indexOf(k),n=i<0?(d>0?0:fails.length-1):(i+d+fails.length)%fails.length;goRow(fails[n]);speak()};
$('prev').onclick=()=>hop(-1);$('foll').onclick=()=>hop(1);
$('power').onclick=()=>{mem={};S.bits=raw(job(),S.flip,[...job().seq[0]].map(Number));step=null;scan();paint();idle();save()};
$('next').onclick=$('next2').onclick=()=>{next();top_()};$('shuffle').onclick=()=>{hurry();next();top_()};
$('back').onclick=()=>{if(!left)return;if(solved(S.id)<2)st.q.unshift(S.id);S=st.cur=left;left=null;st.q=st.q.filter(id=>id!==S.id);fresh();top_()};
function top_(){const r=document.querySelector('.job').getBoundingClientRect();if(r.top<0||r.top>innerHeight*.6)document.querySelector('.job').scrollIntoView({block:'start',behavior:calm.matches?'auto':'smooth'})}

function record(){
  const o=st.jobs[S.id]||{},g=S.done;st.jobs[S.id]={...o,s:Math.max(o.s||0,g),n:(o.n||0)+1,t:Date.now(),f:S.flip};
  st.log.push({t:Date.now(),id:S.id,f:S.flip,s:g,tests:S.tests,help:S.help,gates:inspect(S.c).used.size,...(S.miss?{miss:S.miss}:{})});st.log=st.log.slice(-80);
  st.q=st.q.filter(id=>id!==S.id);
  if(solved(S.id)<2&&st.lv[job().lv])st.q.splice(Math.min(3+rnd(3),st.q.length),0,S.id); // solved with help: comes back
  sync()}

/* ---------- ladder rung ---------- */
let rungs=[];
function drawRung(){
  const box=$('rungbox');box.hidden=!S.done;document.querySelector('.bench').classList.toggle('done',!!S.done);fit();if(!S.done)return;
  const ok=passes(),used=inspect(S.c).used.size,min=((SHORT[S.id]||{})[S.flip]||REF[S.id][S.flip]).split('|').length,seq=!!job().next;
  $('rhead').textContent=['','Solved with help','Solved without help','Solved, right first time'][S.done];
  $('rinfo').textContent=!ok?'You changed the circuit, and right now it does not pass the test.':used?plural(used,'gate')+'. '+(st.nand?'NAND only, well done.':used>min?`It can be done with ${min}.`:seq?used<min?'That is shorter than my version.':'That is as short as my version.':'There is no shorter way.')+(S.done===1?' This job comes back later with other wiring.':''):'';
  $('rnote').textContent=job().note;
  $('shorter').hidden=!ok||st.nand||used<=min;$('shorter').textContent=`See the ${min}-gate way`;
  $('again').hidden=flipsOf(job()).length<2&&S.ord.length<3;
  const f=inspect(S.c),can=f.wired&&!f.open.length;let L=can?ladder(S.c,tags(),job().out[0]):[];
  const long=L.reduce((n,r)=>n+contacts(r.t),0)>16;if(long){const c=fromRef(REF[S.id][S.flip]);L=ladder(c,tags(),job().out[0]).map(r=>({...r,own:c}))}
  rungs=L;$('rcap').textContent=!can?'Finish the wiring to see the rung.':long?'Your version would make a very long rung, so this is the short one. Flip the switches and watch the contacts.':'Your circuit as a ladder rung. Flip the switches on the plate and watch the contacts.';
  drawContacts();
}
let tight=false; // narrow screens: contacts move closer together
const tw=s=>tight?Math.max(46,s.length*7.6+9):Math.max(64,s.length*8.4+20),RH=62,JW=13;
function size(t){if(t.k==='c')return[tw(t.name),1];if(t.k==='S')return t.a.map(size).reduce((r,s)=>[r[0]+s[0],Math.max(r[1],s[1])],[0,1]);
  if(t.k==='P'){const s=t.a.map(size);return[Math.max(...s.map(x=>x[0]))+2*JW,s.reduce((n,x)=>n+x[1],0)]}return[60,1]}
const seg=(x,y,a,b,on)=>`<path class="rl${on?' on':''}" d="M${x},${y}L${a},${b}"/>`;
function drawTree(t,x,y,p,on,out){ // returns power on the right side; lines go to out
  if(t.k==='c'){const w=tw(t.name),m=x+w/2,c=!!on(t.name)!==t.nc;
    out.push(seg(x,y,m-8,y,p)+seg(m+8,y,x+w,y,p&&c)+`<rect class="rf${c?' on':''}" x="${m-8}" y="${y-13}" width="16" height="26"/><path class="rc" d="M${m-8},${y-13}v26M${m+8},${y-13}v26${t.nc?`M${m-14},${y+15}L${m+14},${y-15}`:''}"/><text class="rt" x="${m}" y="${y-21}">${esc(t.name)}</text>`);return p&&c}
  if(t.k==='S'){for(const a of t.a){p=drawTree(a,x,y,p,on,out);x+=size(a)[0]}return p}
  if(t.k==='P'){const w=size(t)[0];let yy=y,any=false,last=y;const late=[];
    for(const a of t.a){const[aw,ah]=size(a);out.push(seg(x,yy,x+JW,yy,p));const q=drawTree(a,x+JW,yy,p,on,out);out.push(seg(x+JW+aw,yy,x+w,yy,q));any=any||q;last=yy;yy+=ah*RH}
    out.unshift(seg(x,y,x,last,p)+seg(x+w,y,x+w,last,any));return any}
  out.push(t.k==='1'?seg(x,y,x+60,y,p):seg(x,y,x+20,y,p));return p&&t.k==='1'}
function drawContacts(){
  const box=$('rsvg');if(!rungs.length){box.innerHTML='';return}
  const t=tags(),val=r=>{if(!r.own)return r.gate?now.v[r.gate]:now.out;return settle(r.own,S.bits,r.mem).v[r.gate]};
  const on=n=>{const i=t.indexOf(n);if(i>=0)return S.bits[i];const r=rungs.find(r=>r.coil===n);return r?(r.own?now.out:val(r)):0};
  const want=()=>Math.max(...rungs.map(r=>size(r.t)[0]+Math.max(tight?64:96,tw(r.coil))+(tight?26:44))),room=box.clientWidth||0;tight=false;if(room&&want()>room)tight=true;
  const x0=tight?12:20,W=Math.max(want(),room),H=rungs.reduce((n,r)=>n+size(r.t)[1]*RH+(n?10:0),0)+18;
  let y=42,h='';
  rungs.forEach(r=>{const out=[],[w,n]=size(r.t),cw=Math.max(tight?64:96,tw(r.coil)),cx=W-8-cw/2,p=drawTree(r.t,x0,y,true,on,out);
    h+=seg(2,y,x0,y,true)+out.join('')+seg(x0+w,y,cx-15,y,p)+seg(cx+15,y,W-2,y,p)+`<circle class="rcf${p?' on':''}" cx="${cx}" cy="${y}" r="13"/><path class="rco" d="M${cx-10},${y-14}a18,18 0 0 0 0,28M${cx+10},${y-14}a18,18 0 0 1 0,28"/><text class="rt" x="${cx}" y="${y-21}">${esc(r.coil)}</text>`;
    y+=n*RH+10});
  const k=room&&W>room&&W<=room*1.17?room/W:1; // a little too wide: shrink it instead of scrolling
  box.innerHTML=`<svg width="${Math.floor(W*k)}" height="${Math.ceil(H*k)}" viewBox="0 0 ${W} ${H}" role="img" aria-label="Ladder: ${esc(rungs.map(r=>r.coil+' = '+words(r.t)).join('; '))}"><path class="rail" d="M2,8V${H-6}M${W-2},8V${H-6}"/>${h}</svg>`;
}
const words=t=>t.k==='c'?(t.nc?'not ':'')+t.name:t.a&&t.a.length?'('+t.a.map(words).join(t.k==='S'?' and ':' or ')+')':t.k==='1'?'always on':'never on';
$('again').onclick=()=>{deal(S.id);top_()};
$('shorter').onclick=()=>{load(fromRef((SHORT[S.id]||{})[S.flip]||REF[S.id][S.flip]));tell('','This is the short way. Undo brings yours back.');$('rig').scrollIntoView({block:'nearest',behavior:calm.matches?'auto':'smooth'})};

/* ---------- progress ---------- */
function drawTally(){const a=JOBS.filter(j=>solved(j.id)>1).length,h=JOBS.filter(j=>solved(j.id)===1).length;
  $('tally').textContent=a===JOBS.length?`All ${a} jobs solved alone. The shuffle goes on with new wiring.`:a||h?`${a} of ${JOBS.length} jobs solved alone`+(h?`, ${h} with help`:''):`${JOBS.length} jobs, shuffled, with shuffled wiring`}
function drawWins(){
  $('wins').innerHTML=[1,2,3,4].map(l=>`<div><header><h3>${LEVELS[l]}</h3><label class="tick"><input type="checkbox" id="lv${l}" data-lv="${l}"${st.lv[l]?' checked':''}> In the shuffle</label></header><div class="wins">${JOBS.filter(j=>j.lv===l).map(j=>{const s=solved(j.id);
    return`<button data-job="${j.id}" class="s${Math.min(s,2)}${S.id===j.id?' cur':''}"${S.id===j.id?' aria-current="true"':''} aria-label="${esc(j.name)}, ${['not solved yet','solved with help','solved alone','solved alone'][s]}"><span>${whole(j.name)}</span></button>`}).join('')}</div></div>`).join('')}
$('wins').onclick=e=>{const b=e.target.closest('[data-job]');if(b){st.q=st.q.filter(x=>x!==b.dataset.job);deal(b.dataset.job);document.querySelector('.job').scrollIntoView({block:'start',behavior:calm.matches?'auto':'smooth'})}};
$('wins').onchange=e=>{const l=+e.target.dataset.lv;if(!l)return;st.lv[l]=e.target.checked?1:0;if(!st.lv.some(x=>x)){st.lv[l]=1;e.target.checked=true}st.q=[];refill();save()};
$('hard').onchange=e=>{st.nand=e.target.checked;hard();flags.clear();drawHints();paint();drawRung();idle();save()};
function hard(){$('hard').checked=st.nand;$('keys').querySelectorAll('button').forEach(b=>b.disabled=st.nand&&b.dataset.t!=='NAND')}
{let sure=0;$('reset').onclick=e=>{const b=e.currentTarget;if(!sure){sure=setTimeout(()=>{sure=0;b.textContent='Reset progress'},4000);b.textContent='Tap again to erase all progress';return}
  clearTimeout(sure);sure=0;b.textContent='Reset progress';const ep=st.epoch+1,lv=st.lv;st=blank();st.epoch=ep;st.lv=lv;S=null;refill();next();hard();sync()}}

/* ---------- the five gates as contacts ---------- */
{const a=C('A'),b=C('B'),na=C('A',1),nb=C('B',1),five=[['AND','1 only when both are 1. Two contacts in series.',{k:'S',a:[a,b]}],['OR','1 when at least one is 1. Two contacts in parallel.',{k:'P',a:[a,b]}],['NOT','Turns a signal around. An NC contact.',na],['NAND','0 only when both are 1. Two NC contacts in parallel.',{k:'P',a:[na,nb]}],['XOR','1 when the two are different. One NO and one NC contact in each branch.',{k:'P',a:[{k:'S',a:[a,nb]},{k:'S',a:[na,b]}]}]];
$('five').innerHTML=five.map(([t,s,x])=>{const out=[],[w,n]=size(x);drawTree(x,14,40,false,()=>0,out);return`<div><h3><b>${esc(OPS[t].sym)}${OPS[t].inv?'○':''}</b>${t}</h3><svg width="${w+28}" height="${n*RH+4}" viewBox="0 0 ${w+28} ${n*RH+4}" aria-hidden="true">${seg(0,40,14,40)}${out.join('')}${seg(14+w,40,w+28,40)}</svg><p>${s}</p></div>`}).join('')}

/* ---------- keyboard ---------- */
addEventListener('keydown',e=>{
  if(/^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName))return;const k=e.key.toLowerCase();
  if(e.ctrlKey||e.metaKey){if(k==='z'){e.preventDefault();$(e.shiftKey?'redo':'undo').click()}else if(k==='y'){e.preventDefault();$('redo').click()}return}
  if(e.altKey)return;
  if(k>='1'&&k<='5')addGate(Object.keys(OPS)[k-1]);
  else if(k==='t')test();
  else if((k==='delete'||k==='backspace')&&sel){e.preventDefault();if(sel.g)drop(sel.g);else cutWire(sel.w)}
  else if(k==='escape'){if(arm)setArm(null);if(sel){sel=null;paint()}shut()}});

/* ---------- progress in the account, so phone and computer agree ---------- */
let cloud=null,ready=false,busy=false,again=false;
const where=t=>$('kept').textContent=t;
function merge(d){ // keeps the better result of both sides; true when this side knew more
  if(!d||typeof d!=='object')return true;const ep=+d.epoch||0;if(ep<st.epoch)return true;
  if(ep>st.epoch){st.epoch=ep;st.jobs={};st.log=[]}
  let more=false;
  for(const j of JOBS){const a=st.jobs[j.id]||{},b=(d.jobs||{})[j.id]||{},s=x=>Math.max(0,Math.min(3,+x.s||0)),n=x=>+x.n||0;
    if(s(a)>s(b)||n(a)>n(b))more=true;
    if(s(b)>s(a)||n(b)>n(a))st.jobs[j.id]={...a,s:Math.max(s(a),s(b)),n:Math.max(n(a),n(b)),t:Math.max(+a.t||0,+b.t||0)}}
  const seen=new Set(st.log.map(x=>x.t+x.id));for(const x of Array.isArray(d.log)?d.log:[])if(x&&jobOf(x.id)&&!seen.has(x.t+x.id))st.log.push(x);
  st.log=st.log.sort((a,b)=>a.t-b.t).slice(-80);return more}
async function sync(){save();if(!cloud||!ready)return;if(busy){again=true;return}busy=true;
  try{do{again=false;const jobs={};for(const j of JOBS){const x=st.jobs[j.id];if(x&&x.s)jobs[j.id]={s:x.s,n:x.n,t:x.t}}await cloud.set({epoch:st.epoch,jobs,log:st.log.slice(-80)})}while(again)}catch(e){}busy=false}
async function online(){
  try{if(!window.claude||!claude.use)return;const[db,user]=await Promise.all([claude.use('db'),claude.use('user')]);const id=db&&user?await user.id():null;if(!id)return;
    cloud=db.doc('data/users/'+id+'/progress');
    cloud.onSnapshot(s=>{if(s.metadata.hasPendingWrites)return;if(s.metadata.fromCache&&!s.exists)return;const more=merge(s.exists?s.data():null);if(!s.metadata.fromCache)ready=true;
      drawTally();drawWins();save();where('Progress is saved in your Claude account, on every device.');if(ready&&more&&Object.values(st.jobs).some(x=>x.s))sync()},()=>{cloud=null;where('Progress is saved in this browser.')});
  }catch(e){}}

/* ---------- start: this version, the first version of this page, or a clean bench ---------- */
const V1={lamp:'PB1 ESTOP',lamptest:'ALARM LAMP_TEST',interlock:'MCB GCB',mpu:'MPU_A MPU_B',stairs:'SW_FWD SW_AFT',ready:'ALM_A ALM_B',lop:'RUNNING OIL_OK',common:'HCT LOP OS',bilge:'LS_HIGH MAN OL',gcbfb:'GCB_NO GCB_NC',prelube:'START_REQ OIL_UP ESTOP',close:'V_OK F_OK BUS_DEAD SYNC_OK',permissive:'FUEL_OK SD_ACTIVE AUTO MAN',selector:'SEL LOCAL_RUN REMOTE_RUN',vote:'LS1 LS2 LS3'};
function fromV1(d){const n=blank();n.nand=!!d.nand;for(const id in d.solved||{})if(jobOf(id)&&d.solved[id])n.jobs[id]={s:2,n:1,t:0};
  const id=(d.order||[])[d.idx|0],c=(d.circ||{})[id];
  if(V1[id]&&c&&(c.gates||[]).length){const names=V1[id].split(' '),b=bench(id,0,names.map((_,i)=>i)),f=x=>x.startsWith('in:')?'i'+names.indexOf(x.slice(3)):x;
    b.c.g=c.gates.map(g=>({id:g.id,t:g.type,u:cl((g.x-190)/520),v:cl(g.y/520)}));b.c.w=(c.wires||[]).map(w=>({f:f(w.from),t:w.to,p:w.port==='b'?1:0}));
    b.n=1+Math.max(0,...b.c.g.map(g=>+g.id.slice(1)||0));if(d.solved&&d.solved[id]){b.done=2;b.known=true;b.tests=1}n.cur=b}
  return n}
function sound(d){ // never trust what was stored
  if(!d||typeof d!=='object')return null;if(d.order&&d.circ)d=fromV1(d);if(d.v!==2)return null;
  const n={...blank(),nand:!!d.nand,epoch:+d.epoch||0,log:Array.isArray(d.log)?d.log.filter(x=>x&&jobOf(x.id)):[]};
  for(const j of JOBS){const x=(d.jobs||{})[j.id];if(x)n.jobs[j.id]={s:Math.max(0,Math.min(3,x.s|0)),n:x.n|0,t:+x.t||0,...(flipsOf(j).includes(x.f)?{f:x.f}:{})}}
  if(Array.isArray(d.lv)&&d.lv.length===5&&d.lv.some(x=>x))n.lv=d.lv.map(x=>x?1:0);
  n.q=(Array.isArray(d.q)?d.q:[]).filter(jobOf);
  const c=d.cur,j=c&&jobOf(c.id);
  if(j&&flipsOf(j).includes(c.flip)&&Array.isArray(c.ord)&&[...c.ord].sort().join()===j.in.map((_,i)=>i).join()){
    const b=bench(j.id,c.flip,c.ord),g=((c.c||{}).g||[]).filter(g=>g&&OPS[g.t]&&/^g\d+$/.test(g.id)).map(g=>({id:g.id,t:g.t,u:cl(+g.u||0),v:cl(+g.v||0)})),ids=new Set(g.map(x=>x.id));
    b.c.g=g;b.c.w=((c.c||{}).w||[]).filter(w=>w&&(ids.has(w.f)||/^i\d$/.test(w.f)&&+w.f[1]<j.in.length)&&(w.t==='out'&&w.p===0||ids.has(w.t)&&w.p>=0&&w.p<OPS[g.find(x=>x.id===w.t).t].n)).map(w=>({f:w.f,t:w.t,p:w.p}));
    b.n=Math.max(+c.n||1,1+Math.max(0,...g.map(x=>+x.id.slice(1))));if(Array.isArray(c.bits)&&c.bits.length===j.in.length)b.bits=c.bits.map(x=>x?1:0);
    b.help=Math.max(0,Math.min(4,c.help|0));b.peek=!!c.peek;b.known=!!c.known;b.plan=Array.isArray(c.plan)?c.plan.map(x=>x===0||x===1?x:null):[];b.tests=c.tests|0;b.done=Math.max(0,Math.min(3,c.done|0));if(Array.isArray(c.miss))b.miss=c.miss.filter(x=>typeof x==='string').slice(0,6);n.cur=b}
  return n}
function start(d){
  const read=k=>{try{return JSON.parse(localStorage.getItem(k))}catch(e){return null}};
  st=sound(d&&(d.v||d.order)?d:null)||sound(read(KEY))||sound(read('logicbench.v1'))||blank();
  S=st.cur;hard();where(/Electron/.test(navigator.userAgent)?'Progress is saved on this PC.':'Progress is saved in this browser.');
  if(S){if(!st.q.length)refill();fresh()}else{refill();next()}
  new ResizeObserver(()=>{if(S&&!act)fit();if(!$('rungbox').hidden)drawContacts()}).observe(bw);
  online()}
const hot=window.claude&&claude.hot;
if(hot&&hot.snapshot)hot.snapshot(()=>st);
if(hot&&hot.ready)hot.ready(start);else start(hot&&hot.data);
