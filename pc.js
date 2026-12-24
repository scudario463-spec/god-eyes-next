import './style.css';
import QRCode from 'qrcode';
import {pack,unpack,gathered} from './pairing.js';
const $=id=>document.getElementById(id);
let pc, model, running=false;
function log(s){$('log').textContent=s+'\n'+$('log').textContent;}
function status(s){$('status').textContent='● '+s;}
function fail(e){log(e.message);status('ERROR');}
$('offer').onclick=async()=>{try{
 pc?.close(); running=false;
 pc=new RTCPeerConnection({iceServers:[]});
 const videoTransceiver=pc.addTransceiver('video',{direction:'recvonly'});
 const vp8=RTCRtpReceiver.getCapabilities('video')?.codecs.filter(c=>c.mimeType.toLowerCase()==='video/vp8');
 if(vp8?.length && videoTransceiver.setCodecPreferences)videoTransceiver.setCodecPreferences(vp8);
 pc.onconnectionstatechange=()=>{status(pc.connectionState.toUpperCase());log(pc.connectionState);};
 pc.ontrack=e=>{$('video').srcObject=e.streams[0]||new MediaStream([e.track]);$('empty').hidden=true;$('detect').disabled=false;log('Video track received');};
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
$('connect').onclick=async()=>{try{if(!pc)throw Error('Create offer first');await pc.setRemoteDescription(await unpack($('answer').value));log('Answer applied');}catch(e){fail(e);}};
$('detect').onclick=async()=>{if(running){running=false;return;}try{
 $('detect').disabled=true;log('Loading detection model');
 const tf=await import('@tensorflow/tfjs');await tf.setBackend('webgl');await tf.ready();
 const coco=await import('@tensorflow-models/coco-ssd');model ||= await coco.load({base:'lite_mobilenet_v2'});
 running=true;$('detect').textContent='Stop detection';$('detect').disabled=false;
 const video=$('video'),canvas=$('overlay'),ctx=canvas.getContext('2d');
 while(running){if(video.readyState>=2){const t=performance.now();const results=await model.detect(video);canvas.width=video.videoWidth;canvas.height=video.videoHeight;
 ctx.lineWidth=3;ctx.font='18px sans-serif';ctx.strokeStyle='#49f5dd';ctx.fillStyle='#49f5dd';
 for(const r of results){const [x,y,w,h]=r.bbox;ctx.strokeRect(x,y,w,h);ctx.fillText(r.class+' '+Math.round(r.score*100)+'%',x,Math.max(20,y));}
 $('metrics').textContent=results.length+' objects / '+Math.round(performance.now()-t)+' ms / '+tf.getBackend();}
 await new Promise(r=>setTimeout(r,120));}
 $('detect').textContent='Start detection';
}catch(e){running=false;$('detect').disabled=false;$('detect').textContent='Start detection';fail(e);}};
