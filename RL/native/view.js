import {ph,clamp,gas} from './engine.js';
export const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
export const fmt=x=>x==null?'—':Number(x.toPrecision(4)).toString();
export const names={'beaker/50':'Beaker 50 mL','beaker/100':'Beaker 100 mL','beaker/250':'Beaker 250 mL',flask:'Erlenmeyer flask',rbflask:'Round-bottom flask',testtube:'Test tube',bath:'Bath',evap:'Evaporating dish',measuring_cylinder:'Graduated cylinder',burette:'Burette','volumetric-flask':'Volumetric flask 250 mL','volumetric-flask/100':'Volumetric flask 100 mL','gas-collector':'Gas collector','gas-syringe':'Gas syringe','pipette/5':'Pipette 5 mL','pipette/10':'Pipette 10 mL','pipette/20':'Pipette 20 mL','pipette/25':'Pipette 25 mL','pipette/pasteur':'Pasteur pipette',champagne_flute:'Flute'};
export const capacity=k=>Number(k.split('/')[1])||({bath:500,testtube:20,evap:50,flask:250,rbflask:250,burette:50,'volumetric-flask':250,'pipette/pasteur':10}[k]||100);
export const short=k=>k.replace(/^chemistry\/(vessel\/)?/,'');
export function renderer(db){
 const colors={'Cu(OH)2[s]':'#4aaceb','Fe(OH)3[s]':'#ab5629','AgCl[s]':'#fbfaf2','Cu[s]':'#bc6432','PbI2[s]':'#ffdb1b'};
 const color=k=>colors[k]||db.species[k]?.[1]||'#eff0f3';
 const shapes=Object.fromEntries(Object.entries(db.glass).map(([k,s])=>[short(k),s]));
 shapes['gas-syringe']=[[-18,-90],[-18,65],[-4,65],[-4,85],[4,85],[4,65],[18,65],[18,-90]];
 function glass(v,icon=false){
  const pts=shapes[v.k],xs=pts.map(p=>p[0]),ys=pts.map(p=>p[1]);
  const l=Math.min(...xs),w=Math.max(...xs)-l,t=Math.min(...ys),h=Math.max(...ys)-t,b=t+h;
  const id=icon?'i'+v.k.replace('/',''):v.id;
  const d='M'+pts.join(' L'),items=Object.keys(v.m),solid=items.find(k=>k.endsWith('[s]'));
  let ink=color(items.find(k=>k.endsWith('[aq]')&&db.species[k]?.[1])||items.find(k=>k.endsWith('[l]'))||'H2O[l]');
  if(v.ind&&v.ml){const table=db.ind[v.ind];ink=(table.find(([p])=>p>=ph(v))||table.at(-1))[1]}
  const f=clamp(v.ml/v.cap,0,1);
  const y=b-h*(v.k.includes('flask')?Math.pow(f,.58)*.78:f*.91);
  const size=icon?38:Math.min(163,142*h/w,Math.max(86,h*.77+45));
  const marks=Array.from({length:9},(_,i)=>'<path d="M'+(l+w*.04)+' '+(b-h*.091*(i+1))+'h'+(w*(i%2?.13:.23))+'"/>').join('');
  const flame=v.heat===3?'<path d="M-12 '+(b+18)+'q-4 -10 12 -17q13 12 11 17Z" fill="#47aafa"/><path d="M-25 '+(b+19)+'h50" stroke="#475266" stroke-width="5"/>':v.heat?'<rect x="'+(l-4)+'" y="'+(b+4)+'" width="'+(w+8)+'" height="9" rx="3" fill="'+(v.heat===1?'#6ccbea':'#e8633a')+'"/>':'';
  return `<svg viewBox="${l-6} ${t-6} ${w+12} ${h+14}" height="${size}" xmlns="http://www.w3.org/2000/svg">
  <defs><clipPath id="c${id}"><path d="${d}Z"/></clipPath>
  <linearGradient id="g${id}"><stop stop-color="#7794b5" stop-opacity=".44"/><stop offset=".14" stop-color="#fff" stop-opacity=".65"/><stop offset=".38" stop-color="#c5d8ee" stop-opacity=".08"/><stop offset=".86" stop-color="#dfe9f4" stop-opacity=".25"/><stop offset="1" stop-color="#7394b3" stop-opacity=".58"/></linearGradient></defs>
  ${flame}<g clip-path="url(#c${id})"><path fill="#f3f8ff" d="${d}Z"/>
  ${v.ml?`<rect x="${l}" y="${y}" width="${w}" height="${b-y}" fill="${ink}"/><ellipse cy="${y}" rx="${w/2}" ry="2" fill="${ink}" stroke="#425475" stroke-opacity=".5"/>`:''}
  ${solid?`<path fill="${color(solid)}" stroke="#999" d="M${l} ${b-7}q${w*.35} -8 ${w} -1v10h-${w}Z"/>`:''}
  ${v.fizz>0?Array.from({length:12},(_,i)=>`<circle class="bubble" cx="${w*.29*Math.sin(i*5)}" cy="${b-7}" r="2" fill="white" stroke="#82b3ce" style="animation-delay:-${i*.13}s"/>`).join(''):''}
  <path fill="url(#g${id})" d="${d}Z"/><g stroke="#4a617b" stroke-opacity=".72">${/beaker|cylinder|burette|collector/.test(v.k)?marks:''}</g></g>
  <path d="${d}" stroke="#425874" stroke-width="${icon?4:1.7}" fill="none" stroke-linejoin="round"/>
  <ellipse cy="${t}" rx="${Math.abs(pts[0][0])}" ry="2" fill="#dbeaf680" stroke="#526681"/></svg>`
 }
 function bottle(key){
  const s=db.parts[key]?.[3][0],ink=db.ind[key]?'#ad70cb':color(s);
  return `<svg viewBox="0 0 40 48"><path fill="#edf4fa" stroke="#43607b" d="M14 8h12v6q9 3 9 9v20H5V23q0-6 9-9Z"/><path fill="${ink}" d="M6 22h28v20H6Z"/><rect x="11" y="3" width="18" height="7" fill="${s?.endsWith('[s]')?'#507d98':'#705095'}" rx="2"/><path stroke="white" stroke-width="2" d="M9 22v17"/><rect x="12" y="26" width="20" height="10" fill="white" stroke="#8397a8"/><path stroke="#667689" d="M15 30h14m-14 3h9"/></svg>`
 }
 return {glass,bottle,color}
}
