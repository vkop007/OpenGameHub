import test from 'node:test';
import assert from 'node:assert/strict';
import {chooseFrostlineBacking,applyFrostlineBacking} from '../src/pixel-budget.js';
const tiers=[{cap:1.5,budget:2750000},{cap:1.1,budget:1600000},{cap:.8,budget:800000}];
const limits={maxWidth:16384,maxHeight:16384};
function old(w,h,wanted,cap,budget){return Math.round(Math.min(Math.max(Math.min(wanted,cap,Math.sqrt(budget/(w*h))),.5),cap)*100)/100;}
function check(p){
 assert.equal(Math.floor(p.logicalWidth*p.pixelRatio),p.backingWidth);
 assert.equal(Math.floor(p.logicalHeight*p.pixelRatio),p.backingHeight);
 assert(p.backingWidth>=1&&p.backingHeight>=1);
 assert(p.pixels===p.backingWidth*p.backingHeight&&p.pixels<=p.budget&&p.backingWidth<=p.maxWidth&&p.backingHeight<=p.maxHeight,JSON.stringify(p));
}
test('ordinary supported manual quality exact old DPR and physical dimensions preserved',()=>{
 for(const [w,h] of [[390,220],[480,270],[960,540],[1280,720],[1536,864]])for(const {cap,budget} of tiers)for(const desired of [1,1.25,2,3]){
  const p=chooseFrostlineBacking(w,h,desired,cap,budget,limits),r=old(w,h,desired,cap,budget);check(p);
  if(Math.floor(w*r)*Math.floor(h*r)<=budget){assert.equal(p.reason,'legacy-safe');assert.equal(p.pixelRatio,r);assert.equal(p.logicalWidth,w);assert.equal(p.logicalHeight,h);}
 }
 const compact=chooseFrostlineBacking(390,220,1,.8,800000,limits);assert.deepEqual([compact.backingWidth,compact.backingHeight],[312,176]);
});
test('huge CSS and upward hundredth rounding never exceed exact physical tier budget',()=>{
 const huge=chooseFrostlineBacking(3712,2088,2,.8,800000,limits);check(huge);assert(huge.waivedFloor&&huge.pixelRatio<.5);assert.equal(old(3712,2088,2,.8,800000),.5);
 const round=chooseFrostlineBacking(1920,1080,2,1.1,1600000,limits);check(round);assert.equal(old(1920,1080,2,1.1,1600000),.88);assert(round.pixelRatio<.88&&round.pixels<=1600000);
 for(const {cap,budget} of tiers)check(chooseFrostlineBacking(7680,4320,3,cap,budget,limits));
});
test('strict actual per-axis capability and a nonzero extreme aspect fallback',()=>{
 const p=chooseFrostlineBacking(10000,2000,2,1.5,2750000,{maxWidth:2048,maxHeight:4096});check(p);assert(p.backingWidth<=2048);
 const narrow=chooseFrostlineBacking(1,1000000,2,.8,800000,{maxWidth:4096,maxHeight:4096});check(narrow);assert.equal(narrow.backingWidth,1);assert(narrow.backingHeight<=4096);
 assert.throws(()=>chooseFrostlineBacking(0,540,1,.8,800000));assert.throws(()=>chooseFrostlineBacking(390,220,0,.8,800000));assert.throws(()=>chooseFrostlineBacking(390,220,1,.8,0));
});
test('thousands of deterministic varied sizes and axes satisfy exact integer product including one-pixel extreme',()=>{
 let seed=44328;const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/2**32);
 for(let i=0;i<3000;i++){const tier=tiers[i%3],w=i%17===0?1:Math.floor(1+random()*50000),h=i%19===0?1:Math.floor(1+random()*50000),axes={maxWidth:Math.max(1,Math.floor(200+random()*16000)),maxHeight:Math.max(1,Math.floor(200+random()*16000))};check(chooseFrostlineBacking(w,h,.1+random()*4,tier.cap,tier.budget,axes));}
});
test('apply uses one atomic call normally, only synchronous safe bridge if Three width-first intermediate exceeds budget',()=>{
 const calls=[],allocations=[],renderer={w:390,h:220,dpr:1,domElement:{width:390,height:220},getSize(t){return t.set(this.w,this.h);},getPixelRatio(){return this.dpr;},setDrawingBufferSize(w,h,r){calls.push([w,h,r]);this.w=w;this.h=h;this.dpr=r;this.domElement.width=Math.floor(w*r);allocations.push(this.domElement.width*this.domElement.height);this.domElement.height=Math.floor(h*r);allocations.push(this.domElement.width*this.domElement.height);},setSize(){throw Error('stale-DPR allocation');},setPixelRatio(){throw Error('stale-size allocation');}};
 const vector={x:0,y:0,set(x,y){this.x=x;this.y=y;return this;}};
 for(const [w,h,t] of [[390,220,2],[3840,2160,2],[3840,2160,0],[960,540,0],[390,220,1],[1000,2500,0],[2500,1000,0],[2500,1000,2]]){
  const {cap,budget}=tiers[t],p=chooseFrostlineBacking(w,h,2,cap,budget,limits),before=calls.length,base=allocations.length,unsafe=p.backingWidth*renderer.domElement.height>budget;check(p);applyFrostlineBacking(renderer,p,vector);assert.equal(calls.length,before+(unsafe?2:1));if(unsafe)assert.deepEqual(calls[before],[1,1,1]);assert(allocations.slice(base).every(n=>n<=budget),allocations.slice(base));assert.equal(renderer.domElement.width,p.backingWidth);assert.equal(renderer.domElement.height,p.backingHeight);assert.equal(applyFrostlineBacking(renderer,p,vector),false);
 }
});
