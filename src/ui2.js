/* ---------- timed jobs on the page: live clock, timing diagram, numbers on blocks, CODESYS text ---------- */
let clk=null,view=null,speed=1,nums=null,seen='';          // the live controller; the run on the diagram; clock speed; picture before numbers changed
const UNIT={s:'\u00a0s','%':'\u00a0%','°C':'\u00a0°C',rpm:'\u00a0rpm',bar:'\u00a0bar',x:''};
const tm=()=>!!job().tm,outs=()=>tm()?job().out:[job().out],nandOn=()=>st.nand&&!tm();
const told=(t,j,p,b='',e='')=>esc(t).replace(/\{(\d)([+-][\d.]+)?\}/g,(_,k,d)=>b+ +(p[k]+(d?+d:0)).toFixed(2)+UNIT[j.p[k][0]]+e);
const sec=t=>+(t/10).toFixed(1)+' s';
const numOf=i=>job().in[i][1],show=(i,v)=>v.toFixed(numOf(i).st<1?1:0)+UNIT[numOf(i).u];
const anaSrc=f=>!!f&&isIn(f)&&isNum(job(),+f.slice(1)),anaPin=t=>!isOut(t)&&!!OPS[gateOf(S.c,t).t].ana;
const pickPar=(j,was)=>{if(!j.p)return[];let p,n=0;do p=j.p.map(([,...v])=>v[rnd(v.length)]);while(n++<9&&was&&was.join()===p.join());return p};
const startBits=(j,flip)=>(j.x0||j.in.map(()=>0)).map((v,i)=>rawOf(j,flip,i,v));

/* the live controller: one scan every 0.1 s; what the blocks remember survives a change of the circuit */
function plc(){
  const P=compile(S.c,job().out.length),s=powerOn(P),kinds=P.L.map(g=>g.t);
  if(clk)P.L.forEach((g,i)=>{const k=clk.P.pos[g.id];if(k!=null&&clk.kinds[k]===g.t){s.v[i]=clk.s.v[k];s.m[i]=clk.s.m[k]}});
  clk={P,s,kinds,key:shape(S.c)};
}
function pulse(){if(!clk||clk.key!==shape(S.c))plc();look2(clk.P,clk.s,S.bits,scanOnce(clk.P,clk.s,S.bits))}
function look2(P,s,x,y){ // what the plate shows
  const v={},m={};P.L.forEach((g,i)=>{v[g.id]=s.v[i];m[g.id]=s.m[i]});
  now={v,m,outs:y,out:y[0],val:k=>k==null?null:isIn(k)?x[+k.slice(1)]:k in v?v[k]:null};
}
setInterval(()=>{if(typeof S==='undefined'||!S||!tm()||sweep||view&&view.k!=null||document.hidden||act&&act.k==='gate')return;
  for(let i=0;i<speed;i++)pulse();const k=JSON.stringify([now.v,now.outs,now.m]);if(k!==seen){seen=k;paint()}},100);
function setNumber(i,v){const n=numOf(i);S.bits[i]=+Math.max(n.lo,Math.min(n.hi,Math.round(v/n.st)*n.st)).toFixed(2);view.k=null;pulse();paint();cursor();speak();save()}
function slide(i,q){const b=B.in.find(b=>b.s===i),n=numOf(i);setNumber(i,n.lo+(q.x-b.x-14)/(b.w-28)*(n.hi-n.lo))}

/* text on a block */
function told2(g){ // [second line, third line, how far a timer or counter is, 0 to 1]
  const o=OPS[g.t],a=g.a||[],m=(now.m||{})[g.id]||{};
  if(g.t==='LEVEL'){const up=a[0]>=a[1];return[(up?'≥ ':'≤ ')+a[0]+' on',(up?'≤ ':'≥ ')+a[1]+' off',0]}
  if(g.t==='CTU')return[(m.n||0)+' / '+a[0],'',Math.min(1,(m.n||0)/a[0])];
  if(o.par){const n=m.n||0,all=ticks(a[0]),runs=g.t==='TON'?m.i:m.q&&(g.t==='TP'||!m.i);return[runs&&n<all?(n/10).toFixed(1)+' / '+a[0]+' s':a[0]+' s','',runs?Math.min(1,n/all):0]}
  return[g.t==='EDGE'?'↑':'','',0];
}

