// Banque de mesure indépendante du profil moteur. Les deux représentations
// HTTP (gzip brut ou décompression automatique) doivent donner le même JSON.
import {validBank} from './gait-analysis.js';

const protocol='10d7c225608e81b50020d2f86c03850b998f9a8dede6bce57324700c8bcecdbe';
const digest='d15aa1c040a0f3bf3b7f8864494e1c01d73366d3d025aeb4dc8ae880cfebc66d';
const size=7077088;

export async function humanBank(axes,request=()=>fetch('./cmu-validation.json.gz')){
 try{
  const response=await request();
  if(!response.ok)return null;
  let bytes=new Uint8Array(await response.arrayBuffer());
  if(bytes[0]===0x1f&&bytes[1]===0x8b){
   const stream=new Response(bytes).body.pipeThrough(new DecompressionStream('gzip'));
   bytes=new Uint8Array(await new Response(stream).arrayBuffer());
  }
  if(bytes.length!==size)return null;
  // Web Crypto est disponible sur localhost, en HTTPS et dans les
  // navigateurs autorisant les contextes sûrs pour le document autonome.
  if(globalThis.crypto?.subtle){
   const hash=await crypto.subtle.digest('SHA-256',bytes);
   const hex=Array.from(new Uint8Array(hash),x=>x.toString(16).padStart(2,'0')).join('');
   if(hex!==digest)return null;
  }
  const bank=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
  return bank.protocolSHA256===protocol&&validBank(bank,axes)?bank:null;
 }catch{return null}
}
