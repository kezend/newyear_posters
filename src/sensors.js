import {Tracker} from './tracking.js';
import {clamp,wrap} from './math.js';
import {Euler,Quaternion} from 'three';

const fromSite=rel=>new URL(rel,document.baseURI).href;
function sources(){
  return {
    root:fromSite('./vision/'),engine:fromSite('./src/vision-engine.js'),
    worker:fromSite('./src/vision-worker.js'),library:fromSite('./vision/vision.js'),
    hand:fromSite('./vision/hand.zst'),face:fromSite('./vision/face.zst'),pose:fromSite('./vision/pose.zst')
  };
}
const reason=error=>{
  if(!window.isSecureContext||!navigator.mediaDevices?.getUserMedia)
    return 'Камера недоступна в этом окне. Откройте галерею в браузере через HTTPS или на локальном сервере.';
  if(error?.name==='NotAllowedError'||error?.name==='SecurityError')
    return 'Доступ к камере закрыт. Разрешите его в настройках сайта или продолжайте мышью и клавиатурой.';
  if(error?.name==='NotFoundError'||error?.name==='OverconstrainedError')
    return 'Камера не найдена. Подключите её и попробуйте ещё раз.';
  if(error?.name==='NotReadableError'||error?.name==='AbortError')
    return 'Не удалось открыть камеру. Проверьте, свободна ли она, и повторите попытку.';
  return 'Не получилось запустить распознавание. Откройте галерею в отдельном окне браузера и попробуйте ещё раз.';
};
const stop=stream=>stream?.getTracks().forEach(track=>track.stop());
async function getFeed(front){
  if(!navigator.mediaDevices?.getUserMedia)throw new Error('Camera unavailable');
  return navigator.mediaDevices.getUserMedia({audio:false,video:{
    facingMode:{ideal:front?'user':'environment'},width:{ideal:front?960:1600},
    height:{ideal:front?720:900},frameRate:{ideal:30,max:30}
  }});
}
function warning(el,msg=''){el.textContent=msg;el.hidden=!msg}
function waitWorker(worker,files,methods,progress){
  return new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>reject(Error('Model startup timeout')),39000);
    worker.onerror=e=>{e.preventDefault();clearTimeout(timer);reject(Error(e.message))};
    worker.onmessage=e=>{
      const m=e.data;
      if(m.type==='part')progress(m.id);
      if(m.type==='ready'){clearTimeout(timer);resolve()}
      if(m.type==='error'){clearTimeout(timer);reject(Error(m.message))}
    };
    worker.postMessage({type:'init',files,methods});
  });
}
export function initSensors(api){
  const {$,state:s,sensors,c}=api;
  const selfie=$('selfie'),room=$('roomVideo'),cam=$('camera'),ar=$('ar');
  const status=$('tracking').querySelector('span'),start=$('startCamera'),stopCamera=$('stopCamera');
  const caption=start.querySelector('span:last-child');
  let token=0,front=null,rear=null,tracker,worker,engine,starting='',busy=false;
  let lastFrame=-1,lastAt=-1,waitSince=0,whenPaused=false,retrying=false;
  const methodIds=['hands','head','eyes','body'];
  const selection=()=>Object.fromEntries(methodIds.map(id=>[id,$(id).checked]));
  const options=()=>{
    $('dwellLine').hidden=!$('eyes').checked;
    $('sensitivityLine').hidden=!$('eyes').checked&&!$('head').checked;
    const any=methodIds.some(id=>$(id).checked);
    start.disabled=!!starting||!any;
    stopCamera.hidden=!front&&!starting;
    for(const id of methodIds)$(id).disabled=!!starting;
    caption.textContent=starting||(sensors.active?'Применить':'Включить камеру');
    $('monitor').hidden=!front;
    $('tracking').hidden=!sensors.active;
    $('gestures').querySelector('i').hidden=!sensors.active;
    $('gestures').setAttribute('aria-pressed',String(sensors.active));
    $('detected').textContent=starting||'Камера включена';
    $('startRoom').disabled=!!starting;
    $('room').hidden=!!s.realWorld||s.modeTree;
    if(!any)warning($('camMsg'),'Выберите хотя бы один способ управления.');
  };
  for(const id of methodIds)$(id).onchange=()=>{warning($('camMsg'));options()};
  $('sensitivity').oninput=()=>{
    const val=Number($('sensitivity').value);
    $('sensitivityValue').textContent=val+'%';
    $('sensitivity').style.setProperty('--pct',(val-50)/1.3+'%');
  };
  $('sensitivity').oninput();
  function removeEngine(){
    worker?.terminate();worker=null;engine?.close();engine=null;
    tracker?.clear();tracker=null;busy=false;lastAt=lastFrame=-1;
    sensors.active=false;whenPaused=false;
  }
  function dispose(){
    token++;removeEngine();
    stop(front);front=null;selfie.srcObject=null;starting='';retrying=false;
    options();
  }
  function exitRoom(){
    if(!s.realWorld&&!rear&&starting!=='Вид с камеры…')return;
    token++;
    stop(rear);rear=null;room.srcObject=null;room.hidden=true;s.realWorld=false;
    $('exitRoom').hidden=true;$('gallery').classList.remove('room');
    starting='';options();
    if(gyroForRoom)disableGyro();
  }
  function disconnected(){
    if(!front&&!rear)return;
    exitRoom();dispose();api.say('Камера отключена');
  }
  function fail(error){
    const msg=reason(error);
    exitRoom();dispose();
    if(cam.open)warning($('camMsg'),msg);
    else if(ar.open)warning($('arMsg'),msg);
    else api.say(msg,5200);
  }
  function report(id){
    starting=({hand:'Настраиваю руки…',face:'Настраиваю лицо…',pose:'Настраиваю корпус…'})[id];
    options();
  }
  function handle(result){
    busy=false;
    if(tracker)tracker.feed(result,performance.now(),selfie.videoWidth/Math.max(selfie.videoHeight,1));
  }
  async function configure(selected,noWorker=false){
    removeEngine();
    const generation=++token;
    const files=sources();
    const methods={hand:selected.hands,face:selected.head||selected.eyes,pose:selected.body};
    const current=()=>generation===token;
    if(!noWorker&&window.Worker&&window.createImageBitmap&&window.OffscreenCanvas){
      try{
        worker=new Worker(files.worker);
        await waitWorker(worker,files,methods,id=>{if(current())report(id)});
        if(!current())return;
        worker.onmessage=e=>{
          if(!current())return;
          if(e.data.type==='result')handle(e.data.result);
          if(e.data.type==='error')useMain();
        };
        worker.onerror=e=>{e.preventDefault();if(current())useMain()};
      }catch(err){
        if(!current())return;
        worker?.terminate();worker=null;
      }
    }
    if(!worker){
      const {Landmarks}=await import(files.engine);
      if(!current())return;
      const local=engine=new Landmarks();
      await local.load(files,methods,id=>{if(current())report(id)});
      if(!current()){local.close();return}
    }
    if(!current())return;
    tracker=new Tracker(api,selected);
    sensors.active=true;starting='';retrying=false;options();
    status.textContent=tracker.tick(performance.now());
    if(cam.open)cam.close();
    if(selected.eyes||selected.head)tracker.begin();
    else if(selected.body)api.say('Расположите оба плеча в кадре',1850);
    async function useMain(){
      if(retrying||!current()||!front)return;
      retrying=true;
      try{await configure(selected,true)}catch(e){if(front)fail(e)}
    }
  }
  start.onclick=async()=>{
    if(starting)return;
    const selected=selection();
    if(!Object.values(selected).some(Boolean))return;
    if(s.realWorld)exitRoom();
    disableGyro();
    warning($('camMsg'));
    const before=++token;starting='Запрашиваю доступ…';options();
    try{
      if(!front){
        const stream=await getFeed(true);
        if(before!==token||!cam.open){stop(stream);return}
        front=stream;selfie.srcObject=stream;
        stream.getVideoTracks()[0].addEventListener('ended',disconnected,{once:true});
        await selfie.play();
        if(before!==token)return;
      }
      starting='Загружаю модели…';options();
      await configure(selected);
    }catch(e){if(before===token||front&&starting)fail(e)}
  };
  stopCamera.onclick=()=>{dispose();warning($('camMsg'))};
  $('disconnect').onclick=()=>{dispose();api.say('Камера выключена',1400)};
  $('calibrate').onclick=()=>{
    tracker?.reset();
    if(tracker?.options.head||tracker?.options.eyes)tracker.begin();
    else if(tracker?.options.body)api.say('Встаньте прямо перед камерой',1650);
    else api.say('Захваты сброшены',1100);
  };
  cam.addEventListener('close',()=>{if(starting&&!sensors.active)dispose()});
  ar.addEventListener('close',()=>{if(starting&&!s.realWorld)exitRoom()});
  sensors.skip=()=>tracker?.guide?.stop();
  sensors.onPanel=()=>{tracker?.clear();warning($('camMsg'));options()};
  sensors.dispose=dispose;sensors.exitRoom=exitRoom;
  sensors.hidden=()=>{
    if(sensors.active||front||rear||starting) {
      exitRoom();dispose();api.say('Камера выключена',1500);
    }
    resetGyro();
  };
  sensors.tick=now=>{
    if(!sensors.active||!tracker)return;
    if(api.panel()||s.locked){
      if(!whenPaused)tracker.clear();
      whenPaused=true;return;
    }
    whenPaused=false;
    const text=tracker.tick(now);
    if(status.textContent!==text)status.textContent=text;
    if(busy&&now-waitSince>5700){fail(new Error('Analysis timeout'));return}
    if(busy||selfie.readyState<2||selfie.currentTime===lastFrame||now-lastAt<(worker?31:56))return;
    busy=true;waitSince=lastAt=now;lastFrame=selfie.currentTime;
    const ms=Math.floor(now),id=token;
    if(worker){
      createImageBitmap(selfie).then(frame=>{
        if(id!==token||!worker){frame.close();return}
        worker.postMessage({type:'frame',ms,frame},[frame]);
      }).catch(err=>{if(id===token)fail(err)});
    }else if(engine){
      try{handle(engine.read(selfie,ms))}catch(err){fail(err)}
    }else busy=false;
  };

  let lastOrientation=null,gyroForRoom=false,gyroAt=0;
  const orientation=window.DeviceOrientationEvent;
  $('gyroLine').hidden=!orientation||(!matchMedia('(pointer:coarse)').matches&&typeof window.orientation!=='number');
  function resetGyro(){lastOrientation=null}
  function rotate(e){
    if(e.alpha==null||e.beta==null||e.gamma==null||s.opened>=0||api.panel()||s.flight){resetGyro();return}
    const rad=Math.PI/180,screenAngle=screen.orientation?.angle||window.orientation||0;
    const q=new Quaternion().setFromEuler(new Euler(e.beta*rad,e.alpha*rad,-e.gamma*rad,'YXZ'));
    q.multiply(new Quaternion(-Math.SQRT1_2,0,0,Math.SQRT1_2));
    q.multiply(new Quaternion(0,0,-Math.sin(screenAngle*rad/2),Math.cos(screenAngle*rad/2)));
    const angles=new Euler().setFromQuaternion(q,'YXZ'),time=performance.now();
    if(lastOrientation&&time-gyroAt<280){
      const yaw=-wrap(angles.y-lastOrientation.y),pitch=angles.x-lastOrientation.x;
      if(Math.abs(yaw)<.43&&Math.abs(pitch)<.43){
        s.yaw+=yaw;s.pitch=clamp(s.pitch+pitch,-.48,.69);
      }
    }
    lastOrientation=angles;gyroAt=time;
  }
  function disableGyro(){
    $('gyro').checked=false;gyroForRoom=false;resetGyro();
    window.removeEventListener('deviceorientation',rotate);
  }
  async function enableGyro(inRoom=false){
    if($('gyroLine').hidden)return;
    const generation=token;
    try{
      if(orientation?.requestPermission&&await orientation.requestPermission()!=='granted')
        throw Error('orientation unavailable');
      if(generation!==token||(!inRoom&&!$('gyro').checked))return;
      $('gyro').checked=true;gyroForRoom=inRoom;gyroAt=performance.now();
      window.addEventListener('deviceorientation',rotate);
    }catch{
      disableGyro();api.say('Датчик наклона недоступен. Потяните фон пальцем.');
    }
  }
  $('gyro').onchange=()=>{
    if($('gyro').checked){if(sensors.active)dispose();enableGyro()}
    else disableGyro();
  };
  $('startRoom').onclick=async()=>{
    if(starting)return;
    dispose();warning($('arMsg'));
    starting='Вид с камеры…';options();
    const generation=token;
    const gyroPromise=$('gyro').checked?null:enableGyro(true);
    try{
      const stream=await getFeed(false);
      if(generation!==token||!ar.open){stop(stream);return}
      rear=stream;room.hidden=false;room.srcObject=stream;
      stream.getVideoTracks()[0].addEventListener('ended',disconnected,{once:true});
      await room.play();
      if(generation!==token)return;
      s.realWorld=true;starting='';$('gallery').classList.add('room');
      $('exitRoom').hidden=false;options();ar.close();
      await gyroPromise;
    }catch(e){if(generation===token)fail(e)}
  };
  $('exitRoom').onclick=exitRoom;
  options();
}
