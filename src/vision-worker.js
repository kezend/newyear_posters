// Classic worker: the WebAssembly loader uses importScripts().
let engine;
self.onmessage=async e=>{
  const m=e.data;
  try{
    if(m.type==='init'){
      const {Landmarks}=await import(m.files.engine);
      engine=new Landmarks();
      await engine.load(m.files,m.methods,id=>postMessage({type:'part',id}));
      postMessage({type:'ready'});
    }
    if(m.type==='frame'){
      const result=engine.read(m.frame,m.ms);
      postMessage({type:'result',result});
    }
  }catch(err){
    postMessage({type:'error',message:err.message||'Не удалось запустить анализ кадра.'});
  }finally{
    if(m.frame)m.frame.close();
  }
};
