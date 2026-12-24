import test from 'node:test';
import assert from 'node:assert/strict';
import {adaptiveSmoothLandmark,jointAngles,torsoPoints} from '../landmarks.js';
test('joint angles and derived torso use spatial coordinates',()=>{
 const p=Array.from({length:33},()=>({x:0,y:0,z:0,visibility:1}));
 p[11]={x:0,y:0,z:0};p[13]={x:1,y:0,z:0};p[15]={x:1,y:1,z:0};
 p[12]={x:2,y:0,z:0};p[23]={x:0,y:2,z:0};p[24]={x:2,y:2,z:0};
 assert.equal(jointAngles(p)['L elbow'],90);
 assert.equal(torsoPoints(p).length,4);
 assert.equal(torsoPoints(p)[0].x,1);
});
test('adaptive smoothing reacts more strongly to fast landmark movement',()=>{
 const previous={x:.4,y:.5,z:0,visibility:1};
 const still=adaptiveSmoothLandmark(previous,{...previous});
 const fast=adaptiveSmoothLandmark(previous,{x:.6,y:.5,z:0,visibility:1});
 assert.ok(fast.weight>still.weight);
 assert.ok(fast.point.x>still.point.x);
 assert.ok(fast.weight<=.92);
});
