import assert from 'node:assert/strict';
import {hasFinishedRecord} from '../app/music-vinyl.js';
const media=(ranges,ended=true,duration=242)=>({duration,ended,played:{length:ranges.length,start:i=>ranges[i][0],end:i=>ranges[i][1]}});
const cases=[
 [[ [0,242] ],true,242,true],
 [[ [0,120],[120,242] ],true,242,true],
 [[ [0,241.99] ],true,242,true],
 [[ [0,30] ],false,242,false],
 [[ [241,242] ],true,242,false],
 [[ [0,20],[240,242] ],true,242,false],
 [[ [0,120],[121,242] ],true,242,false],
 [[],true,242,false],
 [[[0,30]],true,30,true],
 [[[0,30]],false,30,false],
 [[[0,30]],true,Infinity,false]
];
for(const [ranges,ended,duration,expected] of cases)assert.equal(hasFinishedRecord(media(ranges,ended,duration)),expected,JSON.stringify({ranges,ended,duration}));
console.log(cases.length+' listening completion checks passed');