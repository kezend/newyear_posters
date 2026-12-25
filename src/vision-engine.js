import {unpackAsset} from './vision-assets.js';
// Only the methods selected by the visitor need their model files.
// The module can also run on the main thread in browsers without OffscreenCanvas.
export class Landmarks {
  constructor() {
    this.abort=new AbortController();
    this.models={}; this.last={hand:-1000,face:-1000,pose:-1000};
    this.frame=0;this.dead=false;
  }
  async load(files,methods,report) {
    const lib=await import(files.library);
    const wasm=await lib.FilesetResolver.forVisionTasks(files.root);
    if(this.dead)return;
    const ids=Object.keys(methods).filter(id=>methods[id]);
    const {signal}=this.abort;
    if(ids.length)report(ids[0]);
    const [binary,...models]=await Promise.all([
      unpackAsset(wasm.wasmBinaryPath+'.zst','wasm',signal),
      ...ids.map(id=>unpackAsset(files[id],id,signal))
    ]);
    if(this.dead)return;
    this.runtime=URL.createObjectURL(new Blob([binary],{type:'application/wasm'}));
    wasm.wasmBinaryPath=this.runtime;
    const params={
      hand:[lib.HandLandmarker,{numHands:2,minHandDetectionConfidence:.53,minHandPresenceConfidence:.48,minTrackingConfidence:.46}],
      face:[lib.FaceLandmarker,{numFaces:1,outputFacialTransformationMatrixes:true,outputFaceBlendshapes:false,minFaceDetectionConfidence:.48,minFacePresenceConfidence:.45,minTrackingConfidence:.46}],
      pose:[lib.PoseLandmarker,{numPoses:1,outputSegmentationMasks:false,minPoseDetectionConfidence:.5,minTrackingConfidence:.46}]
    };
    for(const [index,id] of ids.entries()){
      if(this.dead)return;
      if(index)report(id);
      const [Ctor,settings]=params[id];
      const model=await Ctor.createFromOptions(wasm,{
        runningMode:'VIDEO',baseOptions:{modelAssetBuffer:models[index],delegate:'CPU'},...settings
      });
      if(this.dead){model.close();return}
      this.models[id]=model;
    }
  }
  read(frame,ms){
    const out={};
    for(const id of Object.keys(this.models)){
      const interval=id==='hand'?32:id==='face'?30:105;
      if(ms-this.last[id]<interval)continue;
      this.last[id]=ms;
      const result=this.models[id].detectForVideo(frame,ms);
      if(id==='hand')out.hands=result.landmarks;
      if(id==='face') {
        const f=result.faceLandmarks?.[0];
        const compact={};
        if(f)for(const k of [1,10,152,33,133,362,263,159,145,386,374,468,469,470,471,472,473,474,475,476,477])compact[k]=f[k];
        if(f)compact.matrix=result.facialTransformationMatrixes?.[0]?.data;
        out.face=f?compact:null;
      }
      if(id==='pose') {
        const p=result.landmarks?.[0];
        out.shoulders=p?[p[11],p[12]]:null;
        result.close?.();
      }
    }
    return out;
  }
  close(){
    this.dead=true;this.abort.abort();
    if(this.runtime)URL.revokeObjectURL(this.runtime);
    Object.values(this.models).forEach(m=>m.close());
    this.models={};
  }
}
