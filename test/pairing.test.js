import test from 'node:test';
import assert from 'node:assert/strict';
import {pack,unpack,gathered} from '../pairing.js';
test('compressed pairing data round trips',async()=>{
 const value={type:'offer',sdp:'v=0\r\na=example:camera\r\n'};
 const encoded=await pack(value);
 assert.match(encoded,/^[A-Za-z0-9_-]+$/);
 assert.deepEqual(await unpack(encoded),value);
});
test('completed ICE gathering resolves',async()=>{
 await gathered({iceGatheringState:'complete'});
});
test('invalid pairing data is rejected',async()=>{
 await assert.rejects(()=>unpack('invalid'));
});
