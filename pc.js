import './style.css';
import QRCode from 'qrcode';
import {startLandmarks} from './landmarks-client.js';
import {attachAirUI} from './air-ui.js';
import {pack,unpack,gathered} from './pairing.js';
const $=id=>document.getElementById(id);
let pc, stopLandmarks, airInstance, yaw=0, recording=false, frames=[], recordStart=0,followX=.5,followY=.5,lastResultTime=0;
const world=$('world');
function followTarget(center){
 const video=$('video'),canvas=$('overlay'),view=document.querySelector('.view');
 const locked=!!center&&Number.isFinite(center.x)&&Number.isFinite(center.y);
 const tx=locked?Math.max(0,Math.min(1,center.x)):.5,ty=locked?Math.max(0,Math.min(1,center.y)):.5;
 const movement=Math.hypot(tx-followX,ty-followY),amount=locked?Math.min(.86,.32+movement*2.8):.12;followX+=(tx-followX)*amount;followY+=(ty-followY)*amount;
 const zoom=locked?1.28:1,w=view.clientWidth,h=view.clientHeight,vw=video.videoWidth,vh=video.videoHeight;
 if(!vw||!vh)return locked;
 const fit=Math.min(w/vw,h/vh),rw=vw*fit,rh=vh*fit;
 const dx=(w/2-(w-rw)/2-followX*rw)*zoom,dy=(h/2-(h-rh)/2-followY*rh)*zoom;
 const transform=`translate3d(${dx}px,${dy}px,0) scale(${zoom})`;
 video.style.transform=transform;canvas.style.transform=transform;
 return locked;
}
let dragX=null;
world.onpointerdown=e=>{dragX=e.clientX;world.setPointerCapture(e.pointerId);};
world.onpointermove=e=>{if(dragX!==null){yaw+=(e.clientX-dragX)*0.015;dragX=e.clientX;}};
world.onpointerup=world.onpointercancel=()=>{dragX=null;};
$('record').onclick=()=>{
 recording=!recording;
 if(recording){frames=[];recordStart=performance.now();}
 $('record').textContent=recording?'Stop recording':'Record motion';
 $('save').disabled=recording||!frames.length;
};
$('save').onclick=()=>{
 const blob=new Blob([JSON.stringify({format:'god-eyes-motion-v1',units:'meters',frames})],{type:'application/json'});
 const url=URL.createObjectURL(blob),a=document.createElement('a');
 a.href=url;a.download='god-eyes-motion.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
};
function log(s){$('log').textContent=s+'\n'+$('log').textContent;}
function status(s){$('status').textContent='● '+s;}
function fail(e){log(e.message);status('ERROR');}
$('offer').onclick=async()=>{try{
 pc?.close(); stopLandmarks?.(); stopLandmarks=null;
 $('video').pause();$('video').srcObject=null;$('empty').hidden=false;$('detect').disabled=true;$('detect').textContent='Start landmarks';
 recording=false;$('record').disabled=true;$('record').textContent='Record motion';$('save').disabled=true;
 $('answer').value='';$('log').textContent='';$('metrics').textContent='Waiting for camera';$('angles').textContent='Joint angles unavailable';$('debug').textContent='Waiting for camera stream';
 pc=new RTCPeerConnection({iceServers:[]});
 const videoTransceiver=pc.addTransceiver('video',{direction:'recvonly'});
 const vp8=RTCRtpReceiver.getCapabilities('video')?.codecs.filter(c=>c.mimeType.toLowerCase()==='video/vp8');
 if(vp8?.length && videoTransceiver.setCodecPreferences)videoTransceiver.setCodecPreferences(vp8);
 pc.onconnectionstatechange=()=>{status(pc.connectionState.toUpperCase());log(pc.connectionState);};
 pc.ontrack=e=>{$('video').srcObject=e.streams[0]||new MediaStream([e.track]);$('video').play().catch(()=>{});$('empty').hidden=true;$('detect').disabled=false;$('debug').textContent='Video track attached · waiting for landmark worker';log('Video track received');};
 await pc.setLocalDescription(await pc.createOffer());await gathered(pc);
 const value=await pack(pc.localDescription);$('out').value=value;
 const host=$('host').value.trim();
 if(host){const url=new URL(host);if(url.protocol!=='https:')throw Error('Use an HTTPS companion URL');url.hash=value;
 try {
 await QRCode.toCanvas($('qr'),url.href,{width:420,errorCorrectionLevel:'L'});
 $('qrhelp').textContent='Scan with the iPhone camera to open the pairing offer.';log('Scan QR on phone');
 } catch {
 await QRCode.toCanvas($('qr'),host,{width:300,errorCorrectionLevel:'L'});
 $('qrhelp').textContent='This QR opens the phone page. Transfer the offer to the phone and paste it into Pairing offer.';
 log('Offer exceeds QR capacity. Scan the companion QR, then transfer and paste the offer into the phone page.');
 }}
 else { $('qrhelp').textContent='Enter the hosted phone URL to generate a QR code.'; log('Offer ready. Enter hosted companion URL to generate QR.'); }
 status('PAIRING');
}catch(e){fail(e);}};
$('connect').onclick=async()=>{try{
 if(!pc)throw Error('Create a pairing offer first');
 if(pc.signalingState==='stable'&&pc.remoteDescription){log('Answer already applied. Create a new offer only when pairing again.');return;}
 if(pc.signalingState!=='have-local-offer')throw Error('Create a pairing offer before applying the phone answer.');
 const answer=await unpack($('answer').value);
 if(answer.type!=='answer')throw Error('The pasted phone data is not an answer.');
 await pc.setRemoteDescription(answer);log('Answer applied');
 }catch(e){fail(e);}};

