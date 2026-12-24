import test from 'node:test';
import assert from 'node:assert/strict';
import {jointAngles,torsoPoints} from '../landmarks.js';
test('joint angles and derived torso use spatial coordinates',()=>{
 const p=Array.from({length:33},()=>({x:0,y:0,z:0,visibility:1}));
 p[11]={x:0,y:0,z:0};p[13]={x:1,y:0,z:0};p[15]={x:1,y:1,z:0};
 p[12]={x:2,y:0,z:0};p[23]={x:0,y:2,z:0};p[24]={x:2,y:2,z:0};
 assert.equal(jointAngles(p)['L elbow'],90);
 assert.equal(torsoPoints(p).length,4);
 assert.equal(torsoPoints(p)[0].x,1);
});
