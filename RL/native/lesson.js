// Only fetch the existing Windows archive on an explicit request for original lesson text.
// Read a single CXC entry as inert XML. Executable files are never loaded as code.
let cached;
async function fetchArchive(){
 const res=await fetch('/downloads/Rabbit-Chemistry-Windows.zip');
 if(!res.ok)throw Error('Download unavailable');
 const data=new DataView(await res.arrayBuffer()),u16=i=>data.getUint16(i,true),u32=i=>data.getUint32(i,true);
 const end=data.byteLength-22;
 if(u32(end)!==0x06054b50)throw Error('Invalid archive');
 const index=new Map();
 let cursor=u32(end+16);
 for(let i=0;i<u16(end+10);i++){
  if(u32(cursor)!==0x02014b50)throw Error('Bad directory');
  const n=u16(cursor+28),file=new TextDecoder().decode(new Uint8Array(data.buffer,cursor+46,n));
  if(file.endsWith('.cxc')){
   const at=u32(cursor+42),offset=at+30+u16(at+26)+u16(at+28);
   index.set(file.split('/').slice(3).join(' / ').slice(0,-4),[offset,u32(cursor+20),u16(cursor+10)])
  }
  cursor+=46+n+u16(cursor+30)+u16(cursor+32)
 }
 return {index,data}
}
export async function readLesson(name){
 cached??=fetchArchive().catch(e=>{cached=null;throw e});
 const {index,data}=await cached;
 if(!index.has(name))return [];
 const [offset,length,method]=index.get(name);
 const stream=new Blob([data.buffer.slice(offset,offset+length)]).stream();
 const xml=await new Response(method===8?stream.pipeThrough(new DecompressionStream('deflate-raw')):stream).text();
 return pages(new DOMParser().parseFromString(xml,'application/xml'))
}
export function pages(doc){
 return Array.from(doc.querySelectorAll('part[class="presentation/instructions"] > p[key="page-content"] > v'),v=>{
  const plain=v.textContent.replace(/<[^>]*>/g,' ').replace(/\s+/g,' ').trim();
  return plain.replace(/&amp;/g,'&').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&nbsp;/g,' ')
 }).filter(Boolean)
}
