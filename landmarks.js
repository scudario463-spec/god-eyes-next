export function torsoPoints(p){
 if(!p?.[24]||!p[11]||!p[12]||!p[23])return [];
 const mid=(a,b,t=.5)=>({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t,z:a.z+(b.z-a.z)*t,visibility:Math.min(a.visibility??1,b.visibility??1)});
 const neck=mid(p[11],p[12]),hips=mid(p[23],p[24]);
 return [neck,mid(neck,hips,.3),mid(neck,hips,.65),hips];
}
let maskSurface,maskSurfaceContext,maskPixels,maskWidth=0,maskHeight=0;
export function adaptiveSmoothLandmark(previous,current){
 if(!previous)return {point:{...current},weight:1};
 const speed=Math.hypot(current.x-previous.x,current.y-previous.y),confidence=current.visibility??.5;
 const weight=Math.max(.36,Math.min(.92,.36+Math.min(1,speed/.075)*.52-(1-confidence)*.12));
 return {point:{...current,x:previous.x*(1-weight)+current.x*weight,y:previous.y*(1-weight)+current.y*weight,z:(previous.z??0)*(1-weight)+(current.z??0)*weight},weight};
}
export function drawLandmarks(ctx,result,connections,showMesh=false) {
 const w=ctx.canvas.width,h=ctx.canvas.height;
 ctx.clearRect(0,0,w,h);
 if(result.mask){
  const {width,height,alpha,classes}=result.mask;
  if(!maskSurface||maskWidth!==width||maskHeight!==height){maskSurface=new OffscreenCanvas(width,height);maskSurfaceContext=maskSurface.getContext('2d');maskPixels=maskSurfaceContext.createImageData(width,height);maskWidth=width;maskHeight=height;}
  const img=maskPixels;img.data.fill(0);
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
   const i=y*width+x,p=i*4,c=classes?.[i]??1;
   if(!alpha[i])continue;
   img.data[p]=c===1?76:c===3?86:27;
   img.data[p+1]=c===1?210:c===2?240:204;
   img.data[p+2]=c===3?255:209;
   const edge=x===0||y===0||x===width-1||y===height-1||!alpha[i-1]||!alpha[i+1]||!alpha[i-width]||!alpha[i+width];
   img.data[p+3]=edge?230:alpha[i];
  }
  maskSurfaceContext.putImageData(img,0,0);ctx.drawImage(maskSurface,0,0,w,h);
 }
 function lines(points,edges,color,weight){
  ctx.strokeStyle=color;ctx.lineWidth=weight;ctx.beginPath();
  for(const {start,end} of edges){
   const a=points[start],b=points[end];if(!a||!b)continue;
   if((a.visibility??1)<0.45||(b.visibility??1)<0.45)continue;
   ctx.moveTo(a.x*w,a.y*h);ctx.lineTo(b.x*w,b.y*h);
  }
  ctx.stroke();
 }
 for(let pi=0;pi<result.poses.length;pi++){
  const p=result.poses[pi];
  const visible=p.filter(a=>(a.visibility??1)>.45);
  if(visible.length>5){
   const xs=visible.map(a=>a.x*w),ys=visible.map(a=>a.y*h),pad=12;
   const x=Math.max(0,Math.min(...xs)-pad),y=Math.max(0,Math.min(...ys)-pad),right=Math.min(w,Math.max(...xs)+pad),bottom=Math.min(h,Math.max(...ys)+pad);
   ctx.strokeStyle='rgba(66,245,222,.78)';ctx.lineWidth=2;ctx.setLineDash([7,4]);ctx.strokeRect(x,y,right-x,bottom-y);ctx.setLineDash([]);
  }
  lines(p,connections.pose,'rgba(35,220,206,.22)',12);
  lines(p,connections.pose,'#45f5de',2.5);
  const torso=torsoPoints(p);
  if(torso.length && torso.every(a=>a.visibility>.45)){
   ctx.beginPath();ctx.moveTo(torso[0].x*w,torso[0].y*h);
   for(const a of torso.slice(1))ctx.lineTo(a.x*w,a.y*h);
   ctx.strokeStyle='#ff8bdc';ctx.lineWidth=3;ctx.stroke();
  }
  const head=p[0];if(head&&(head.visibility??1)>.45){ctx.fillStyle='#a8faff';ctx.font='bold 14px sans-serif';ctx.fillText('LOCK / P'+(result.ids?.[pi]??pi+1),head.x*w,head.y*h-12);}
  const shoulders=[p[11],p[12]].filter(a=>a&&(a.visibility??1)>.45);
  if(shoulders.length===2){const x=(shoulders[0].x+shoulders[1].x)*.5*w,y=(shoulders[0].y+shoulders[1].y)*.5*h;ctx.strokeStyle='rgba(168,250,255,.9)';ctx.lineWidth=2;ctx.beginPath();ctx.arc(x,y,10,0,Math.PI*2);ctx.moveTo(x-15,y);ctx.lineTo(x+15,y);ctx.moveTo(x,y-15);ctx.lineTo(x,y+15);ctx.stroke();}
  const pred=result.prediction?.[pi];if(pred){ctx.strokeStyle='rgba(255,255,255,.5)';ctx.beginPath();ctx.arc(pred.x*w,pred.y*h,7,0,Math.PI*2);ctx.stroke();}
  for(const a of p){if((a.visibility??1)<0.45)continue;ctx.beginPath();ctx.arc(a.x*w,a.y*h,4,0,Math.PI*2);ctx.fillStyle='#ff8bdc';ctx.fill();}
 }
 if(!result.poses.length){
  ctx.fillStyle='#ffffff';ctx.font='bold 18px Segoe UI,sans-serif';ctx.fillText('NO BODY DETECTED · CENTER YOUR UPPER BODY',12,28);
 }
 for(const d of result.detections||[]){
  const b=d.bbox;ctx.strokeStyle='#ffc16a';ctx.lineWidth=2;ctx.strokeRect(b.x*w,b.y*h,b.w*w,b.h*h);
  ctx.fillStyle='#ffc16a';ctx.font='14px sans-serif';ctx.fillText(d.name+' #'+d.id+' '+Math.round(d.score*100)+'%',b.x*w,Math.max(14,b.y*h-3));
 }
 for(const points of result.faces){
  const orient=faceOrientation(points);
  if(orient){ctx.fillStyle='#a8faff';ctx.font='13px sans-serif';ctx.fillText('HEAD '+orient.yaw+'° / EYE '+orient.gaze,points[10].x*w,points[10].y*h-16);}
  if(showMesh)lines(points,connections.mesh,'rgba(60,240,215,.34)',0.7);
  lines(points,connections.face,'#52ffe0',1.8);
 }
 for(const points of result.hands){
  lines(points,connections.hands,'rgba(35,117,255,.78)',9);
  lines(points,connections.hands,'#a7f8ff',3);
  for(let i=0;i<points.length;i++){const p=points[i];ctx.beginPath();ctx.arc(p.x*w,p.y*h,[4,3,3,3,4,3,3,3,7,3,3,3,7,3,3,3,7,3,3,3,7][i],0,Math.PI*2);ctx.fillStyle=i===0?'#75f5ff':([4,8,12,16,20].includes(i)?'#f8fbff':'#2979ff');ctx.shadowColor='#37dfff';ctx.shadowBlur=8;ctx.fill();ctx.shadowBlur=0;}
 }
}
export function jointAngles(p){
 if(!p)return {};
 function angle(a,b,c){
  const u=[a.x-b.x,a.y-b.y,a.z-b.z],v=[c.x-b.x,c.y-b.y,c.z-b.z];
  const d=Math.hypot(...u)*Math.hypot(...v);
  return d?Math.round(Math.acos(Math.max(-1,Math.min(1,u.reduce((s,n,i)=>s+n*v[i],0)/d)))*180/Math.PI):0;
 }
 return Object.fromEntries([['L elbow',11,13,15],['R elbow',12,14,16],['L knee',23,25,27],['R knee',24,26,28]].filter(([,a,b,c])=>[a,b,c].every(i=>p[i]&&(p[i].visibility??1)>=0.5)).map(([n,a,b,c])=>[n,angle(p[a],p[b],p[c])]));
}
export function drawWorld(canvas,p,edges,yaw){
 const ctx=canvas.getContext('2d'),w=canvas.width,h=canvas.height;
 ctx.clearRect(0,0,w,h);if(!p?.length)return;
 const scale=h*0.62;
 const q=p.map(a=>({x:w/2+(a.x*Math.cos(yaw)+a.z*Math.sin(yaw))*scale,y:h/2+a.y*scale,v:a.visibility??1}));
 ctx.strokeStyle='#51f5dd';ctx.lineWidth=2;ctx.beginPath();
 for(const {start,end} of edges){if(!q[start]||!q[end]||q[start].v<.18||q[end].v<.18)continue;ctx.moveTo(q[start].x,q[start].y);ctx.lineTo(q[end].x,q[end].y);}ctx.stroke();
 ctx.fillStyle='#ff8bdc';for(const a of q){if(a.v<.18)continue;ctx.beginPath();ctx.arc(a.x,a.y,2.5,0,Math.PI*2);ctx.fill();}
}

export function faceOrientation(face){
 if(!face||face.length<478)return null;
 const l=face[33],r=face[263],nose=face[1],dx=r.x-l.x,dy=r.y-l.y,span=Math.hypot(dx,dy);
 if(span<1e-5)return null;
 const mid={x:(l.x+r.x)/2,y:(l.y+r.y)/2};
 const yaw=Math.max(-1,Math.min(1,((nose.x-mid.x)*dx+(nose.y-mid.y)*dy)/(span*span)));
 const roll=Math.atan2(dy,dx)*180/Math.PI;
 const iris=(a,b)=>({x:face.slice(a,b).reduce((s,p)=>s+p.x,0)/(b-a),y:face.slice(a,b).reduce((s,p)=>s+p.y,0)/(b-a)});
 const gazeL=iris(468,473),gazeR=iris(473,478);
 return {yaw:Math.round(yaw*90),roll:Math.round(roll),gaze:Math.round((((gazeL.x+gazeR.x)/2-mid.x)/span)*100)};
}
