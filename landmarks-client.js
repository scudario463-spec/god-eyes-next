import {LANDMARK_WORKER_URL} from './landmark-worker-url.js';
import {drawLandmarks,jointAngles,drawWorld,faceOrientation} from './landmarks.js';

export function startLandmarks(video,canvas,onStatus,showMesh,options={}){
 const worker=new Worker(new URL(LANDMARK_WORKER_URL,new URL(import.meta.env.BASE_URL,location.href)));
 const ctx=canvas.getContext('2d');
 const now=()=>performance.now(),cameraTicks=[],inferenceTicks=[];
 let active=true,ready=false,inFlight=false,connections,frameCallbackId=0,pollTimer=0,debugTimer=0;
 let frameCount=0,lastProcessedFrame=0,lastVideoTimestamp=null,lastProcessedTimestamp=null,lastInferenceTime=0;
 let workerStatus='initializing',poseStatus='waiting',segmentationStatus='waiting for first frame',segmentationUpdatedAt=null;
 const smooth=new Map();
 const base=new URL(import.meta.env.BASE_URL,location.href);

 function fps(ticks,time=now()){
  while(ticks.length&&time-ticks[0]>1000)ticks.shift();
  return ticks.length;
 }
 function emitDebug(){
  options.onDebug?.({
   cameraFps:fps(cameraTicks),frameCount,videoTimestamp:lastVideoTimestamp,
   videoWidth:video.videoWidth,videoHeight:video.videoHeight,readyState:video.readyState,paused:video.paused,
   inferenceFps:fps(inferenceTicks),lastProcessedFrame,lastProcessedTimestamp,
   workerStatus:inFlight?'processing':workerStatus,poseStatus,segmentationStatus,segmentationUpdatedAt
  });
 }
 function onCameraFrame(timestamp,presentedFrames){
  if(!active)return;
  const observedAt=now();cameraTicks.push(observedAt);
  frameCount=Number.isFinite(presentedFrames)?presentedFrames:frameCount+1;
  lastVideoTimestamp=Number.isFinite(timestamp)?timestamp:video.currentTime;
  if(ready&&!inFlight&&video.readyState>=2&&!video.paused)processFrame(frameCount,lastVideoTimestamp);
  emitDebug();
 }
 async function processFrame(sourceFrame,sourceTimestamp){
  if(!active||!ready||inFlight||video.readyState<2||video.paused)return;
  inFlight=true;workerStatus='processing';
  try{
   const bitmap=await createImageBitmap(video);
   if(!active){bitmap.close();inFlight=false;return;}
   worker.postMessage({type:'frame',bitmap,time:now(),frameId:sourceFrame,mediaTime:sourceTimestamp,segment:options.segment?.()??true,objects:options.objects?.()??false},[bitmap]);
   emitDebug();
  }catch(e){inFlight=false;workerStatus='ready';onStatus('Frame error: '+e.message);emitDebug();}
 }
 function pollCamera(){
  if(!active)return;
  if(video.readyState>=2&&!video.paused){
   const quality=video.getVideoPlaybackQuality?.(),presented=quality?.totalVideoFrames;
   const timestamp=video.currentTime;
   const newFrame=Number.isFinite(presented)?presented!==frameCount:timestamp!==lastVideoTimestamp;
   if(newFrame)onCameraFrame(timestamp,presented);
  }
  emitDebug();pollTimer=setTimeout(pollCamera,40);
 }
 function startCameraMonitor(){
  if(typeof video.requestVideoFrameCallback==='function'){
   const callback=(_now,meta)=>{
    if(!active)return;
    onCameraFrame(meta.mediaTime,meta.presentedFrames);
    frameCallbackId=video.requestVideoFrameCallback(callback);
   };
   frameCallbackId=video.requestVideoFrameCallback(callback);
  }else pollCamera();
  debugTimer=setInterval(emitDebug,250);
 }
 worker.onmessage=({data:m})=>{
  if(!active)return;
  if(m.type==='ready'){
   connections=m;ready=true;workerStatus='ready';poseStatus='waiting for inference';
   onStatus('Landmarks ready');startCameraMonitor();emitDebug();return;
  }
  if(m.type==='result'){
   if(m.frameId&&m.frameId<=lastProcessedFrame){inFlight=false;workerStatus='ready';emitDebug();return;}
   inFlight=false;workerStatus='ready';lastProcessedFrame=m.frameId??lastProcessedFrame+1;
   lastProcessedTimestamp=m.mediaTime??null;lastInferenceTime=now();inferenceTicks.push(lastInferenceTime);
   poseStatus=m.poses?.length?`${m.poses.length} pose${m.poses.length===1?'':'s'} detected`:'no pose detected';
   if(m.segmentEnabled===false)segmentationStatus='off';
   else if(m.mask){segmentationStatus='updating';segmentationUpdatedAt=lastProcessedTimestamp;}
   else if(m.segmentFailed)segmentationStatus='error';
   else if(m.segmentEnabled)segmentationStatus='waiting for mask';
   if(canvas.width!==video.videoWidth||canvas.height!==video.videoHeight){canvas.width=video.videoWidth;canvas.height=video.videoHeight;}
   const poses=(m.poses||[]).map((points,i)=>{
    const id=m.ids?.[i]??i,old=smooth.get(id);
    const filtered=old?points.map((p,j)=>({...p,x:old[j].x*.45+p.x*.55,y:old[j].y*.45+p.y*.55,z:(old[j].z??0)*.45+(p.z??0)*.55})):points.map(p=>({...p}));
    smooth.set(id,filtered);return filtered;
   });
   drawLandmarks(ctx,{...m,poses},connections,showMesh());options.air?.update(m,ctx);
   options.onResult?.({time:lastInferenceTime,pose:m.poses[0]||[],world:m.world[0]||[],center:m.centers?.[0]||null,trackId:m.ids?.[0]??null,hands:m.hands,handSides:m.handSides,detections:m.detections,angles:jointAngles(m.world[0]),face:m.faces[0]?faceOrientation(m.faces[0]):null});
   if(options.worldCanvas)drawWorld(options.worldCanvas,m.world[0],connections.pose,options.yaw?.()??0);
   onStatus(`${m.poses.length} people / ${m.faces.length} faces / ${m.hands.length} hands / ${m.detections.length} objects / ${Math.round(m.ms)} ms`);
   emitDebug();return;
  }
  if(m.type==='object-error'){options.onObjectError?.(m.message);onStatus('Pose and hands active · object detector unavailable');return;}
  if(m.type==='segment-error'){segmentationStatus='error';options.onSegmentError?.(m.message);onStatus('Pose and hands active · segmentation unavailable');emitDebug();return;}
  if(m.type==='error'){inFlight=false;workerStatus='error';onStatus('Landmark error: '+m.message);emitDebug();stop();}
 };
 worker.onerror=e=>{inFlight=false;workerStatus='error';onStatus('Worker error: '+e.message);emitDebug();stop();};
 worker.postMessage({type:'init',wasm:new URL('vision/wasm',base).href,models:new URL('vision/models/',base).href});
 function stop(){
  if(!active)return;active=false;workerStatus='stopped';clearTimeout(pollTimer);clearInterval(debugTimer);
  if(frameCallbackId&&typeof video.cancelVideoFrameCallback==='function')video.cancelVideoFrameCallback(frameCallbackId);
  worker.terminate();ctx.clearRect(0,0,canvas.width,canvas.height);emitDebug();
 }
 return stop;
}