$('detect').onclick=()=>{
 if(stopLandmarks){stopLandmarks();stopLandmarks=null;recording=false;$('record').disabled=true;$('record').textContent='Record motion';$('save').disabled=!frames.length;$('detect').textContent='Start landmarks';return;}
 const video=$('video');
 airInstance=attachAirUI(document.querySelector('.view'),$('overlay'),(name,count)=>{$('shapeStatus').textContent=name.startsWith('Draw mode')||name.includes('cleared')||name==='Cleared'?name:count?name+' recognized · '+count+' shapes':'Draw mode off · hold right thumb and index together for about a second';});
 $('metrics').textContent='Loading face and hand models';
 stopLandmarks=startLandmarks(video,$('overlay'),s=>{
  $('metrics').textContent=s;
  if(s.startsWith('Landmark error:')||s.startsWith('Worker error:')){
   stopLandmarks=null;$('detect').textContent='Start landmarks';log(s);
  }
 },()=>$('mesh').checked,{
  segment:()=>$('segment').checked,objects:()=>$('objects').checked,onObjectError:m=>{$('objects').checked=false;log('Object detection disabled: '+m);},onSegmentError:m=>{$('segment').checked=false;log('Segmentation unavailable: '+m);},worldCanvas:world,yaw:()=>yaw,air:airInstance,
  onDebug:d=>{
   const media=d.videoTimestamp===null?'—':`${d.videoTimestamp.toFixed(2)} s`,processed=d.lastProcessedTimestamp===null?'—':`${d.lastProcessedTimestamp.toFixed(2)} s`,segmented=d.segmentationUpdatedAt===null?'—':`${d.segmentationUpdatedAt.toFixed(2)} s`,segAge=d.segmentationUpdatedAt===null?'—':`${Math.max(0,(d.videoTimestamp-d.segmentationUpdatedAt)*1000).toFixed(0)} ms`,age=d.displayedFrameAgeMs===null?'—':`${d.displayedFrameAgeMs.toFixed(0)} ms`,latency=`${d.inferenceLatencyMs.toFixed(0)} ms worker / ${d.pipelineLatencyMs.toFixed(0)} ms total`,delegates=Object.entries(d.delegates||{}).map(([name,delegate])=>`${name}:${delegate}`).join(' '),tasks=Object.entries(d.taskTimings||{}).map(([name,ms])=>`${name} ${ms.toFixed(0)}ms`).join(' · ');
   $('debug').textContent=[
    `Camera: ${d.cameraFps} FPS · frame ${d.frameCount} · video t=${media}`,
    `Video: ${d.videoWidth}×${d.videoHeight} · readyState ${d.readyState} · ${d.paused?'paused':'playing'}`,
    `Inference: ${d.inferenceFps} FPS · ${latency} · processed frame ${d.lastProcessedFrame} · t=${processed}`,
    `Task time: ${tasks||'waiting'}`,
    `Render: ${d.renderFps} FPS · ${d.renderMs.toFixed(1)} ms · displayed frame age ${age}`,
    `Dropped frames: ${d.droppedFrames} · smoothing new-frame weight α ${(d.smoothingWeight*100).toFixed(0)}% (adaptive 36–92%)`,
    `Worker: ${d.workerStatus}${delegates?' · '+delegates:''}`,
    `Pose: ${d.poseStatus}`,
    `Segmentation: ${d.segmentationStatus} · last update ${segmented} · mask age ${segAge}`
   ].join('\n');
  },
  onResult:r=>{
   const a=Object.entries(r.angles).map(([n,v])=>n+' '+v+'°').join(' / ');
   const pose=r.pose||[],locked=followTarget(r.center),fps=lastResultTime?Math.round(1000/(r.time-lastResultTime)):0;lastResultTime=r.time;
   const lower=[pose[27],pose[28]].filter(Boolean).some(p=>(p.visibility??0)>.35);
   $('metrics').textContent=s+' / '+(r.handSides||[]).join(', ')+(pose.length&&!lower?' · lower body out of frame, step back':'')+(locked?` · FOLLOW LOCK P${r.trackId??1} · ${fps} FPS`:' · searching for pose');
   $('angles').textContent=(r.face?'Head yaw '+r.face.yaw+'° / eye direction '+r.face.gaze+' / ':'')+(a||'Joint angles unavailable');
   $('record').disabled=false;
   if(recording && r.world.length){
    frames.push({timeMs:Math.round(r.time-recordStart),world:r.world,pose:r.pose,hands:r.hands});
    if(frames.length>=1800){recording=false;$('record').textContent='Record motion';$('save').disabled=false;}
   }
  }
 });
 $('detect').textContent='Stop landmarks';
};

$('clearShapes').onclick=()=>airInstance?.clear();
$('armDraw').onclick=()=>airInstance?.toggle();

