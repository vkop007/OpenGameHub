/** Truthful startup phases, driven exclusively by real initialization work.
 * No percentage, fake countdown, elapsed-time advancement or extra asset.
 * A resolved group may use the existing authored loader fallback; a rejected
 * critical group never gets counted as successful or advances the phase. */
const PHASES=Object.freeze([
 Object.freeze({id:'startup',title:'Checking local game files',detail:'Preparing the engine and asset catalog.'}),
 Object.freeze({id:'lighting',title:'Preparing night lighting',detail:'Loading the original night environment and reflections.'}),
 Object.freeze({id:'assets',title:'Preparing the world assets',detail:'Loading and decoding the local textures, characters and models.'}),
 Object.freeze({id:'assembly',title:'Assembling the forest maze',detail:'Building the rooms, doors, routes, characters and interactions.'}),
 Object.freeze({id:'graphics',title:'Preparing the first frame',detail:'Compiling visible materials and rendering the first real view.'})
]);
const indexOf=id=>PHASES.findIndex(phase=>phase.id===id);
export function createBootProgress(doc,host=globalThis){
 const panel=doc.getElementById('boot-loading'),label=doc.getElementById('boot-phase'),detail=doc.getElementById('boot-detail'),step=doc.getElementById('boot-step'),count=doc.getElementById('boot-count'),brief=doc.getElementById('mission-briefing'),button=doc.getElementById('start-btn');
 const bars=Array.from(panel?.querySelectorAll('[data-boot-bar]')||[]);
 let index=0,completed=0,total=0,finished=false;
 const stopped=()=>finished||host.__BOOT_FAILED===true;
 const snapshot=()=>({phase:finished?'ready':PHASES[index].id,stage:index+1,stages:PHASES.length,completed,total,finished});
 function update(){
  if(stopped())return;
  const phase=PHASES[index];
  if(panel){panel.dataset.phase=phase.id;panel.dataset.completed=String(completed);panel.dataset.total=String(total);}
  if(label)label.textContent=phase.title;
  if(detail)detail.textContent=phase.detail;
  if(step)step.textContent=`Stage ${index+1} / ${PHASES.length}`;
  if(count){count.hidden=index!==2||total===0;count.textContent=total>0?`${completed} / ${total} asset groups prepared`:'';}
  bars.forEach((bar,i)=>{bar.dataset.state=i<index?'complete':i===index?'current':'waiting';});
 }
 function setPhase(id,assetTotal=0){
  const next=indexOf(id);
  if(stopped()||next<index||next<0||next>index+1) return false;
  if(index===2&&next>2&&completed<total)return false;
  if(next===2){
   if(!Number.isInteger(assetTotal)||assetTotal<0)throw RangeError('Invalid boot asset-group count');
   // Do not reset a group count already in flight, even on duplicate call.
   if(index===2&&total!==0&&assetTotal!==total)return false;
   total=assetTotal||total;
  }
  index=next;update();return true;
 }
 function trackGroup(promise){
  return Promise.resolve(promise).then(value=>{
   if(!stopped()&&index===2&&completed<total){completed++;update();}
   return value;
  });
 }
 function finish(){
  if(stopped()||host.__READY!==true||index!==4)return false;
  finished=true;
  if(panel){panel.dataset.phase='ready';panel.hidden=true;}
  if(brief)brief.hidden=false;
  if(button){button.disabled=false;button.textContent='Enter the Forest';}
  return true;
 }
 update();
 return {setPhase,trackGroup,finish,snapshot};
}
// Give the browser a real task boundary before a long synchronous assembly
// or shader compile. No animation-frame dependency (including hidden iframe),
// artificial countdown or delayed progress increments.
export const yieldBootTask=()=>new Promise(resolve=>setTimeout(resolve,0));
