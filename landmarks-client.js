import {LANDMARK_WORKER_URL} from './landmark-worker-url.js';
import {drawLandmarks,jointAngles,drawWorld,faceOrientation} from './landmarks.js';
export function startLandmarks(video,canvas,onStatus,showMesh,options={}){
 const worker=new Worker(new URL(LANDMARK_WORKER_URL,new URL(import.meta.env.BASE_URL,location.href)));
 const ctx=canvas.getContext('2d');
 let active=true,ready=false,connections,timer;const smooth=new Map();
 function scheduleFrame(){
  if(!active)return;
  if(typeof video.requestVideoFrameCallback==='function'&&!video.paused&&video.readyState>=2)video.requestVideoFrameCallback(()=>frame());
  else timer=setTimeout(frame,100);
 }
 const base=new URL(import.meta.env.BASE_URL,location.href);
 async function frame(){
  if(!active||!ready)return;
  try{
   if(video.readyState<2||video.paused){timer=setTimeout(frame,100);return;}
   const bitmap=await createImageBitmap(video);
   if(!active){bitmap.close();return;}
   worker.postMessage({type:'frame',bitmap,time:performance.now(),segment:options.segment?.()??true,objects:options.objects?.()??false},[bitmap]);
  }catch(e){onStatus('Frame error: '+e.message);timer=setTimeout(frame,300);}
 }
 worker.onmessage=({data:m})=>{
  if(!active)return;
  if(m.type==='ready'){connections=m;ready=true;onStatus('Landmarks ready');frame();}
  if(m.type==='result'){
   if(canvas.width!==video.videoWidth||canvas.height!==video.videoHeight){
    canvas.width=video.videoWidth;canvas.height=video.videoHeight;
   }
   const poses=(m.poses||[]).map((points,i)=>{
    const id=m.ids?.[i]??i,old=smooth.get(id);
    const filtered=old?points.map((p,j)=>({ ...p,x:old[j].x*.45+p.x*.55,y:old[j].y*.45+p.y*.55,z:(old[j].z??0)*.45+(p.z??0)*.55})):points.map(p=>({...p}));
    smooth.set(id,filtered);return filtered;
   });
   drawLandmarks(ctx,{...m,poses},connections,showMesh());options.air?.update(m,ctx);
   options.onResult?.({time:performance.now(),pose:m.poses[0]||[],world:m.world[0]||[],center:m.centers?.[0]||null,trackId:m.ids?.[0]??null,hands:m.hands,handSides:m.handSides,detections:m.detections,angles:jointAngles(m.world[0]),face:m.faces[0]?faceOrientation(m.faces[0]):null});
   if(options.worldCanvas)drawWorld(options.worldCanvas,m.world[0],connections.pose,options.yaw?.()??0);
   onStatus(m.poses.length+' people / '+m.faces.length+' faces / '+m.hands.length+' hands / '+m.detections.length+' objects / '+Math.round(m.ms)+' ms');
   scheduleFrame();
  }
  if(m.type==='object-error'){options.onObjectError?.(m.message);onStatus('Pose and hands active · object detector unavailable');}
  if(m.type==='segment-error'){options.onSegmentError?.(m.message);onStatus('Pose and hands active · segmentation unavailable');}
  if(m.type==='error'){onStatus('Landmark error: '+m.message);stop();}
 };
 worker.onerror=e=>{onStatus('Worker error: '+e.message);stop();};
 worker.postMessage({type:'init',wasm:new URL('vision/wasm',base).href,models:new URL('vision/models/',base).href});
 function stop(){active=false;clearTimeout(timer);worker.terminate();ctx.clearRect(0,0,canvas.width,canvas.height);}
 return stop;
}