/* ---------- timing diagram ---------- */
function plan2(run){const j=job();run=run||mainRun(j,S.par);view={run,x:signals(j,S.flip,run),want:wanted(j,S.par,run),got:null,upto:null,faults:[],k:null}}
const stepLine=(v,X,Y,a=0,b=v.length-1)=>{let d=`M${X(a).toFixed(1)},${Y(v[a])}`;for(let t=a+1;t<=b;t++)if(v[t]!==v[t-1])d+=`H${X(t).toFixed(1)}V${Y(v[t])}`;return d+`H${X(b).toFixed(1)}`};
function drawTrace(){
  const j=job(),box=$('trace'),W=Math.max(270,Math.floor(box.clientWidth||600)),small=W<520,L=small?82:104,R=8,n=view.run.n,X=t=>L+(W-L-R)*t/n,T=view;
  let y=6,h='';const lab=(t,y,c='')=>`<text class="tl${c}" x="${L-10}" y="${y}">${esc(t)}</text>`;
  $('shead').textContent='Timing diagram';
  const names=j.out.map(o=>o[0]),many=names.length>1;
  $('plan').textContent=T.got?(fails.length?'Filled is wanted, the line is yours. Red is where they differ. Drag along the diagram to look at any moment.':'Filled is wanted, the line is yours. Drag along the diagram to look at any moment.')
    :`This is the test run. The filled bars show what ${many?names.slice(0,-1).join(', ')+' and '+names[names.length-1]+' have':names[0]+' has'} to do.`;
  S.ord.forEach(i=>{const v=T.x[i];
    if(isNum(j,i)){const{lo,hi}=numOf(i),H=46,all=v.concat(),a=Math.min(...all),b=Math.max(...all),g=(b-a||hi-lo)*.12,Y=x=>+(y+14+(H-18)*(1-(x-a+g)/(b-a+2*g))).toFixed(1);
      h+=lab(j.in[i][0],y+26)+`<path class="ts" d="${stepLine(v,X,Y)}"/>`;let last=-99;
      for(let t=0;t<=n;t++)if(!t||v[t]!==v[t-1]){let e=t+1;while(e<=n&&v[e]===v[t])e++;if(X(e)-X(t)<=20)continue;
        const s=''+ +v[t].toFixed(2),w=s.length*6.9,free=x=>x>last+3&&x+w<W&&!v.some((q,m)=>q>v[t]&&X(m)<x+w+2&&X(m+1)>x-2), // a number never touches the line or its neighbour
          x=[X(t)+3,X(e)-w-3,X(t)-w/2].find(free);if(x!=null){h+=`<text class="tv" x="${x.toFixed(1)}" y="${Y(v[t])-4}">${s}</text>`;last=x+w}}
      y+=H+8}
    else{const Y=x=>x?y+4:y+20;h+=lab(tagOf(j,S.flip,i),y+17)+`<path class="ts" d="${stepLine(v,X,Y)}"/>`;y+=30}});
  h+=`<path class="tx" d="M${L-6},${y+1}H${W-R}"/>`;y+=9;
  T.rows=[];j.out.forEach((o,k)=>{const w=T.want[k],y0=y,Y=x=>x?y0+3:y0+23;let f='';
    for(let t=0;t<=n;t++)if(w[t]&&(!t||!w[t-1])){let e=t;while(e<n&&w[e+1])e++;f+=`M${X(t).toFixed(1)},${y+23}V${y+3}H${X(Math.min(n,e+1)).toFixed(1)}V${y+23}z`}
    h+=lab(o[0],y+18,' to')+`<path class="tw" d="${f}"/><path class="tb" d="M${L},${y+23}H${W-R}"/>`;
    T.faults.filter(q=>q.k===k).forEach(q=>h+=`<rect class="tf" x="${X(q.a).toFixed(1)}" y="${y-1}" width="${Math.max(3,X(q.b+1)-X(q.a)).toFixed(1)}" height="28"/>`);
    h+=`<path class="tg" data-k="${k}" d=""/>`;T.rows[k]=Y;y+=36});
  const by=[1,2,5,10,20].find(s=>X(s*10)-X(0)>=(small?26:34))||30;
  for(let s=0;s*10<=n;s+=by)h+=`<path class="tk" d="M${X(s*10).toFixed(1)},${y-3}v5"/><text class="tn" x="${X(s*10).toFixed(1)}" y="${y+16}">${s}</text>`;
  h+=`<text class="tn" x="${L-10}" y="${y+16}" style="text-anchor:end">s</text><g id="tcur" hidden><path class="tc" d="M0,2V${y+2}"/><circle class="td" cy="3" r="5"/></g>`;
  T.X=X;T.W=W;T.L=L;T.R=R;
  box.innerHTML=`<svg width="${W}" height="${y+22}" viewBox="0 0 ${W} ${y+22}" aria-hidden="true">${h}</svg>`;
  drawGot();cursor();
}
function drawGot(){if(!view.got)return;const e=view.upto==null?view.run.n:view.upto;$('trace').querySelectorAll('.tg').forEach(p=>{const k=+p.dataset.k,v=view.got[k];p.setAttribute('d',v.length>1?stepLine(v,view.X,view.rows[k],0,Math.min(e,v.length-1)):'')})}
function cursor(){const c=$('tcur');if(!c||!view.X)return;const k=sweep&&view.upto!=null?view.upto:view.k;if(k==null)c.setAttribute('hidden','');else{c.removeAttribute('hidden');c.setAttribute('transform',`translate(${view.X(k).toFixed(1)},0)`)}
  const b=$('trace');b.setAttribute('aria-valuemax',view.run.n/10);b.setAttribute('aria-valuenow',(k||0)/10);b.setAttribute('aria-valuetext',k==null?'live':sec(k))}
