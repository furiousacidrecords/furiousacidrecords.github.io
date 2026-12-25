// Amounts in mmol, volume in mL, heat in J. Educational approximations, open vessels.
export const W='H2O[l]', H='H+[aq]', OH='OH-[aq]', ice='H2O[s]';
const weights={H:1.008,He:4,Li:6.94,B:10.81,C:12.011,N:14.007,O:15.999,F:19,Na:22.99,Mg:24.305,Al:26.982,Si:28.085,P:30.974,S:32.06,Cl:35.45,Ar:39.9,K:39.098,Ca:40.078,Ti:47.87,Cr:52,Mn:54.94,Fe:55.845,Co:58.93,Ni:58.69,Cu:63.546,Zn:65.38,Br:79.904,Ag:107.868,Sn:118.71,I:126.9,Ba:137.33,Pt:195.08,Au:196.97,Hg:200.59,Pb:207.2,Sr:87.62,Be:9.01,Cd:112.41};
export function mw(s){
 const stack=[0];
 for(const [,atom,n] of s.split('[')[0].matchAll(/([A-Z][a-z]?|[()])(\d*)/g)){
  if(atom==='('){stack.push(0);continue}
  const mass=atom===')'?stack.pop():weights[atom];
  stack[stack.length-1]+=mass*(+n||1)
 }
 return stack[0]
}
const charge=s=>(s.match(/[+-]/g)||[]).length;
export function add(v,k,n){if(!Number.isFinite(n))return;v.m[k]=(v.m[k]||0)+n;if(v.m[k]<1e-9)delete v.m[k]}
export const clamp=(x,l,h)=>Math.max(l,Math.min(h,x));
export const gas=v=>Object.keys(v.m).filter(k=>k.endsWith('[g]')).reduce((n,k)=>n+v.m[k]*.082057*(v.t+273.15),0);
export const mass=v=>Object.keys(v.m).reduce((n,k)=>n+(mw(k)*v.m[k]/1000||0),0);
export function ph(v){
 if(!v.ml||!v.m[W])return null;
 const m=v.m;
 let d=(m[H]||0)-(m[OH]||0);
 const buffers=[['Cu++[aq]','CuOH+[aq]',8],['Zn++[aq]','ZnOH+[aq]',9],['Fe+++[aq]','FeOH++[aq]',2.2],['Al+++[aq]','AlOH++[aq]',5],['CH3COOH[aq]','CH3COO-[aq]',4.76],['NH4+[aq]','NH3[aq]',9.25],['HSO4-[aq]','SO4--[aq]',1.99],['HCO3-[aq]','CO3--[aq]',10.33],['H3PO4[aq]','H2PO4-[aq]',2.15],['H2PO4-[aq]','HPO4--[aq]',7.2],['HPO4--[aq]','PO4---[aq]',12.35]];
 const relevant=buffers.filter(([a,b])=>m[a]||m[b]);
 let lo=-2,hi=16;
 for(let i=0;i<48;i++){
  let p=(hi+lo)/2,delta=d+v.ml*(10**(p-14)-10**(-p));
  for(const [a,b,pk] of relevant)delta+=((m[a]||0)*10**(p-pk)-(m[b]||0))/(1+10**(p-pk));
  if(delta>0)hi=p;else lo=p
 }
 return (lo+hi)/2
}
const terms=s=>s.split(/(?<=\])\+/).map(t=>{let [,n,k]=t.match(/^(\d*\.?\d*)(.*)$/);return [k,+n||1]});
const parse=eq=>eq.split('=').map(terms);
export function engine(db,report){
 const salts=[],simple=[];
 for(const [key,data] of Object.entries(db.species)){
  if(key.endsWith('[su]'))db.species[key.replace('[su]','[s]')]??=data
 }
 for(const r of db.rules){
  const [a,b]=parse(r.equation);
  if(r.type==='saltsolution')salts.push({a,b,r});
  if(r.type==='simple'&&+r.speed>0&&!r.outcome&&!r.catalyst&&!r.gas&&!r.max_water&&!r.nospectators&&!r.r21_min&&(!r.control?.includes('F')||+r.min_t>=100)&&a.every(([s])=>s.endsWith(']')))simple.push({a,b,r})
 }
 const fast=['H+[aq]+OH-[aq]=H2O[l]','H+[aq]+CO3--[aq]=HCO3-[aq]','H+[aq]+HCO3-[aq]=CO2[g]+H2O[l]','HSO4-[aq]+OH-[aq]=SO4--[aq]+H2O[l]','CH3COOH[aq]+OH-[aq]=CH3COO-[aq]+H2O[l]','H+[aq]+NH3[aq]=NH4+[aq]','H+[aq]+CH3COO-[aq]=CH3COOH[aq]','OH-[aq]+NH4+[aq]=NH3[aq]+H2O[l]','H3PO4[aq]+OH-[aq]=H2PO4-[aq]+H2O[l]','H2PO4-[aq]+OH-[aq]=HPO4--[aq]+H2O[l]','HPO4--[aq]+OH-[aq]=PO4---[aq]+H2O[l]'];
 for(const x of ['Ca','Mg','Zn','Cu','Fe','Ba']){
  fast.push(x+'CO3[s]+2H+[aq]='+x+'++[aq]+CO2[g]+H2O[l]',x+'O[s]+2H+[aq]='+x+'++[aq]+H2O[l]',x+'(OH)2[s]+2H+[aq]='+x+'++[aq]+2H2O[l]')
 }
 for(const x of ['Mg','Zn','Fe']){
  fast.push(x+'[s]+2H+[aq]='+x+'++[aq]+H2[g]',x+'[s]+Cu++[aq]='+x+'++[aq]+Cu[s]')
 }
 fast.push('Cu[s]+2Ag+[aq]=Cu++[aq]+2Ag[s]','2H+[aq]+O--[aq]=H2O[l]','NaHCO3[s]+H+[aq]=Na+[aq]+H2O[l]+CO2[g]');
 const quick=fast.map(parse);
 function run(v,a,b,limit=Infinity){
  let n=Math.min(limit,...a.map(([k,c])=>(v.m[k]||0)/c));
  if(!(n>1e-8&&Number.isFinite(n)))return false;
  const enthalpy=side=>side.reduce((h,[k,c])=>h+c*(k===H?0:parseFloat(db.species[k]?.[2])),0);
  let q=n*(enthalpy(a)-enthalpy(b));
  if(Number.isFinite(q))v.t+=clamp(q/(4.18*v.ml+12),-60,60);
  a.forEach(([k,c])=>add(v,k,-n*c));
  b.forEach(([k,c])=>{add(v,k,n*c);if(k.endsWith('[g]'))v.fizz=3});
  const fmt=side=>side.map(([k,c])=>(c===1?'':c)+k).join(' + ');
  report(v,fmt(a)+' → '+fmt(b));return true
 }
 function react(v){
  const wet=v.ml>0&&v.m[W];
  if(wet)for(const {a,b,r} of salts){
   if(!v.m[a[0][0]]||r.solubility)continue;
   let max=Infinity;
   if(r.solubilities){
    const table=r.solubilities.split(/\s+/).map(s=>s.split(':').map(Number)).filter(([t,x])=>x>=0&&x<=1);
    const entry=table.sort((x,y)=>Math.abs(x[0]-v.t)-Math.abs(y[0]-v.t))[0];
    if(entry)max=entry[1]/Math.max(.01,1-entry[1])*v.ml*1000/mw(a[0][0])-Math.min(...b.map(([k,c])=>(v.m[k]||0)/c))
   }
   run(v,a,b,max)
  }
  for(let pass=0;pass<3;pass++){
   let changed=false;
   for(const [a,b] of quick)if(run(v,a,b))changed=true;
   if(!changed)break
  }
  if(wet)for(const {a,b,r} of salts){
   if(!r.solubility)continue;
   if(v.m[a[0][0]]&&!v.m[H]&&!v.m[OH]){
    let low=0,high=v.m[a[0][0]];
    for(let i=0;i<40;i++){
     const n=(low+high)/2,q=b.reduce((p,[k,c])=>p*(((v.m[k]||0)+n*c)/v.ml)**c,1);
     if(q<+r.solubility)low=n;else high=n
    }
    run(v,a,b,low)
   }
   if(!b.every(([s])=>v.m[s]))continue;
   const product=n=>b.reduce((q,[k,c])=>q*Math.max(0,(v.m[k]-n*c)/v.ml)**c,1);
   if(product(0)<=+r.solubility*1.00001)continue;
   let l=0,h=Math.min(...b.map(([k,c])=>v.m[k]/c));
   for(let i=0;i<40;i++){let mid=(l+h)/2;if(product(mid)>+r.solubility)l=mid;else h=mid}
   run(v,b,a,l)
  }
  for(const {a,b,r} of simple){
   if(!a.every(([k])=>v.m[k])||v.t<+r.min_t||v.t>+r.max_t||ph(v)<+r.min_ph||ph(v)>+r.max_ph)continue;
   run(v,a,b)
  }
 }
 function dose(v,key,amount,M){
  const [name,,group,list]=db.parts[key],s=list[0];
  const liquid=/\/(solution|liquid)\//.test(key);
  if(key.endsWith('/gunpowder'))throw Error('Mixture available in Classic only.');
  if(liquid){
   if(v.ml+amount>v.cap+1e-7)throw Error('Not enough space. Reduce the volume.');
   v.t=(v.t*(v.ml+3)+22*amount)/(v.ml+3+amount);v.ml+=amount;
   if(s.endsWith('[l]')){add(v,s,amount*1000*(+db.species[s]?.[3]||1)/mw(s));return}
   add(v,W,amount*1000/mw(W));
  }
  let n=amount*(liquid?M:1);
  if(key.endsWith('/ch3cooh'))add(v,'CH3COOH[aq]',n);
  else if(list.length===2&&charge(s)&&charge(list[1])){
   const a=charge(s),b=charge(list[1]),g=a===b?a:1;
   add(v,s,n*b/g);add(v,list[1],n*a/g)
  }else add(v,s,n)
 }
 function pour(v,d,ml,filter=false){
  if(v===d||!(ml>0)||ml>v.ml+1e-7||ml+d.ml>d.cap+1e-7)throw Error('Check source volume and available space.');
  d.t=(d.t*d.ml+v.t*ml)/(d.ml+ml);
  const f=ml/v.ml;
  for(const [k,n] of Object.entries(v.m)){
   if(k.endsWith('[g]')||filter&&k.endsWith('[s]'))continue;
   add(d,k,n*f);add(v,k,-n*f)
  }
  if(v.ind)d.ind=v.ind;
  d.ml+=ml;v.ml-=ml;if(v.ml<1e-7){v.ml=0;v.ind=''}
 }
 return {react,dose,pour,run}
}
