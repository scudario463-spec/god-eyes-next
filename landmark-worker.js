import {FaceLandmarker,HandLandmarker,PoseLandmarker,ObjectDetector,ImageSegmenter,FilesetResolver} from '@mediapipe/tasks-vision';
let face,hand,pose,detector,segmenter,modelRoot,objectFailed=false,segmentFailed=false,tracks=[],nextTrack=1,lastTrackTime=0,objects=[],inferenceCounter=0;
const delegates={};
const nose=[[168,6],[6,197],[197,195],[195,5],[5,4],[4,1],[1,19],[19,94],[94,2],[2,97],[97,98],[98,129],[129,49],[49,48],[48,64],[64,98],[2,326],[326,327],[327,294],[294,278],[278,358],[358,327]];
const pairs=a=>a.map(([start,end])=>({start,end}));
async function createTask(name,create){
 try{const task=await create('GPU');delegates[name]='GPU';return task;}
 catch{const task=await create('CPU');delegates[name]='CPU';return task;}
}
async function modelBytes(url,label){
 const response=await fetch(url,{cache:'no-store'});
 if(!response.ok)throw Error(label+' model request returned HTTP '+response.status+' at '+url);
 const data=new Uint8Array(await response.arrayBuffer());
 if(data.length<8||String.fromCharCode(...data.slice(4,8))!=='TFL3')throw Error(label+' model URL did not return a TFLite model ('+data.length+' bytes)');
 return data;
}
self.onmessage=async({data:m})=>{
 try{
  if(m.type==='init'){
   modelRoot=new URL('vision/models/',self.location.href).href;
   const files=await FilesetResolver.forVisionTasks(m.wasm);
   const options=(name,delegate)=>({baseOptions:{modelAssetPath:m.models+name,delegate},runningMode:'VIDEO'});
   pose=await createTask('pose',delegate=>PoseLandmarker.createFromOptions(files,{...options('pose_landmarker_lite.task',delegate),numPoses:2,outputSegmentationMasks:false,minPoseDetectionConfidence:0.45,minPosePresenceConfidence:0.45,minTrackingConfidence:0.45}));
   face=await createTask('face',delegate=>FaceLandmarker.createFromOptions(files,{...options('face_landmarker.task',delegate),numFaces:3}));
   hand=await createTask('hands',delegate=>HandLandmarker.createFromOptions(files,{...options('hand_landmarker.task',delegate),numHands:4}));
   const f=FaceLandmarker;
   self.postMessage({type:'ready',delegates,face:[...f.FACE_LANDMARKS_FACE_OVAL,...f.FACE_LANDMARKS_LEFT_EYE,...f.FACE_LANDMARKS_RIGHT_EYE,...f.FACE_LANDMARKS_LEFT_EYEBROW,...f.FACE_LANDMARKS_RIGHT_EYEBROW,...f.FACE_LANDMARKS_LIPS,...pairs(nose)],mesh:f.FACE_LANDMARKS_TESSELATION,hands:HandLandmarker.HAND_CONNECTIONS,pose:PoseLandmarker.POSE_CONNECTIONS});
  }else if(m.type==='frame'){
   const t=performance.now(),now=performance.now(),timings={pose:0,segmentation:0,face:0,hands:0,objects:0};inferenceCounter++;
   try{
    let taskStart=performance.now();const p=pose.detectForVideo(m.bitmap,m.time);timings.pose=performance.now()-taskStart;
    if(m.segment&&!segmenter&&!segmentFailed){
     try{const files=await FilesetResolver.forVisionTasks(m.wasm),buffer=await modelBytes(modelRoot+'selfie_multiclass_256x256.tflite?version=multiclass256-v3','Person segmentation');segmenter=await createTask('segmentation',delegate=>ImageSegmenter.createFromOptions(files,{baseOptions:{modelAssetBuffer:buffer,delegate},runningMode:'VIDEO',outputCategoryMask:true,outputConfidenceMasks:false}));}
     catch(e){segmentFailed=true;self.postMessage({type:'segment-error',message:String(e.message||e)});}
    }
    if(m.objects&&!detector&&!objectFailed){
     try{const files=await FilesetResolver.forVisionTasks(m.wasm),buffer=await modelBytes(modelRoot+'ssd_mobilenet_v1_metadata2.tflite?version=ssdmeta2-v3','Object detector');detector=await createTask('objects',delegate=>ObjectDetector.createFromOptions(files,{baseOptions:{modelAssetBuffer:buffer,delegate},runningMode:'VIDEO',scoreThreshold:0.45,maxResults:8}));}
     catch(e){objectFailed=true;self.postMessage({type:'object-error',message:String(e.message||e)});}
    }
    let mask=null;
    try{
     if(m.segment&&segmenter&&!segmentFailed){
      try{
       taskStart=performance.now();const segmented=segmenter.segmentForVideo(m.bitmap,m.time),src=segmented.categoryMask;timings.segmentation=performance.now()-taskStart;
       if(src){
        const data=src.getAsUint8Array(),width=src.width,height=src.height,alpha=new Uint8Array(width*height),classes=new Uint8Array(width*height);
        for(let i=0;i<alpha.length;i++){const c=data[i];classes[i]=c;alpha[i]=c>=1&&c<=4?105:0;}
        mask={width,height,alpha,classes};
       }
       segmented.close();
      }catch(e){segmentFailed=true;segmenter=null;self.postMessage({type:'segment-error',message:String(e.message||e)});}
     }
     taskStart=performance.now();const faces=face.detectForVideo(m.bitmap,m.time).faceLandmarks;timings.face=performance.now()-taskStart;
     taskStart=performance.now();const handResult=hand.detectForVideo(m.bitmap,m.time),hands=handResult.landmarks,handSides=handResult.handedness.map(h=>h[0]?.categoryName||'Unknown');timings.hands=performance.now()-taskStart;
     let detections=[];
     if(m.objects&&detector&&inferenceCounter%3===0){
      let found=[];
      try{taskStart=performance.now();found=detector.detectForVideo(m.bitmap,m.time).detections;timings.objects=performance.now()-taskStart;}
      catch(e){objectFailed=true;detector=null;self.postMessage({type:'object-error',message:String(e.message||e)});}
      const seenObjects=new Set();
      const nowObj=found.map(d=>{const b=d.boundingBox,c=d.categories?.[0],x=(b.originX+b.width/2)/m.bitmap.width,y=(b.originY+b.height/2)/m.bitmap.height;
       let old=objects.find(o=>o.name===c?.categoryName&&!seenObjects.has(o.id)&&Math.hypot(o.x-x,o.y-y)<.12);
       const id=old?.id??nextTrack++;seenObjects.add(id);return {id,name:c?.categoryName||'object',score:c?.score||0,x,y,bbox:{x:b.originX/m.bitmap.width,y:b.originY/m.bitmap.height,w:b.width/m.bitmap.width,h:b.height/m.bitmap.height}};
      });
      const previous=objects;
      for(const n of nowObj){const old=previous.find(o=>o.id===n.id);n.seen=now;n.vx=old?(n.x-old.x)*.45:0;n.vy=old?(n.y-old.y)*.45:0;}
      objects=[...nowObj,...previous.filter(o=>!seenObjects.has(o.id)&&now-o.seen<700).map(o=>({...o,x:o.x+o.vx*.1,y:o.y+o.vy*.1,score:o.score*.9}))];
      detections=objects;
     }else if(m.objects)detections=objects;
     else objects=[];
     const dt=Math.max(0.01,(now-lastTrackTime)/1000);lastTrackTime=now;
     const centers=(p.landmarks||[]).map(a=>{
      const anchors=[11,12,23,24].map(i=>a[i]).filter(q=>q&&(q.visibility??1)>.4);
      const points=anchors.length?anchors:a.filter(q=>q&&(q.visibility??1)>.55);
      if(!points.length)return null;
      const total=points.reduce((s,q)=>s+(q.visibility??1),0)||1;
      return {x:points.reduce((s,q)=>s+q.x*(q.visibility??1),0)/total,y:points.reduce((s,q)=>s+q.y*(q.visibility??1),0)/total};
     });
     const used=new Set(),ids=centers.map(c=>{
      if(!c)return null;
      let best=-1,dist=.3;
      tracks.forEach((old,i)=>{const d=Math.hypot(c.x-old.x,c.y-old.y);if(d<dist&&!used.has(i)){best=i;dist=d;}});
      if(best<0){const id=nextTrack++;tracks.push({id,x:c.x,y:c.y,vx:0,vy:0,seen:now});used.add(tracks.length-1);return id;}
      used.add(best);const old=tracks[best],vx=(c.x-old.x)/dt,vy=(c.y-old.y)/dt;
      tracks[best]={id:old.id,x:c.x,y:c.y,vx:old.vx*.55+vx*.45,vy:old.vy*.55+vy*.45,seen:now};
      return old.id;
     });
     tracks=tracks.filter(x=>now-x.seen<1200);
     const prediction=centers.map((c,i)=>{if(!c)return null;const tr=tracks.find(t=>t.id===ids[i]);return {x:Math.max(0,Math.min(1,c.x+(tr?.vx||0)*.22)),y:Math.max(0,Math.min(1,c.y+(tr?.vy||0)*.22))};});
     self.postMessage({type:'result',frameId:m.frameId,mediaTime:m.mediaTime,segmentEnabled:m.segment,segmentFailed,delegates,faces,hands,handSides,detections,poses:p.landmarks,world:p.worldLandmarks,ids,centers,prediction,mask,timings,ms:performance.now()-t},mask?[mask.alpha.buffer]:[]);
    }finally{p.close();}
   }finally{m.bitmap.close();}
  }
 }catch(e){self.postMessage({type:'error',message:String(e.message||e)});}
};


