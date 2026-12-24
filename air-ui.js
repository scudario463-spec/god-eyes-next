export function attachAirUI(view,canvas,onShape=()=>{}){
 const card=document.createElement('div');card.className='float-card';card.innerHTML='<header>SPATIAL PANEL <button data-action="min">−</button><button data-action="close">×</button></header><div>PINCH + MOVE<br>Two hands scale</div>';
 view.append(card);let visible=false,min=false,drag=null,lastDist=0,wasPinching=false,stroke=[],shapes=[],drawMode=false,pinchFrames=0,pinchLatch=false,fistFrames=0,drawing=false;
 const cursor=document.createElement('i');cursor.className='hand-cursor';view.append(cursor);
 const width=canvas.clientWidth,height=canvas.clientHeight;
 function point(p){
  const vw=view.clientWidth,vh=view.clientHeight,ar=canvas.width/canvas.height;
  let dw=vw,dh=vw/ar;if(dh>vh){dh=vh;dw=vh*ar;}
  return {x:(vw-dw)/2+p.x*dw,y:(vh-dh)/2+p.y*dh};
 }
 function draw(ctx){
  for(const shape of shapes){ctx.beginPath();shape.points.forEach((p,i)=>i?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y));if(shape.closed)ctx.closePath();ctx.strokeStyle='#ffb357';ctx.lineWidth=3;ctx.shadowColor='#ffb357';ctx.shadowBlur=12;ctx.stroke();ctx.shadowBlur=0;ctx.fillStyle='#ffdf93';ctx.font='16px sans-serif';ctx.fillText(shape.name,shape.points[0].x+5,shape.points[0].y-7);}
  if(stroke.length>1){ctx.beginPath();stroke.forEach((p,i)=>i?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y));ctx.strokeStyle='#ffb357';ctx.lineWidth=3;ctx.shadowColor='#ffb357';ctx.shadowBlur=12;ctx.stroke();ctx.shadowBlur=0;}
 }
 card.querySelector('[data-action=close]').onclick=()=>{visible=false;card.hidden=true;};
 card.querySelector('[data-action=min]').onclick=()=>{min=!min;card.classList.toggle('minimized',min);};
 function finishStroke(){
  if(stroke.length<=4){stroke=[];return;}
  const first=stroke[0],last=stroke.at(-1),closed=Math.hypot(first.x-last.x,first.y-last.y)<28;
  const xs=stroke.map(p=>p.x),ys=stroke.map(p=>p.y),bw=Math.max(...xs)-Math.min(...xs),bh=Math.max(...ys)-Math.min(...ys),ratio=bw/Math.max(1,bh);
  let name='Custom shape';
  if(closed&&ratio>.75&&ratio<1.3){
   const cx=(Math.min(...xs)+Math.max(...xs))/2,cy=(Math.min(...ys)+Math.max(...ys))/2;
   const radii=stroke.map(p=>Math.hypot(p.x-cx,p.y-cy)),avg=radii.reduce((a,b)=>a+b,0)/radii.length;
   const variation=Math.sqrt(radii.reduce((a,b)=>a+(b-avg)**2,0)/radii.length)/Math.max(1,avg);
   name=variation<.2?'Circle':'Rectangle';
  } else if(closed){
   const pts=stroke,corners=[];
   for(let i=0;i<pts.length;i++){
    const a=pts[(i+pts.length-5)%pts.length],b=pts[i],c=pts[(i+5)%pts.length];
    const u=[b.x-a.x,b.y-a.y],v=[c.x-b.x,c.y-b.y],den=Math.hypot(...u)*Math.hypot(...v);
    if(den&&Math.acos(Math.max(-1,Math.min(1,(u[0]*v[0]+u[1]*v[1])/den)))>.72)corners.push(b);
   }
   const unique=corners.filter((p,i)=>!corners.slice(0,i).some(q=>Math.hypot(q.x-p.x,q.y-p.y)<28));
   name=unique.length===3?'Triangle':unique.length===4?'Rectangle':'Custom shape';
  }
  shapes.push({points:stroke.slice(),closed,name});if(shapes.length>20)shapes.shift();onShape(name,shapes.length);stroke=[];
 }
 function update(result,ctx){
  const hands=result.hands||[],sides=result.handSides||[];
  for(let hi=0;hi<hands.length;hi++){
   const h=hands[hi],tip=h[8],pip=h[6],thumb=h[4],wrist=h[0];
   if(!tip||!pip)continue;
   const side=sides[hi],right=side==='Right';
   const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
   const extended=[8,12,16,20].map(i=>dist(h[i],wrist)>dist(h[i-2],wrist)*1.08);
   const fist=extended.every(x=>!x);
   const pinch=dist(thumb,tip)<.075;
   if(right&&pinch&&!pinchLatch){
    pinchFrames++;
    if(pinchFrames>=5){drawMode=!drawMode;pinchLatch=true;drawing=false;finishStroke();onShape(drawMode?'Draw mode on · point with right index':'Draw mode off',shapes.length);}
   }else if(right&&!pinch){pinchFrames=0;pinchLatch=false;}
   if(right&&fist&&drawMode){fistFrames++;if(fistFrames>=4){drawMode=false;drawing=false;finishStroke();onShape('Draw mode off',shapes.length);}}
   else if(right){fistFrames=0;}
   const indexUp=dist(tip,wrist)>dist(pip,wrist)*1.12;
   const curled=[12,16,20].every(i=>dist(h[i],wrist)<dist(h[i-2],wrist)*1.02);
   if(drawMode&&right&&indexUp&&curled&&!pinch){
    drawing=true;const x=tip.x*canvas.width,y=tip.y*canvas.height;
    if(!stroke.length||Math.hypot(x-stroke.at(-1).x,y-stroke.at(-1).y)>7)stroke.push({x,y});
   }else if(drawing){drawing=false;finishStroke();}
   const x=tip.x*canvas.width,y=tip.y*canvas.height;
   if(pinch&&visible){
    const pt=point(tip),r=view.getBoundingClientRect();
    if(!wasPinching){
     const target=document.elementFromPoint(r.left+pt.x,r.top+pt.y);
     if(target?.closest('.float-card button'))target.closest('.float-card button').click();
     const hit=(result.detections||[]).find(o=>tip.x>=o.bbox.x&&tip.x<=o.bbox.x+o.bbox.w&&tip.y>=o.bbox.y&&tip.y<=o.bbox.y+o.bbox.h);
     if(hit)card.querySelector('div').textContent='SELECTED '+hit.name.toUpperCase()+' #'+hit.id;
    }
    wasPinching=true;
    if(!drag&&pt.x>card.offsetLeft&&pt.x<card.offsetLeft+card.offsetWidth&&pt.y>card.offsetTop&&pt.y<card.offsetTop+card.offsetHeight)drag={x:pt.x-card.offsetLeft,y:pt.y-card.offsetTop};
    if(drag){card.style.left=(pt.x-drag.x)+'px';card.style.top=(pt.y-drag.y)+'px';}
   }else {drag=null;wasPinching=false;}
   cursor.style.left=point(tip).x+'px';cursor.style.top=point(tip).y+'px';
  }
  if(!hands.length){openFrames=0;fistFrames=0;if(drawing){drawing=false;finishStroke();}}
  if(hands.length>=2&&visible){
   const d=Math.hypot(hands[0][8].x-hands[1][8].x,hands[0][8].y-hands[1][8].y);
   if(lastDist&&d>.03)card.style.transform='scale('+Math.max(.65,Math.min(1.6,(parseFloat(card.dataset.scale)||1)*d/lastDist))+')';
   lastDist=d;
  }else lastDist=0;
  if(!visible&&hands.length===2&&hands.every(h=>Math.hypot(h[4].x-h[8].x,h[4].y-h[8].y)<.055)){
   visible=true;card.hidden=false;card.style.left='15px';card.style.top='15px';card.dataset.scale='1';
  }
  draw(ctx);
 }
 return {update,getShapes:()=>shapes,toggle:()=>{drawMode=!drawMode;drawing=false;finishStroke();onShape(drawMode?'Draw mode on · point with right index':'Draw mode off',shapes.length);},clear:()=>{shapes=[];stroke=[];drawing=false;onShape(drawMode?'Draw mode on · cleared':'Cleared',0);}};
}