function goTick(k){ // the circuit at one moment of the run; from here it can go on live
  k=Math.max(0,Math.min(view.run.n,k));const r=play(job(),S.flip,view.run,S.c,k);S.bits=r.x.slice();clk={P:r.P,s:r.s,kinds:r.P.L.map(g=>g.t),key:shape(S.c)};look2(r.P,r.s,S.bits,r.y);view.k=k;paint();cursor()}
function speak2(){ // the message for a timed job
  if(!view.got)return idle();
  if(!fails.length)return tell('ok',job().fixed?'Every test run passes.':'The test run passes, and so do 60 random ones.');
  const k=view.k,j=job();if(k==null)return tell('bad',`${plural(fails.length,'spot')} in the diagram ${fails.length===1?'is':'are'} wrong.`);
  const c=view.faults.find(f=>f.chatter&&k>=f.a&&k<=f.b);if(c)return tell('bad',`From ${sec(c.a)} on ${j.out[c.k][0]} switches on and off all the time, on almost every scan.`);
  const w=j.out.map((o,i)=>now.outs[i]===view.want[i][k]?'':`${o[0]} is ${o[now.outs[i]?1:2]}, but it should be ${o[view.want[i][k]?1:2]}`).filter(Boolean);
  tell(w.length?'bad':'',`At ${sec(k)}: ${w.length?w.join('. ')+'.':'everything is right.'}`)}
function wireTrace(){
  const b=$('trace');let on=null;
  const to=e=>{const r=b.firstElementChild.getBoundingClientRect(),x=(e.clientX-r.left)*view.W/r.width;goTick(Math.round((x-view.L)/(view.W-view.L-view.R)*view.run.n));speak2()};
  b.addEventListener('pointerdown',e=>{if(e.button)return;if(sweep)return hurry();shut();on=e.pointerId;try{b.setPointerCapture(on)}catch(x){}to(e)});
  b.addEventListener('pointermove',e=>{if(e.pointerId===on)to(e)});
  ['pointerup','pointercancel'].forEach(t=>b.addEventListener(t,()=>{if(on!=null){on=null;save()}}));
  b.addEventListener('keydown',e=>{const d={ArrowLeft:-1,ArrowRight:1,PageUp:10,PageDown:-10,Home:-1e6,End:1e6}[e.key];if(!d||sweep)return;e.preventDefault();goTick((view.k||0)+d*(e.shiftKey?10:1));speak2()});
  new ResizeObserver(()=>{if(S&&tm()&&view&&!sweep&&Math.abs((b.clientWidth||0)-view.W)>1)drawTrace()}).observe(b);
}

