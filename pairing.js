export async function pack(value) {
 const bytes=new TextEncoder().encode(JSON.stringify(value));
 const compressed=await new Response(new Blob([bytes]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer();
 return btoa(Array.from(new Uint8Array(compressed),b=>String.fromCharCode(b)).join('')).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
}
export async function unpack(value) {
 const s=value.trim().replaceAll('-','+').replaceAll('_','/');
 const bytes=Uint8Array.from(atob(s),c=>c.charCodeAt(0));
 const result=await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).text();
 return JSON.parse(result);
}
export function gathered(pc) {
 if(pc.iceGatheringState==='complete') return Promise.resolve();
 return new Promise((resolve,reject)=>{
 const timer=setTimeout(()=>{pc.removeEventListener('icegatheringstatechange',check);reject(Error('ICE gathering timed out'));},20000);
 function check(){if(pc.iceGatheringState==='complete'){clearTimeout(timer);pc.removeEventListener('icegatheringstatechange',check);resolve();}}
 pc.addEventListener('icegatheringstatechange',check);check();
 });
}
