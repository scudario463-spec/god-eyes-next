import './style.css';
import {pack,unpack,gathered} from './pairing.js';
const $=id=>document.getElementById(id);
let pc,stream,videoSender;
function log(s){$('log').textContent=s+'\n'+$('log').textContent;}
async function openCamera(){
 const next=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:$('facing').value},width:{ideal:1920},height:{ideal:1080},aspectRatio:{ideal:16/9}},audio:false});
 const track=next.getVideoTracks()[0];
 if($('wide').checked){
  const zoom=track.getCapabilities?.().zoom;
  if(zoom&&Number.isFinite(zoom.min)){
   try{await track.applyConstraints({advanced:[{zoom:zoom.min}]});log(`Wide view enabled · zoom ${zoom.min}x`);}
   catch{log('This camera does not expose zoom control. Using its default view.');}
  }else log('Safari does not expose wide-angle/zoom selection for this camera. Using its default view.');
 }
 $('preview').srcObject=next;
 const old=stream;stream=next;
 if(videoSender)await videoSender.replaceTrack(track);
 old?.getTracks().forEach(t=>t.stop());
 log(`Camera active · ${track.getSettings().width||'?'}×${track.getSettings().height||'?'}`);
 return track;
}
$('offer').value=location.hash.slice(1);
$('start').onclick=async()=>{try{
 if(!navigator.mediaDevices?.getUserMedia)throw Error('Camera requires an HTTPS page');
 const offer=await unpack($('offer').value);
 pc?.close();stream?.getTracks().forEach(t=>t.stop());videoSender=null;
 const track=await openCamera();
 pc=new RTCPeerConnection({iceServers:[]});
 pc.onconnectionstatechange=()=>log('Connection: '+pc.connectionState);
 videoSender=pc.addTrack(track,stream);
 await pc.setRemoteDescription(offer);await pc.setLocalDescription(await pc.createAnswer());await gathered(pc);
 $('answer').value=await pack(pc.localDescription);log('Copy the answer to the PC');
}catch(e){log(e.message);}};
$('facing').onchange=async()=>{if(!stream)return;try{await openCamera();}catch(e){log(`Camera switch failed: ${e.message}`);}};
$('wide').onchange=async()=>{if(!stream)return;try{await openCamera();}catch(e){log(`Wide view change failed: ${e.message}`);}};
$('copy').onclick=async()=>{try{await navigator.clipboard.writeText($('answer').value);log('Answer copied');}catch(e){$('answer').select();log('Select and copy the answer manually');}};
