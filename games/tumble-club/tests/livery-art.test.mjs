import {test} from "node:test";
import assert from "node:assert/strict";
import {LIVERY_WIDTH,LIVERY_HEIGHT,LIVERY_FINISH,racerBibNumber,paintRaceLivery} from "../src/game/liveryArt.ts";
import {CHARACTERS} from "../src/game/core.ts";
test("all original racer numbers and art remain within one existing texture",()=>{
 assert.equal(LIVERY_WIDTH,512);assert.equal(LIVERY_HEIGHT,256);
 const labels=CHARACTERS.map((_,i)=>racerBibNumber(i+1));
 assert.deepEqual(labels,["01","02","03","04","05","06","07","08"]);assert.equal(racerBibNumber(NaN),"01");
});
test("actual paint instructions use larger contrasting race bib and complete seamless backing without external imagery",()=>{
 for(const [index,def] of CHARACTERS.entries()){
  const events=[];const ctx=new Proxy({},{
   get(target,prop){
    if(prop==="createLinearGradient")return (...args)=>{events.push(["gradient",...args]);return {addColorStop:(...a)=>events.push(["stop",...a])};};
    if(prop==="fillText")return (...args)=>events.push(["text",target.font,target.fillStyle,...args]);
    if(prop==="fillRect")return (...args)=>events.push(["rect",target.fillStyle,...args]);
    if(prop==="roundRect")return (...args)=>events.push(["roundRect",target.fillStyle,...args]);
    return (...args)=>events.push([prop,...args]);
   },set(target,prop,v){target[prop]=v;return true;}
  });
  paintRaceLivery(ctx,def,index+1);
  assert.ok(events.some(x=>x[0]==="rect"&&x[2]===0&&x[3]===0&&x[4]===512&&x[5]===256));
  assert.ok(events.some(x=>x[0]==="roundRect"&&x[1]==="#173b46"));
  assert.deepEqual(events.find(x=>x[0]==="text"),["text","bold 44px Fredoka, sans-serif","#fff9ec",racerBibNumber(index+1),0,4]);
  assert.ok(!events.some(x=>x[0]==="drawImage"));
 }
});
test("satin shell retains positive physical highlights without new pass",()=>{
 assert.deepEqual(LIVERY_FINISH,{roughness:.47,clearcoat:.26,clearcoatRoughness:.33,sheen:.10});
});