/* ---------- the test: the run from the diagram, then random ones ---------- */
async function testTimed(){
  const j=job(),n=j.out.length,f=inspect(S.c,n);flags.clear();
  const stop=t=>{paint();tell('bad',t)};
  if(f.bare.length)return stop(`${f.bare.map(k=>j.out[k][0]).join(' and ')} ${f.bare.length>1?'have':'has'} no signal yet. Run a wire to ${f.bare.length>1?'their pins':'its pin'}.`);
  if(f.open.length){f.open.forEach(x=>flags.add(x));return stop(`${f.open.length===1?'One pin is':f.open.length+' pins are'} still open, marked in red.`)}
  const me=S,was=shape(S.c),same=()=>S===me&&shape(S.c)===was;S.tests++;
  const over=run=>{plan2(run);view.got=play(j,S.flip,view.run,S.c).got;view.faults=faults(view.want,view.got,j.tol);return!view.faults.length};
  let pass=over(),extra=false;
  if(pass){const run=catchOut(j,S.par,S.flip,S.c,60,rnd(1e9));if(run){pass=over(run);extra=true}}
  const V=view;fails=[];
  if(!calm.matches){sweep={quick:false};const all=V.faults;V.faults=[];V.upto=0;drawTrace();tell('','Testing…');
    const P=compile(S.c,n),s=powerOn(P),len=V.run.n,ms=Math.min(3600,1400+len*5),t0=performance.now();let t=-1;
    while(!sweep.quick&&same()&&t<len){await new Promise(r=>requestAnimationFrame(r));if(!sweep||!same())break;const k=Math.min(len,Math.floor((performance.now()-t0)/ms*len));if(k<=t)continue;let y,x;
      while(t<k){t++;x=V.x.map(r=>r[t]);y=scanOnce(P,s,x)}S.bits=x;look2(P,s,x,y);V.upto=t;paint();drawGot();cursor()}
    sweep=null;V.upto=null;V.faults=all;if(!same()){if(S===me){S.tests--;plan2();drawTrace()}return}}
  fails=V.faults.map(f=>f.a);
  if(!pass&&!S.miss)S.miss=V.faults.slice(0,4).map(f=>j.out[f.k][0]+'@'+f.a/10);
  if(pass){if(!S.done){S.done=S.help?1:S.tests===1?3:2;record()}
    let k=V.run.n;while(k>0&&!V.want.some(w=>w[k]))k--;goTick(k);drawTrace();speak2();drawRung();drawTally();drawWins();
  }else{goTick(fails[0]);drawTrace();speak2();if(extra)$('msg').textContent='The run you saw before passes, but this one does not. '+$('msg').textContent}
  save();
}

/* ---------- the same circuit as CODESYS text ---------- */
function drawCode(){
  const j=job(),f=inspect(S.c,j.out.length),can=!f.bare.length&&!f.open.length,used=f.used.size,min=solution().g.length,ok=can&&!catchOut(j,S.par,S.flip,S.c,12,7);
  $('rhead').textContent=['','Solved with help','Solved without help','Solved, right first time'][S.done];
  $('rinfo').textContent=!ok?'You changed the circuit, and right now it does not pass the test.':plural(used,'block')+'. '+(used>min?`It can be done with ${min}.`:used<min?'That is shorter than my version.':'That is as short as my version.')+(S.done===1?' This job comes back later with other numbers.':'');
  $('rnote').innerHTML=told(j.note,j,S.par);
  $('shorter').hidden=!ok||used<=min;$('shorter').textContent=`See the ${min}-block way`;
  $('again').hidden=false;$('again').textContent='Again with other numbers and wiring';
  rungs=[];
  if(!can){$('rsvg').innerHTML='';$('rcap').textContent='Finish the wiring to see the code.';return}
  const t=asText(j,S.flip,S.c,i=>tagOf(j,S.flip,i));
  $('rsvg').innerHTML=`<pre class="st" id="stc" tabindex="0" aria-label="Structured text">${esc(t.vars)}\n\n${esc(t.code)}</pre><button class="btn" id="copy">Copy the code</button>`;
  $('rcap').textContent='Your circuit as CODESYS code (structured text). The first part goes into the declaration, the second into the program.';
}
function copyCode(b){
  const t=$('stc').textContent,done=ok=>{b.textContent=ok?'Copied':'Select the text and press Ctrl+C';setTimeout(()=>{if(b.isConnected)b.textContent='Copy the code'},2200)};
  const old=()=>{const r=document.createRange();r.selectNodeContents($('stc'));const s=getSelection();s.removeAllRanges();s.addRange(r);let ok=false;try{ok=document.execCommand('copy')}catch(e){}if(ok)s.removeAllRanges();done(ok)};
  try{navigator.clipboard.writeText(t).then(()=>done(true),old)}catch(e){old()}
}

/* ---------- numbers on a block ---------- */
const nudge=(g,k)=>{const u=OPS[g.t].par[k][1],f=src(S.c,g.id,0);return g.t==='LEVEL'?(anaSrc(f)?numOf(+f.slice(1)).st:1):u==='s'?.5:1};
function setPar(id,k,v){
  const g=gateOf(S.c,id);if(!g||!isFinite(v))return;const t=g.t==='LEVEL'?Math.max(-999,Math.min(9999,v)):g.t==='CTU'?Math.max(1,Math.min(99,Math.round(v))):Math.max(.1,Math.min(999,v)),x=+t.toFixed(g.t==='LEVEL'?2:1);
  if(g.a[k]===x)return;nums=nums||pic();g.a=g.a.slice();g.a[k]=x;stale();paint();save()}
