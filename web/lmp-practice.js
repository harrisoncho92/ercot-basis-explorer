(function(){
'use strict';
const $=k=>document.getElementById('practice-'+k), ids='ABCDEF', loads=[0,40,30,0,20,0];
const plants=[['A',20,40],['B',50,200],['D',30,20],['F',10,15]];
const titles=['Which plant should run?','What changes when the line fills?','Can a new plant lower the price?','What if the new plant runs flat out?','Is the cheapest plant always the price setter?'];
const stories=['Town B needs 40 MW for one hour. You can buy power from either plant. Spend as little as possible.','Add town C. It needs another 30 MW. The original line from A to B still carries at most 60 MW.','Add plant D on the town side of the full line. It can make up to 20 MW at $30/MWh. Demand has not changed.','Add town E with 20 MW of demand. No plant or line has grown.','Add plant F. It offers 15 MW at $10/MWh. Demand stays the same.'];
const why=['The line has room, so A can supply both the town and its next MW.','A still has cheap power, but no room to send more across A–B. Plant B supplies the next MW at C.','D replaces expensive generation at B and still has room to turn up.','D is at its 20 MW limit and A cannot send more across the line. B supplies the next MW.','F is cheapest but already at its limit. D has spare capacity and sets the price at F.'];
let n=2,net,res,last;
function drawDiagram(solved){
 const parts=[];
 net.buses.forEach((bus,i)=>{
  const g=net.gens.find(g=>g.bus===bus.id);
  parts.push(`<div class="wb-bus"><b>Node ${bus.id}</b><span>Demand: ${bus.load} MW</span><span>${g?`Plant: $${g.offer}/MWh · ${g.cap} MW max`:'No generator'}</span></div>`);
  const line=net.lines[i]; if(!line)return;
  const L=solved?res.lines.find(z=>z.line.id===line.id):null;
  const f=L?Math.abs(L.flow):0;
  const dir=L&&L.flow<0?`${line.to} → ${line.from}`:`${line.from} → ${line.to}`;
  parts.push(`<div class="wb-wire${L&&L.atLimit?' full':''}"><div><span>Line ${line.from}–${line.to}</span><strong>${line.limit} MW limit</strong>${L?`<span>${f?dir+': ':''}${f} MW flow</span><b>${L.atLimit?'Full':`${line.limit-f} MW spare`}</b>`:''}</div></div>`);
 });
 $('grid').innerHTML=`<div class="wb-chain ${n>3?'long':''}">${parts.join('')}</div>`;
}
function network(k){const buses=Array.from(ids.slice(0,k),(id,i)=>({id,name:id,load:loads[i]}));return {buses,lines:buses.slice(1).map((b,i)=>({id:ids[i]+b.id,from:ids[i],to:b.id,x:.1,limit:i?200:60})),gens:plants.filter(p=>ids.indexOf(p[0])<k).map(([bus,offer,cap])=>({id:bus,name:'Plant '+bus,bus,offer,cap,type:'gas'}))};}
function button(parent,label,fn,cls){const el=document.createElement('button');el.type='button';el.textContent=label;if(cls)el.className=cls;el.onclick=fn;parent.append(el);return el;}
const USD=v=>'$'+v.toLocaleString('en-US');
function start(k,focus,cap=60){document.getElementById("practice-check")?.remove();n=k;net=network(k);if(k===2)net.lines[0].limit=cap;res=window.LMPModel.analyze(net,{mode:'bus',bus:'A'});last=ids[k-1];$('title').textContent=titles[k-2];$('story').textContent=stories[k-2];$('math').open=false;
for(const el of ['choices','result','actions'])$(el).replaceChildren();for(const b of $('stages').children)b.setAttribute('aria-pressed',String(Number(b.textContent)===k));
$('limits-control').replaceChildren();if(k===2){$('limits-control').append('Choose the A–B line limit: ');for(const x of [60,30])button($('limits-control'),x+' MW',()=>start(2,false,x)).setAttribute('aria-pressed',String(x===cap));}
drawDiagram(false);
$('question').textContent=k===2?'How much of the 40 MW should plant A supply?':'What will one extra MWh cost at '+last+'?';
(k===2?[0,30,40]:k===6?[10,30,50]:[20,30,50]).forEach(v=>button($('choices'),k===2?v+' MW':USD(v)+'/MWh',()=>answer(v)));
$('formula').innerHTML='<p>Choose each plant’s output (g) and the flow on each line (f). For this hour, minimize:</p><code>'+net.gens.map(g=>g.offer+'g'+g.bus).join(' + ')+'</code><p>At each node: generation + imports − exports = demand. Positive flow runs from A toward the later letters.</p>'+net.buses.map((b,i)=>'<code>'+(net.gens.some(g=>g.bus===b.id)?'g'+b.id:'0')+(i?' + f'+ids[i-1]+b.id:'')+(i<k-1?' − f'+b.id+ids[i+1]:'')+' = '+b.load+'</code>').join('')+'<p>'+net.gens.map(g=>'0 ≤ g'+g.bus+' ≤ '+g.cap).join('; ')+'. Line limits (MW): '+net.lines.map(l=>'|f'+l.id+'| ≤ '+l.limit).join('; ')+'.</p><p>The optimal outputs are the <b>primal solution</b>. The value of one more unit on a node’s demand balance is its <b>dual price</b>. We check it by adding 1 MW there for one hour and solving again.</p>';
renderVariants();
if(focus)$('title').focus();}
function renderVariants(){
 const host=$('variants'); if(!host)return;
 host.innerHTML='<p><strong>Try the two counterfactuals before adding another node:</strong> change the wire or change the offer.</p>';
 const row=document.createElement('div'); row.className='practice-variant-buttons';
 button(row,'30 MW wire limit',()=>showVariant('wire')); button(row,'$10 local offer',()=>showVariant('offer')); host.append(row);
}
function showVariant(kind){
 const host=$('variants');
 const lineLimit=kind==='wire'?30:60, bOffer=kind==='wire'?50:10;
 const vnet={buses:[{id:'A',name:'A',load:0},{id:'B',name:'B',load:40}],lines:[{id:'AB',from:'A',to:'B',x:.1,limit:lineLimit}],gens:[{id:'a',name:'Solar at A',bus:'A',type:'solar',cap:40,avail:40,offer:20},{id:'b',name:'Local plant at B',bus:'B',type:'gas',cap:200,offer:bOffer}]};
 const vr=window.LMPModel.analyze(vnet,{mode:'bus',bus:'A'}), solar=vr.gens.find(g=>g.gen.bus==='A'), local=vr.gens.find(g=>g.gen.bus==='B'), flow=Math.abs(vr.base.flows[0]), unused=Math.max(0,solar.avail-solar.p);
 host.innerHTML='<p><strong>'+(kind==='wire'?'Thermal limit: the wire changes.':'Economic choice: the offer changes.')+'</strong></p>'+
 '<div class="practice-variant-card"><div><b>Line</b><span>'+lineLimit+' MW limit</span><span>'+flow+' MW flow</span></div><div><b>Unused solar</b><span>'+unused+' MWh in one hour</span></div><div><b>Next-MWh prices</b><span>A: $'+vr.lmp[0]+'/MWh</span><span>B: $'+vr.lmp[1]+'/MWh</span></div></div>'+
 '<p>'+(kind==='wire'?'The line is full, so B needs its $50/MWh local plant for the remaining 10 MW.':'The line has room, but B\'s $10/MWh offer wins. Solar is able to deliver, but the optimizer does not select it.')+'</p><div class="practice-variant-buttons"><button type="button" data-variant="wire">30 MW wire limit</button><button type="button" data-variant="offer">$10 local offer</button></div>';host.querySelectorAll('[data-variant]').forEach(b=>b.addEventListener('click',()=>showVariant(b.dataset.variant)));
}
function answer(v){drawDiagram(true);document.getElementById("practice-check")?.remove();const correct=n===2?res.gens[0].p:res.lmp[n-1],price=res.lmp[n-1];$('result').innerHTML='<p><strong>'+(v===correct?'Correct. ':'Not quite. ')+(n===2&&net.lines[0].limit===30?'A can send only 30 MW of the 40 MW needed. B supplies the remaining 10 MW locally.':why[n-2])+'</strong></p><p>'+res.gens.map(g=>g.gen.name+': '+g.p+' MW').join(' · ')+'. Minimum cost: '+USD(res.totalCost)+' for the hour.</p><p>One more MW at '+last+' for one hour takes cost from '+USD(res.totalCost)+' to '+USD(res.totalCost+price)+'. That difference is the <b>locational marginal price (LMP): '+USD(price)+'/MWh</b> at '+last+'.'+(n>=3?' At A it is '+USD(res.lmp[0])+'/MWh.':'')+'</p>';
$('actions').replaceChildren();if(n<6)button($('actions'),'Add node '+ids[n],()=>start(n+1,true),'next-node');else button($('actions'),'Explore advanced scenarios',()=>{$('expert').open=true;$('expert').querySelector('summary').focus();},'next-node');button($('actions'),'Try again',()=>start(n,true,net.lines[0].limit));
if(n===2){const box=document.createElement('div');box.id='practice-check';const q=document.createElement('p');q.textContent='Separate example: the A–B limit is 60 MW and B needs 40 MW. Solar offers $20/MWh. The town plant offers $10/MWh and can meet all demand. Why does solar produce less?';box.append(q);const feedback=document.createElement('p');feedback.setAttribute('role','status');for(const [label,good] of [['The line cannot carry the power',false],['The local offer costs less',true]])button(box,label,()=>{feedback.textContent=good?'Correct. The line could deliver solar, but the lower offer meets demand. Economic curtailment is a dispatch outcome, not a thermal limit.':'Check the wire: it still has room. Compare the two offers instead.';});box.append(feedback);$('actions').before(box);}}
for(let k=2;k<=6;k++)button($('stages'),String(k),()=>start(k,true)).setAttribute('aria-label',k+' nodes');start(2,false);
function linked(){if(/^#(?:scenario=|lmp-)/.test(location.hash)){$('expert').open=true;if(location.hash.startsWith('#scenario='))document.getElementById('h-scen').scrollIntoView();}}linked();window.addEventListener('hashchange',linked);
})();
