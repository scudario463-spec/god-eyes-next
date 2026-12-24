import './style.css';
import {pack,unpack,gathered} from './pairing.js';
const $=id=>document.getElementById(id);
let pc,stream;
function log(s){$('log').textContent=s+'\n'+$('log').textContent;}
$('offer').value=location.hash.slice(1);
$('start').onclick=async()=>{try{
 if(!navigator.mediaDevices?.getUserMedia)throw Error('Camera requires an HTTPS page');
 const offer=await unpack($('offer').value);
 pc?.close();stream?.getTracks().forEach(t=>t.stop());
 stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:$('facing').value},width:{ideal:1280},height:{ideal:720}},audio:false});
 $('preview').srcObject=stream;
 pc=new RTCPeerConnection({iceServers:[]});
 pc.onconnectionstatechange=()=>log('Connection: '+pc.connectionState);
 stream.getTracks().forEach(t=>pc.addTrack(t,stream));
 await pc.setRemoteDescription(offer);await pc.setLocalDescription(await pc.createAnswer());await gathered(pc);
 $('answer').value=await pack(pc.localDescription);log('Copy the answer to the PC');
}catch(e){log(e.message);}};
$('copy').onclick=async()=>{try{await navigator.clipboard.writeText($('answer').value);log('Answer copied');}catch(e){$('answer').select();log('Select and copy the answer manually');}};