function stale(){if(!view)return;const had=view.got||view.k!=null;plan2();fails=[];res=null;if(had)drawTrace();idle()} // the old result is no longer about this circuit
const numRow=g=>`<div class="nums">${OPS[g.t].par.map(([n,u],k)=>{const f=src(S.c,g.id,0);return`<label><span>${n}</span><button type="button" data-d="${k}:-1" aria-label="${n} less">−</button><input type="number" data-a="${k}" value="${g.a[k]}" step="any" inputmode="decimal" aria-label="${n}"><button type="button" data-d="${k}:1" aria-label="${n} more">+</button><i>${u||(g.t==='LEVEL'&&anaSrc(f)?UNIT[numOf(+f.slice(1)).u].trim():'')}</i></label>`}).join('')}</div>`;

/* ---------- what each block does, drawn by the blocks themselves ---------- */
const TEACH=[
 ['RS','A latch. S sets it, R1 resets it. If both are on, R1 wins.','CODESYS: RS. ComAp: XOR/RS.',[[6,1],[10,0],[30,0,1],[34,0,0],[44,1],[48,0,1],[54,0,0]]],
 ['SR','The same latch, but here S1 wins.','CODESYS: SR. ComAp: XOR/RS.',[[6,1],[10,0],[30,0,1],[34,0,0],[44,1],[48,1,1],[54,0,1],[57,0,0]]],
 ['TON','On delay. The input has to stay on for the whole time. If it drops, the count starts over.','CODESYS: TON. ComAp: Timer.',[[5,1],[11,0],[20,1],[46,0]],[1.2]],
 ['TOF','Off delay. On at once, off late.','CODESYS: TOF.',[[6,1],[22,0],[44,1],[48,0]],[1.2]],
 ['TP','A pulse of a fixed length each time the input comes on.','CODESYS: TP. ComAp: Timer.',[[5,1],[8,0],[28,1],[52,0]],[1.2]],
 ['EDGE','One single scan each time the input comes on.','CODESYS: R_TRIG. On an InteliLite, a Timer with TP 0.1 s does it.',[[8,1],[22,0],[34,1],[50,0]]],
 ['CTU','Counts how often CU comes on. On when it has reached its number. R sets it back to zero.','CODESYS: CTU. ComAp: Counter.',[[4,1],[8,0],[13,1],[17,0],[22,1],[26,0],[31,1],[35,0],[46,0,1],[50,0,0]],[3]],
 ['LEVEL','Turns a number into on and off, with one number for each. In between it remembers.','ComAp: comparator with hysteresis.',null,[30,70]]
];
function teach(){
  return TEACH.map(([t,s,names,ev,a])=>{const o=OPS[t],n=62,W=208,L=30,X=k=>L+(W-L-2)*k/n,x=[];let h='',y=4;
    const P=compile({g:[{id:'g1',t,a}],w:[...Array.from({length:o.n},(_,p)=>({f:'i'+p,t:'g1',p})),{f:'g1',t:'out',p:0}]},1),m=powerOn(P),q=[],now=[0,0];
    for(let k=0;k<=n;k++){if(ev)for(const[at,...v]of ev)if(at===k)v.forEach((z,i)=>now[i]=z);const v=ev?now.slice(0,o.n):[50+42*Math.cos(k/9.5)];x.push(v);q.push(scanOnce(P,m,v)[0])}
    const row=(name,v,c)=>{h+=`<text class="tl" x="${L-6}" y="${y+14}">${name}</text><path class="${c}" d="${stepLine(v,X,z=>z?y+3:y+17)}"/>`;y+=25};
    if(ev)o.pins.forEach((p,i)=>row(p,x.map(v=>v[i]),'ts'));
    else{const Y=v=>y+42-v*.4;h+=`<text class="tl" x="${L-6}" y="${y+26}">IN</text><path class="tk" stroke-dasharray="3 3" d="M${L},${Y(a[0])}H${W}M${L},${Y(a[1])}H${W}"/><path class="ts" d="M${x.map((v,k)=>X(k).toFixed(1)+','+Y(v[0]).toFixed(1)).join('L')}"/><text class="tv" x="${X(30)}" y="${Y(a[1])-3}" style="text-anchor:middle">off</text><text class="tv" x="${X(30)}" y="${Y(a[0])-3}" style="text-anchor:middle">on</text>`;y+=50}
    row('Q',q,'tg');
    return`<div><h3><b>${t}</b></h3><svg width="${W}" height="${y}" viewBox="0 0 ${W} ${y}" aria-hidden="true">${h}</svg><p>${s}</p><p class="cap">${names}</p></div>`}).join('');
}
