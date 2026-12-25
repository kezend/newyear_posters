// Loaded inside the camera worker only after permission is granted.
// Same compressed models as the single-file edition, now fetched independently.
import {ZSTDDecoder} from '../vision/zstddec.module.js';

const poseIndices=[[2956768,17,1,256],[2956652,96,1,24],[2955944,65,2,65536],[2955676,256,1,16],[2953660,25,2,65536],[2953264,384,1,64],[2952392,145,2,65536],[2951516,864,1,24],[2949756,25,2,65536],[2948880,864,1,144],[2947380,145,2,65536],[2946504,864,1,24],[2944912,41,2,65536],[2943460,1440,1,144],[2942056,241,2,65536],[2939644,2400,1,40],[2937496,41,2,65536],[2935084,2400,1,240],[2933752,241,2,65536],[2931340,2400,1,40],[2930012,97,2,65536],[2929040,960,1,40],[2926992,81,2,65536],[2922180,4800,1,240],[2920452,481,2,65536],[2910840,9600,1,80],[2909156,81,2,65536],[2889944,9600,2,480],[2887824,481,2,65536],[2878212,9600,1,80],[2876528,81,2,65536],[2857316,9600,2,480],[2855488,481,2,65536],[2845876,9600,1,80],[2843760,113,2,65536],[2816868,13440,2,480],[2814744,673,2,65536],[2795916,18816,1,112],[2793816,113,2,65536],[2756172,18816,2,672],[2753976,673,2,65536],[2735148,18816,1,112],[2733388,113,2,65536],[2695744,18816,2,672],[2693400,673,2,65536],[2674572,18816,1,112],[2672652,193,2,65536],[2667264,5376,1,112],[2665188,193,2,65536],[2600664,32256,2,672],[2597592,1153,2,65536],[2542284,55296,1,192],[2540364,193,2,65536],[2429760,55295,2,1152],[2426496,1153,2,65536],[2371188,55296,1,192],[2369068,193,2,65536],[2258464,55296,2,1152],[2255200,1153,2,65536],[2199892,55296,1,192],[2197772,193,2,65536],[2087168,55296,2,1152],[2083704,1153,2,65536],[2028396,55296,1,192],[2025840,193,2,65536],[1915236,55296,2,1152],[1913648,193,2,65536],[1904420,9216,1,192],[1902744,193,2,65536],[1893516,9216,1,192],[1892152,97,2,65536],[1887532,4608,1,192],[1885244,97,2,65536],[1882928,2304,1,96],[1881764,97,2,65536],[1879448,2304,1,96]];
const decoder=new ZSTDDecoder();
const initialized=decoder.init();
export async function unpackAsset(url,kind,signal){
  const response=await fetch(url,{signal});
  if(!response.ok)throw new Error('Cannot load '+kind+' ('+response.status+')');
  const buffer=await response.arrayBuffer();
  await initialized;
  const bytes=decoder.decode(new Uint8Array(buffer));
  if(kind==='wasm')return bytes;
  return restore(bytes,kind==='pose'?poseIndices:[]);
}

// Unpack block-quantized weights to the float16 tensors expected by MediaPipe.
function restore(bytes,ops=[]){
 const data=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
 const u32=offset=>data.getUint32(offset,true),u16=offset=>data.getUint16(offset,true);
 const tensors=u32(0),size=u32(4),scl=u32(8),samples=u32(12),start=16+tensors*12;
 const raw=new Uint8Array(bytes.subarray(start,start+size));
 const weights=new DataView(raw.buffer);
 // Restore delta-encoded sparse column indices without changing their values.
 for(const [offset,count,width,mod] of ops){
   let value=0;
   if(width===1){
     for(let j=offset;j<offset+count;j++)raw[j]=value=(value+raw[j])%mod;
   }else{
     for(let j=offset;j<offset+count*2;j+=2){
        value=(value+weights.getUint16(j,true))%mod;
        weights.setUint16(j,value,true);
     }
   }
 }
 let s=start+size,q=s+scl,esc=q+samples;
 const f32=new Float32Array(1),u=new Uint32Array(f32.buffer);
 function half(n){
   if(n<0.00006103515625)return n*16777216;
   f32[0]=n;
   const b=u[0];
   return (b-0x38000000+4095+((b>>>13)&1))>>>13;
 }
 for(let i=0;i<tensors;i++){
   const p=16+i*12,offset=u32(p),n=u32(p+4),step=u16(p+8),stride=u16(p+10);
   let pos=offset;
   const limit=offset+n*2;
   for(let j=0;j<n;j+=step){
     const bits=u16(s);s+=2;
     const exp=bits>>10,m=bits&1023;
     const scale=exp?(1024+m)*2**(exp-25):m/16777216;
     for(let k=0;k<Math.min(step,n-j);k++){
       const v=bytes[q++];
       let a;
       if(v===128){a=u16(esc);esc+=2}
       else a=v>127?32768|half((256-v)*scale):half(v*scale);
       weights.setUint16(pos,a,true);pos+=stride*2;
       if(pos>=limit)pos-=n*2-2;
     }
   }
 }
 if(s!==start+size+scl||q!==s+samples||esc!==bytes.length)throw Error("Incomplete task");
 return raw;
}
