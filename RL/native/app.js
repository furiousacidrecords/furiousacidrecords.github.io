import {readLesson,pages} from './lesson.js';
import {engine,ph,mass,gas,clamp,mw,add,W,ice} from './engine.js';
import {esc,fmt,names,capacity,short,renderer} from './view.js';
const $=id=>document.getElementById(id),msg=s=>$('status').textContent=s,params=new URLSearchParams(location.search);
const db=await fetch('./native/data.json').then(r=>r.json()).catch(()=>{msg('Could not load chemistry data. Reload this tab or open Classic.')});
const {react,dose,pour}=engine(db,log),{glass,bottle,color}=renderer(db);
const tools=['Bunsen burner','Hot plate','Ice bath','Tap','Balance','pH meter','Thermometer','Condenser','Delivery tube','Filter paper','Glass rod','Salt bridge'];
const full='chemistry/chemical/',sol=full+'solution/',water=full+'liquid/h2o';
let state,undo=[],redo=[],choice=water,zoom=1,paused=false,drag=null,scenes,seq=0;
const current=()=>state.v.find(v=>v.id===state.active),label=v=>v.id+' · '+names[v.k],entry=v=>state.v.find(x=>x.id===v);
function log(v,text){
 const line=fmt(state.time)+' s  ·  '+(v?v.id+'  ':'')+text;
 state.log.unshift(line);state.log.length=Math.min(state.log.length,500);msg(line)
}
function initial(title='Untitled experiment'){state={title,v:[],active:'',log:[],time:0,scene:[]};seq=0}
function create(k,x,y){
 if(state.v.length>=80)throw Error('This bench holds 80 vessels.');
 let i=state.v.length,cols=Math.max(1,Math.floor($('scroll').clientWidth/(160*zoom)));
 let v={id:'V'+(++seq),k,x:x??12+(i%cols)*166,y:y??16+Math.floor(i/cols)*253,m:{},ml:0,t:22,cap:capacity(k),ind:'',heat:0,power:50,fizz:0,samples:[]};
 state.v.push(v);state.active=v.id;return v
}
function savePoint(){undo.push(JSON.stringify(state));if(undo.length>32)undo.shift();redo=[]}
function change(f){
 savePoint();
 try{f();render()}catch(e){state=JSON.parse(undo.pop());render();msg(e.message)}
}
function restore(a,b){if(a.length){b.push(JSON.stringify(state));state=JSON.parse(a.pop());seq=Math.max(seq,...state.v.map(v=>+v.id.slice(1)));render();list();msg('Bench restored')}}
function start(type){
 initial(type);let a=create('beaker/100'),b=create('flask'),c=create('testtube');
 if(type==='Copper precipitation'){
  dose(a,sol+'cuso4',40,.1);dose(b,sol+'naoh',80,.1);dose(c,water,8,1);
  msg('Pour 20 mL from V2 into V1 to make a blue precipitate.')
 }else if(type==='Titration'){
  b.k='burette';b.cap=50;dose(a,sol+'hcl',25,.1);a.ind='Phenolphthalein';dose(b,sol+'naoh',50,.1);
  msg('Pour from V2 to V1 in small increments. Watch pH as you approach 25 mL.')
 }else if(type==='Gas collection'){
  dose(a,sol+'hcl',30,.1);b.k='gas-collector';b.cap=100;a.link=b.id;a.mode='Gas';pick(full+'solid/caco3');msg('Add calcium carbonate to V1. Gas travels to V2.')
 }else if(type==='Distillation'){
  dose(a,sol+'cuso4',25,.1);a.link=b.id;a.mode='Condenser';a.heat=2;a.power=90;msg('Heat drives water into V2. The salt remains in V1.')
 }else if(type==='Galvanic cell'){
  dose(a,sol+'znso4',30,.1);dose(b,sol+'cuso4',30,.1);a.link=b.id;a.mode='Cell';msg('Zinc and copper half-cells connected. Select V1 to read voltage.')
 }else if(type==='Blank lab'){state.v=[];seq=0;state.active='';msg('Choose glassware in Parts to begin.')}
 state.active=state.v[0]?.id||'';render();list()
}
function pick(k){
 choice=k;const liquid=/\/(solution|liquid)\//.test(k);
 $('choice').textContent=db.parts[k]?.[0]||k;
 $('amount').parentElement.hidden=!!db.ind[k];$('unit').textContent=liquid?'mL':'mmol';
 $('amount').value=liquid?10:1;$('concentration').hidden=!liquid||db.parts[k]?.[3][0].endsWith('[l]');
 $('add').textContent=db.ind[k]?'Apply':'Add'
}
function closePanels(){for(const a of document.querySelectorAll('aside'))a.classList.remove('open')}
function apply(k,v,drop=false,pos){
 if(names[k]){
  change(()=>{const w=create(k,pos?.x,pos?.y);log(w,'Placed '+names[k])});closePanels();return
 }
 if(db.parts[k]||db.ind[k]){
  if(choice!==k)pick(k);
  list();closePanels();
  if(!drop){msg('Select a vessel and press '+$('add').textContent+', or drag the reagent onto it.');return}
 }
 if(!v){msg('Select a vessel first.');return}
 state.active=v.id;
 if(['Delivery tube','Condenser','Salt bridge','Filter paper'].includes(k)){connect({'Delivery tube':'Gas','Condenser':'Condenser','Salt bridge':'Cell','Filter paper':'Filter'}[k]);return}
 change(()=>{
  if(db.ind[k]){v.ind=k;log(v,k+' indicator applied')}
  else if(tools.includes(k)){
   if(k==='Tap')dose(v,water,Math.min(10,v.cap-v.ml),1);
   if(k==='Glass rod')react(v);
   const h=['Ambient','Ice bath','Hot plate','Bunsen burner'].indexOf(k);
   if(h>=0)v.heat=h;
   const unit={'Balance':'Mass','pH meter':'pH','Thermometer':'Temperature'}[k];if(unit){$('probe').value=unit;showPanel('inspector')}
   log(v,k+' applied')
  }else{
   const n=+$('amount').value,M=$('concentration').hidden?1:+$('mol').value;
   if(!(n>0&&n<=10000&&M>0&&M<=20))throw Error('Use a positive amount and concentration up to 20 M.');
   dose(v,k,n,M);log(v,'Added '+n+' '+$('unit').textContent+' '+db.parts[k][0]+($('concentration').hidden?'':' · '+M+' M'))
  }
  if(!paused)react(v)
 })
}
function list(){
 const q=$('search').value.trim().toLowerCase(),g=$('group').value;
 const groups=new Map(),out=$('list');out.replaceChildren();
 function row(group,k,name,detail,icon){
  if(!((name+' '+detail+' '+group).toLowerCase().includes(q)))return;
  if(!groups.has(group)){let d=document.createElement('details');d.open=!!q||!groups.size||g!=='Chemicals';d.innerHTML='<summary>'+esc(group)+'</summary>';groups.set(group,d);out.append(d)}
  let btn=document.createElement('button');btn.dataset.key=k;btn.classList.toggle('picked',choice===k);
  btn.innerHTML=icon+'<span>'+esc(name)+'<small>'+esc(detail)+'</small></span>';
  btn.onclick=()=>apply(k,current());groups.get(group).append(btn)
 }
 if(q||g==='Glassware')for(let [k,name] of Object.entries(names))row(/pipette|volumetric|cylinder|burette|gas/.test(k)?'Measuring':'Standard',k,name,capacity(k)+' mL',glass({k,m:{}},true));
 if(q||g==='Equipment')for(const k of tools)row('Apply to selected vessel',k,k,'','<svg viewBox="0 0 40 40"><circle cx="20" cy="20" r="16" fill="#ebe7f6"/><text x="20" y="25" text-anchor="middle" fill="#503876" font-size="14">'+['♨','▤','❄','◉','g','pH','°C','❆','↪','▽','⟋','V'][tools.indexOf(k)]+'</text></svg>');
 if(q||g==='Indicators')for(const k in db.ind)row('Indicators',k,k,k.startsWith('Litmus ')?'Paper':'Solution',bottle(k));
 if(q||['Chemicals','Stockroom · 33','Scene parts'].includes(g))for(const k of q||g==='Chemicals'?Object.keys(db.parts):g==='Scene parts'?state.scene:db.stock){
  if(db.ind[k]){row('Indicators',k,k,'Solution',bottle(k));continue}
  const [name,tip,group]=db.parts[k];row(group,k,name,tip,bottle(k))
 }
 if(!out.children.length)out.textContent=g==='Scene parts'?'Open a Windows scene to see its reagents.':'No matching parts.'
}
function stats(v){return [ph(v),v.t,v.ml,mass(v),gas(v)]}
const units=['pH','°C','mL','g','mL gas'];
function sample(v){v.samples.push([+state.time.toFixed(2),...stats(v)]);if(v.samples.length>1200)v.samples.shift()}
function graph(v){
 const j=$('probe').selectedIndex,data=v.samples.filter(x=>x[j+1]!=null);
 if(data.length<2){$('graph').textContent='Waiting for readings…';return}
 const values=data.map(x=>x[j+1]),min=j===0?0:Math.min(...values),max=j===0?14:Math.max(...values,min+1);
 const path=data.map((x,i)=>[i*202/(data.length-1)+7,65-57*(x[j+1]-min)/(max-min)].join(',')).join(' ');
 $('graph').innerHTML=`<svg viewBox="0 0 216 72" style="display:block;background:#f1eef7;width:100%"><path stroke="#dbd4e6" d="M7 8h202M7 36h202M7 65h202"/><polyline points="${path}" stroke="#6742a0" stroke-width="2" fill="none"/></svg><small>${fmt(min)}–${fmt(max)} ${units[j]} · ${fmt(data[0][0])}–${fmt(data.at(-1)[0])} s</small>`
}
function update(){
 const v=current();
 for(const w of state.v){
  const el=$(w.id);if(!el)continue;
  const solutes=Object.keys(w.m).filter(k=>k!==W&&w.m[k]>.0001);
  const summary=solutes.length?solutes.slice(0,3).map(k=>k.replace('[aq]','')).join(' · ')+(solutes.length>3?' …':''):w.ml?'Water':'Empty';
  const text='<span class="formula">'+esc(summary)+'</span>'+glass(w)+'<b>'+esc(label(w))+'</b><small>'+fmt(w.ml)+' mL · '+w.t.toFixed(1)+' °C'+(ph(w)!=null?' · pH '+ph(w).toFixed(2):'')+'</small>'+(w.link?'<i>'+w.mode+' → '+w.link+(w.mode==='Cell'?' · '+cell(w).toFixed(2)+' V':'')+'</i>':'');
  if(el.last!==text){el.innerHTML=text;el.last=text}
 }
 if(!v)return;
 $('stats').innerHTML=stats(v).map((x,i)=>'<div><small>'+units[i]+'</small>'+(i===0&&x!=null?x.toFixed(2):fmt(x))+'</div>').join('')+'<div><small>Capacity</small>'+v.cap+'</div>';
 $('contents').innerHTML=(v.ind?'<small>'+esc(v.ind)+'</small>':'')+(Object.entries(v.m).map(([k,n])=>'<div class="item"><div><i style="background:'+color(k)+'"></i>'+esc(k)+'<small>'+esc(db.species[k]?.[0]||'')+'</small></div><span>'+fmt(n)+'</span></div>').join('')||'Empty');
 graph(v)
}
function render(){
 const bench=$('bench'),v=current();
 $('title').textContent=state.title;$('lessonText').hidden=!state.lesson&&!state.pages?.length;
 $('particles').disabled=!v;$('drip').hidden=!v||!['burette','pipette'].includes(v.k.split('/')[0]);$('undo').disabled=!undo.length;$('redo').disabled=!redo.length;
 $('active').innerHTML=state.v.map(w=>'<option value="'+w.id+'">'+esc(label(w))+'</option>').join('');
 $('active').value=state.active;$('probe').disabled=!v;
 for(const id of ['pour','delete','empty','add','link','heat','power','csv'])$(id).disabled=!v;
 $('heat').options[0].textContent=v?.heater&&!v.heat?v.heater+' off':'Ambient';$('heat').selectedIndex=v?.heat||0;$('power').value=v?.power||50;
 for(const id of ['contents','graph','stats'])$(id).replaceChildren();
 bench.style.zoom=zoom;$('scale').textContent=Math.round(zoom*100)+'%';
 bench.style.width=Math.max(1,...state.v.map(v=>v.x+165))+'px';bench.style.height=Math.max(1,...state.v.map(v=>v.y+255))+'px';
 bench.innerHTML='<svg width="100%" height="100%" style="position:absolute;inset:0;pointer-events:none">'+state.v.filter(w=>entry(w.link)).map(w=>{const to=entry(w.link);return `<path d="M${w.x+76} ${w.y+62}V${Math.min(w.y,to.y)+7}H${to.x+76}V${to.y+62}" fill="none" stroke="#648198" stroke-width="5" stroke-linejoin="round"/>`}).join('')+'</svg>';
 if(!state.v.length)bench.innerHTML='<div style="padding:32px;color:#716582;min-width:250px">Choose glassware from Parts to start your experiment.</div>';
 for(const w of state.v){
  const b=document.createElement('button');b.id=w.id;b.className='v'+(w===v?' selected':'');b.style.left=w.x+'px';b.style.top=w.y+'px';b.dataset.v=w.id;
  b.onclick=()=>{state.active=w.id;render()};b.ondblclick=()=>{state.active=w.id;showPanel('inspector')};bench.append(b)
 }
 update()
}
function modal(title,html){$('body').innerHTML='<h2>'+esc(title)+'</h2>'+html;$('dialog').showModal()}
function connect(type='Pour',to){
 const v=current(),others=state.v.filter(w=>w!==v);
 if(!v)return;
 if(!others.length){msg('Place a second vessel first.');return}
 modal('From '+label(v),'<select id="mode" aria-label="Transfer type">'+['Pour','Filter','Gas','Condenser','Cell','Disconnect'].map(k=>'<option>'+k+'</option>').join('')+'</select><label>Destination<select id="to">'+others.map(w=>'<option value="'+w.id+'">'+esc(label(w))+'</option>').join('')+'</select></label><label id="vol">Volume (mL)<input type="number" min="0" step="any" id="ml"></label><p id="hint"></p><button class="primary" id="go">Transfer</button><small id="error"></small>');
 $('mode').value=type;if(to)$('to').value=to.id;
 function hint(){
  const d=entry($('to').value),m=$('mode').value,limit=Math.min(v.ml,d.cap-d.ml);
  $('vol').hidden=!['Pour','Filter'].includes(m);$('ml').value=+Math.min(10,limit).toFixed(5);
  $('go').textContent=$('vol').hidden?m==='Disconnect'?'Disconnect':'Connect':'Transfer';
  $('hint').textContent=({Gas:'Collect evolved gas in the destination.',Condenser:'Heat the source to collect condensed water.',Cell:'Ideal Zn/Cu cell. Source requires zinc ions and receiver requires copper ions. Assumes matching electrodes at 25 °C.',Disconnect:'Remove the current link.'})[m]||'Up to '+fmt(limit)+' mL.'+(m==='Filter'?' Retain solids in the source.':'')
 }
 $('mode').onchange=$('to').onchange=hint;hint();
 $('go').onclick=()=>{
  const d=entry($('to').value),m=$('mode').value,n=+$('ml').value;
  if(!$('vol').hidden&&(!(n>0)||n>Math.min(v.ml,d.cap-d.ml)+1e-7)){$('error').textContent='Enter a volume within the available range.';return}
  if(m==='Cell'&&!(v.m['Zn++[aq]']&&d.m['Cu++[aq]'])){$('error').textContent='This model needs Zn²⁺ and Cu²⁺ solutions.';return}
  $('dialog').close();change(()=>{
   if(['Pour','Filter'].includes(m)){pour(v,d,n,m==='Filter');v.lastPour=d.id;log(v,m+' · '+fmt(n)+' mL → '+d.id);state.active=d.id;if(!paused)react(d)}
   else {v.mode=m;v.link=m==='Disconnect'?'':d.id;log(v,m+' '+v.link)}
  });closePanels()
 }
}
function cell(v){const d=entry(v.link);return d?.m['Cu++[aq]']&&v.m['Zn++[aq]']?1.10-.02958*Math.log10(v.m['Zn++[aq]']/v.ml*d.ml/d.m['Cu++[aq]']):0}
function tick(dt){
 state.time+=dt;
 for(const v of state.v){
  v.fizz=Math.max(0,v.fizz-dt);
  const d=entry(v.link),q=[0,-5,180,750][v.heat],watts=v.heat>1?q*v.power/100:0;
  const prev=v.t;
  v.t=clamp(v.t+dt*(watts+(v.heat===1?6*(0-v.t):.45*(22-v.t)))/(12+v.ml*4.18),-100,1200);
  if(v.m[ice]&&v.t>0){
   const n=Math.min(v.m[ice],v.t*(12+v.ml*4.18)/6.01,Math.max(0,v.cap-v.ml)*55.5);
   add(v,ice,-n);add(v,W,n);v.t-=n*6.01/(12+v.ml*4.18);v.ml+=n*.018
  }
  if(v.t>100&&v.m[W]){
   let ml=Math.min(v.ml,v.m[W]*.018015,(v.t-100)*(12+v.ml*4.18)/2257);
   v.ml-=ml;add(v,W,-ml/.018015);v.t=100;v.fizz=1;
   if(d&&v.mode==='Condenser'){ml=Math.min(ml,d.cap-d.ml);if(ml>0)dose(d,water,ml,1)}
   if(v.ml<1e-6){v.ml=0;delete v.m[W];v.heat=0;if(v===current())$('heat').selectedIndex=0;log(v,'Boiled dry · heat switched off')}
  }
  if(Math.floor(prev)!==Math.floor(v.t))react(v);
  if(d&&v.mode==='Gas'){
   const ratio=clamp((d.cap-gas(d))/(gas(v)||1)*(v.t+273.15)/(d.t+273.15),0,1);
   for(const [k,n] of Object.entries(v.m))if(k.endsWith('[g]')){add(d,k,n*ratio);add(v,k,-n*ratio)}
  }
  if(!v.samples.length||state.time-v.samples.at(-1)[0]>=.49)sample(v)
 }
 $('time').textContent=Math.floor(state.time)+' s';update()
}
function loadScene(name,rows){
 change(()=>{
  initial(name);let slots=0;state.lesson=name==='Stockroom'?'':name;
  const locations=[],placed=[],indicators={univ:'Universal',litmus:'Litmus',methyl:'Methyl orange',pth:'Phenolphthalein',thymol:'Thymol blue',trop:'Tropeolin OOO'};
  const vessels=rows.filter(([k])=>Object.hasOwn(names,short(k)));
  const left=Math.min(...vessels.map(r=>r[1])),top=Math.min(...vessels.map(r=>r[2]));
  for(const [key,x,y,m] of rows){
   if(db.parts[key]){if(!state.scene.includes(key))state.scene.push(key);continue}
   if(key.includes('indicator/solution/')){const indicator=indicators[key.split('/').at(-1)];if(indicator&&!state.scene.includes(indicator))state.scene.push(indicator);continue}
   const k=short(key);if(!Object.hasOwn(names,k))continue;
   let px=14+Math.max(0,x-left),py=15+Math.max(0,y-top);
   while(placed.some(w=>Math.abs(w.x-px)<162&&Math.abs(w.y-py)<248))px+=166;
   const v=create(k,px,py);placed.push(v);locations.push({v,x,y});
   if(Number.isFinite(m.temp))v.t=clamp(m.temp,-100,1200);
   for(const [s,g] of Object.entries(m)){
    if(!(g>0&&mw(s)>0)||s.length>60||!/^[-+a-zA-Z0-9()[\].]+$/.test(s))continue;
    add(v,s,g*1000/mw(s));if(s.endsWith('[l]'))v.ml+=g/(+db.species[s]?.[3]||1)
   }
   v.ml=Math.min(v.cap,v.ml);slots++
  }
  for(const [key,x,y] of rows){
   if(!['chemistry/electric-heater','chemistry/bunsen-burner'].includes(key))continue;
   const closest=locations.filter(w=>Math.abs(w.x-x)<95&&w.y<=y).sort((a,b)=>Math.hypot(a.x-x,a.y-y)-Math.hypot(b.x-x,b.y-y))[0];
   if(closest)closest.v.heater=key.includes('bunsen')?'Bunsen burner':'Hot plate'
  }
  if(!slots)create('beaker/100');
  if(placed.length)zoom=clamp(($('scroll').clientWidth-10)/Math.max(...placed.map(v=>v.x+165)),.55,1);
  state.active=state.v[0].id;
  $('search').value='';$('group').value=state.scene.length?'Scene parts':'Glassware';list();
  log(null,'Partial import · '+slots+' vessels, '+state.scene.length+' reagents. Scripts and wiring require Classic.')
 })
}
function cxc(text){
 const doc=new DOMParser().parseFromString(text,'application/xml');
 if(!doc.querySelector('document')||doc.querySelector('parsererror'))throw Error('Invalid CXC document.');
 const rows=[];
 for(const p of doc.querySelectorAll('part[class]')){
  const key=p.getAttribute('class'),m={};
  if(!Object.hasOwn(db.parts,key)&&!Object.hasOwn(names,short(key))&&!key.startsWith('chemistry/indicator/solution/'))continue;
  for(const e of p.querySelectorAll('part[role="contents"] > p[key="reactants"] > v')){
   const s=e.querySelector('[key="formula"]')?.textContent,n=+e.querySelector('[key="mass"]')?.textContent;
   if(s&&!s.endsWith('[g]')&&Number.isFinite(n))m[s]=n
  }
  const [x,y]=(p.querySelector(':scope > p[key=pos]')?.textContent||'').replace(/[()]/g,'').split(',').map(Number);rows.push([key,clamp(x||0,0,5000),clamp(y||0,0,5000),m])
 }
 if(!rows.length)throw Error('No supported parts in this scene.');
 loadScene('Imported CXC',rows);state.pages=pages(doc);state.lesson='';render()
}
function validate(s){
 if(!s||!Array.isArray(s.v)||s.v.length>80||!Number.isFinite(s.time)||!Array.isArray(s.scene)||!s.scene.every(k=>Object.hasOwn(db.parts,k)||Object.hasOwn(db.ind,k))||!Array.isArray(s.log)||typeof s.title!=='string')throw Error('Invalid lab file.');
 const ids=new Set();
 for(const v of s.v){
  if(!/^V\d{1,5}$/.test(v.id)||ids.has(v.id)||!Object.hasOwn(names,v.k)||![v.x,v.y,v.ml,v.t,v.power,v.fizz].every(n=>Number.isFinite(n)&&Math.abs(n)<50000)||v.ml<0||v.ml>capacity(v.k)+.001||![0,1,2,3].includes(v.heat)||v.ind&&!Object.hasOwn(db.ind,v.ind)||typeof v.link!=='undefined'&&typeof v.link!=='string'||v.link&&(!/^V\d+$/.test(v.link)||!['Cell','Gas','Condenser'].includes(v.mode))||Object.entries(v.m).some(([k,n])=>!/^[-+a-zA-Z0-9()[\].]{1,60}$/.test(k)||!(n>0&&Number.isFinite(n))))throw Error('Invalid vessel.');
  v.cap=capacity(v.k);ids.add(v.id);v.samples=(Array.isArray(v.samples)?v.samples:[]).filter(row=>Array.isArray(row)&&row.length===6&&row.every(n=>n===null||Number.isFinite(n))).slice(-1200)
 }
 if(!ids.has(s.active))s.active=s.v[0]?.id||'';
 return s
}
function download(name,data,type){
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([data],{type}));a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),3000)
}
$('drip').onclick=()=>{
 const v=current(),d=entry(v.lastPour)||state.v.find(w=>w!==v);if(!d)return msg('Add a receiving vessel first.');
 modal('Add drops from '+v.id,'<label>Receiver<select id="receiver">'+state.v.filter(w=>w!==v).map(w=>'<option value="'+w.id+'">'+esc(label(w))+'</option>').join('')+'</select></label><button id="drop005">0.05 mL</button> <button id="drop1">1 mL</button><p id="reading"></p>');
 $('receiver').value=d.id;
 for(const [id,n] of [['drop005',.05],['drop1',1]])$(id).onclick=()=>{
  const src=current(),dest=entry($('receiver').value);
  if(src.ml+1e-7<n||dest.ml+n>dest.cap+1e-7){$('reading').textContent='No room or insufficient liquid.';return}
  change(()=>{pour(src,dest,n);src.lastPour=dest.id;log(src,'Dispensed '+n+' mL → '+dest.id);if(!paused)react(dest);sample(dest);$('reading').textContent=dest.id+' · '+fmt(dest.ml)+' mL · pH '+fmt(ph(dest))+' · '+fmt(src.ml)+' mL remaining'})
 }
};
$('lessonText').onclick=()=>{
 modal('Windows lesson','<p>Original directions may refer to equipment or controls only available in Classic.</p><button id="readSteps">Read instructions'+(state.lesson?' from the Windows ZIP (24 MB)':'')+'</button><div id="steps"></div>');
 $('readSteps').onclick=async()=>{
  const out=$('steps');out.textContent='Reading lesson…';
  try{const steps=state.lesson?await readLesson(state.lesson):state.pages;
  out.innerHTML=steps.length?'<ol>'+steps.map(s=>'<li>'+esc(s)+'</li>').join('')+'</ol>':'This scene has no embedded instructions.'}
  catch{out.textContent='Could not load this lesson. Open Classic to use its Windows controls.'}
 }
};
$('particles').onclick=()=>{
 const v=current(),items=Object.entries(v.m).filter(([k])=>k!==W);
 if(!items.length&&v.m[W])items.push([W,v.m[W]]);
 const total=items.reduce((n,[,a])=>n+a,0);
 let dots='',legend='',i=0;
 for(const [s,n] of items){
  const ink=['#4877b0','#ad5c37','#7353ac','#207c68','#ac4179','#6a7f2c'][i++%6];
  legend+='<div class="item"><b style="color:'+ink+'">'+esc(s)+'</b>'+fmt(n)+' mmol</div>';
  for(let j=0;j<Math.max(1,Math.round(55*n/total));j++){
   const x=10+Math.random()*380,y=s.endsWith('[s]')?184+Math.random()*9:s.endsWith('[g]')?10+Math.random()*25:50+Math.random()*120;
   dots+='<circle fill="'+ink+'" cx="'+x+'" cy="'+y+'" r="5">'+(s.endsWith('[s]')?'':'<animateTransform attributeName="transform" type="translate" values="0 0;8 -7;-6 8;0 0" dur="'+(1+Math.random()*4)+'s" repeatCount="indefinite"/>')+'</circle>'
  }
 }
 modal('Particle view · '+v.id,'<svg viewBox="0 0 400 205" style="background:#f1f4fb;width:100%">'+dots+'</svg>'+legend+'<small>Schematic relative amounts. Solvent water is hidden in mixtures. Small traces get one dot.</small>')
};
$('open').onclick=()=>$('file').click();
$('file').onchange=async()=>{
 const f=$('file').files[0];$('file').value='';if(!f)return;
 try{
  if(f.size>12000000)throw Error('Lab file exceeds 12 MB.');
  const text=await f.text();
  if(/\.cxc$/i.test(f.name))cxc(text);
  else {const s=validate(JSON.parse(text));change(()=>{state=s;seq=Math.max(0,...s.v.map(v=>+v.id.slice(1)));list();msg('Lab opened')})}
 }catch(e){msg('Could not open file. '+e.message)}
};
$('save').onclick=()=>download('Rabbit-Lab.json',JSON.stringify(state),'application/json');
$('csv').onclick=()=>download(current().id+'.csv',['seconds,pH,degC,mL,g,gas_mL',...current().samples.map(x=>x.join(','))].join('\n'),'text/csv');
$('notes').onclick=()=>{modal('Lab notebook','<button id="export">Save notes</button>'+state.log.map(x=>'<p>'+esc(x)+'</p>').join(''));$('export').onclick=()=>download('Notebook.txt',state.log.slice().reverse().join('\n'),'text/plain')};
$('examples').onclick=async()=>{
 modal('Experiments',['Copper precipitation','Titration','Gas collection','Distillation','Galvanic cell','Blank lab'].map(x=>'<button class="wide">'+x+'</button>').join('')+'<h3>Windows scenes · partial import</h3><p>Imports supported vessels, initial contents and a reagent shelf. Positions are adjusted to avoid overlap. Scripts, wiring and some equipment are omitted. Lesson text can be loaded separately. Use Classic for the original lessons.</p><div id="scenes">Reading scenes…</div>');
 for(const b of $('body').querySelectorAll('.wide'))b.onclick=()=>{$('dialog').close();savePoint();start(b.textContent)};
 try{scenes??=await fetch('./native/scenes.json').then(r=>r.json());if(!$('scenes'))return;
 $('scenes').innerHTML='<select id="lesson" aria-label="Windows scene">'+Object.keys(scenes).map(x=>'<option>'+esc(x)+'</option>').join('')+'</select><button id="import">Import scene</button>';
 $('import').onclick=()=>{const n=$('lesson').value;$('dialog').close();loadScene(n,scenes[n])}
 }catch{if($('scenes'))$('scenes').textContent='Scene library unavailable.'}
};
$('info').onclick=()=>modal('Using the web laboratory',`<p>Choose a vessel from Parts, or drag one onto the bench. Select a chemical, set its amount and press Add. Dragging a reagent onto a vessel doses it directly.</p><p>Drag a vessel over another to pour. Properties lets you filter, heat, measure and connect apparatus. Readings are sampled during simulation. Save stores a JSON experiment on your device. Open also accepts supported Windows CXC contents.</p><p>This is an approximate teaching model. Selected reactions are instantaneous. Volumes are additive, solids use mmol, and pH estimates cover a limited set of buffers. Gas totals represent evolved gas before venting. Boiling and condensation model water only. The cell is an ideal zinc–copper voltage model.</p><p>For the Windows lessons, original instruments and reaction behavior, use <a href="./classic.html">Classic</a>. Do not use simulated results to plan real experiments.</p>`);
$('new').onclick=()=>{savePoint();start('Blank lab');$('group').value='Glassware';$('search').value='';list();showPanel('library')};
$('undo').onclick=()=>restore(undo,redo);$('redo').onclick=()=>restore(redo,undo);
$('search').oninput=list;$('group').onchange=()=>{$('search').value='';list()};
$('active').onchange=()=>{state.active=$('active').value;render();$(state.active)?.scrollIntoView({block:'nearest'})};
$('add').onclick=()=>apply(choice,current(),true);
$('pour').onclick=()=>connect();$('link').onclick=()=>connect('Gas');
$('probe').onchange=()=>current()&&graph(current());
$('heat').onchange=()=>change(()=>{current().heat=$('heat').selectedIndex;log(current(),$('heat').value)});
$('power').oninput=()=>{current().power=+$('power').value};
$('empty').onclick=()=>change(()=>{const v=current();Object.assign(v,{m:{},ml:0,t:22,ind:'',heat:0,fizz:0});log(v,'Emptied')});
$('delete').onclick=()=>change(()=>{const v=current();state.v=state.v.filter(w=>w!==v);for(const w of state.v)if(w.link===v.id)w.link='';state.active=state.v[0]?.id||'';log(v,'Removed')});
$('pause').onclick=()=>{paused=!paused;$('pause').textContent=paused?'▶ Run':'Ⅱ Pause';if(!paused)state.v.forEach(react)};
function showPanel(id){closePanels();$(id).classList.add('open')}
for(const [btn,id] of [['partsToggle','library'],['inspectToggle','inspector']])$(btn).onclick=()=>$(id).classList.contains('open')?closePanels():showPanel(id);
document.querySelectorAll('.close').forEach(b=>b.onclick=closePanels);
for(const id of ['minus','plus','scale'])$(id).onclick=()=>{zoom=id==='scale'?1:clamp(zoom+(id==='plus'?.1:-.1),.35,2);render()};
$('expand').onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}catch{if(window.parent!==window)parent.postMessage('rabbit:expand',location.origin);else msg('Full screen is unavailable in this browser.')}};
if(params.has('guide')&&parent!==window)$('charts').onclick=e=>{e.preventDefault();parent.postMessage('rabbit:open-charts',location.origin)};
$('classic').href='./classic.html'+location.search;
document.addEventListener('pointerdown',e=>{
 const el=e.target.closest('[data-v],[data-key]');if(!el||e.button!==0||!e.isPrimary)return;
 const v=entry(el.dataset.v);drag={el,v,key:el.dataset.key,x:e.clientX,y:e.clientY,px:v?.x,py:v?.y};el.setPointerCapture(e.pointerId)
});
document.addEventListener('pointermove',e=>{
 if(!drag)return;
 const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
 if(!drag.moving&&Math.hypot(dx,dy)<6)return;
 drag.moving=true;
 if(drag.v){drag.el.style.transform='translate('+dx/zoom+'px,'+dy/zoom+'px)';drag.el.style.zIndex=4;drag.el.style.pointerEvents='none'}
 else msg('Drop on the bench or a vessel · '+drag.el.innerText.split('\n')[0])
});
let suppress=false;
document.addEventListener('click',e=>{if(suppress&&e.target.closest('[data-v],[data-key]')){e.stopPropagation();e.preventDefault();suppress=false}},true);
document.addEventListener('pointercancel',()=>{drag=null;render()});
document.addEventListener('pointerup',e=>{
 if(!drag)return;
 const d=drag;drag=null;if(!d.moving)return;
 suppress=true;setTimeout(()=>suppress=false,120);
 const target=document.elementFromPoint(e.clientX,e.clientY),v=entry(target?.closest('[data-v]')?.dataset.v);
 if(!target?.closest('#bench')){render();return}
 const r=$('bench').getBoundingClientRect();
 if(d.v){
  state.active=d.v.id;
  if(v&&v!==d.v){render();connect('Pour',v)}
  else change(()=>{d.v.x=Math.max(0,d.px+(e.clientX-d.x)/zoom);d.v.y=Math.max(0,d.py+(e.clientY-d.y)/zoom)})
 }else apply(d.key,v,true,{x:Math.max(0,(e.clientX-r.left)/zoom-76),y:Math.max(0,(e.clientY-r.top)/zoom-115)})
});
document.addEventListener('keydown',e=>{
 if($('dialog').open||e.target.matches('input,select'))return;
 if(e.key==='Escape')closePanels();
 if(e.ctrlKey||e.metaKey){const id={z:'undo',y:'redo',s:'save',o:'open'}[e.key];if(id){e.preventDefault();$(id).click()}}
});
zoom=clamp(($('scroll').clientWidth-8)/510,.55,1);pick(water);start('Copper precipitation');
if(params.get('scene')==='stockroom'){$('group').value='Stockroom · 33';list();showPanel('library')}
setInterval(()=>{if(!paused&&!$('dialog').open&&!drag&&!document.hidden)tick(.25*parseInt($('speed').value))},250)
