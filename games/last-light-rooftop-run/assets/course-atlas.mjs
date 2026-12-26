import { COURSES, courseId } from './run-insights.mjs';

/*
 * Source-derived route anchors: existing bundle startPos/beaconPos and
 * build{Level2,Level3,}Checkpoints position + spawnPos. These are NOT a
 * reconstructed collision mesh, traversable path, or compass. The profile
 * shows checkpoint recovery elevations and longitudinal world coordinates.
 */
const anchor = (point, recovery = point) => Object.freeze({
  point: Object.freeze(point), recovery: Object.freeze(recovery)
});
const route = (start, gates, finish) => Object.freeze({
  start: anchor(start), gates: Object.freeze(gates.map(g=>anchor(g[0],g[1]))),
  finish: anchor(finish)
});
export const ROUTE_ATLAS = Object.freeze({
  1: route([0,30.05,4], [
    [[0,31.8,-30],[0,30.25,-29.5]],
    [[2.4,34,-78],[2.4,32.45,-78]],
    [[-.8,35.8,-119.5],[-.8,34.25,-119.5]],
    [[-.8,38,-165.5],[-.8,36.45,-165.5]],
    [[0,45.6,-229.5],[0,44.05,-229.5]]
  ], [0,56.5,-242]),
  2: route([0,44.05,6], [
    [[0,38.4,-58.8],[0,36.85,-58.8]],
    [[0,38.4,-125],[0,36.85,-125]],
    [[0,43,-172],[0,41.45,-172]],
    [[0,45.6,-214],[0,44.05,-214]],
    [[0,48.6,-264],[0,47.05,-264]]
  ], [0,68.5,-286]),
  3: route([0,54.05,6], [
    [[0,46.4,-61.5],[0,44.85,-61.5]],
    [[0,47.6,-96.5],[0,46.05,-96.5]],
    [[0,47.2,-140.5],[0,45.65,-140.5]],
    [[0,52.8,-203],[0,51.25,-203]],
    [[0,55.4,-259],[0,53.85,-259]],
    [[0,60.2,-310.5],[0,58.65,-310.5]]
  ], [0,82.5,-354])
});
const validPosition = p => Array.isArray(p) && p.length===3 && p.every(Number.isFinite);
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));

export function atlasProfile(id) {
  const key=courseId(id); if(!key)return null;
  const r=ROUTE_ATLAS[key], nodes=[r.start,...r.gates,r.finish];
  const z0=r.start.recovery[2], z1=r.finish.recovery[2];
  const elevations=nodes.map(a=>a.recovery[1]);
  // Reserve vertical room for player jump/fall displacement, not fabricated
  // terrain continuity. Profile uses one independent horizontal/vertical scale.
  const minY=Math.floor((Math.min(...elevations)-5)/10)*10;
  const maxY=Math.ceil((Math.max(...elevations)+5)/10)*10;
  return {route:r,nodes,z0,z1,minY,maxY,span:z0-z1,
    netHeight:r.finish.recovery[1]-r.start.recovery[1]};
}
export function plotPosition(profile, position, box={left:20,right:300,top:12,bottom:84}) {
  if(!profile||!validPosition(position))return null;
  const longitudinal=(profile.z0-position[2])/profile.span;
  const vertical=(position[1]-profile.minY)/(profile.maxY-profile.minY);
  return {
    x:box.left+clamp(longitudinal,0,1)*(box.right-box.left),
    y:box.bottom-clamp(vertical,0,1)*(box.bottom-box.top),
    offProfile:longitudinal<0||longitudinal>1||vertical<0||vertical>1,
    height:position[1], longitudinal:profile.z0-position[2]
  };
}
export function nextGateDistance(id, reached, playerPos) {
  const key=courseId(id);if(!key||!validPosition(playerPos)||!Number.isInteger(reached))return null;
  const r=ROUTE_ATLAS[key]; if(reached<0||reached>r.gates.length)return null;
  const target=(r.gates[reached]??r.finish).point;
  return Math.hypot(target[0]-playerPos[0],target[1]-playerPos[1],target[2]-playerPos[2]);
}
const NS='http://www.w3.org/2000/svg';
function elem(name,attrs={},text='') {
  const e=document.createElementNS(NS,name);
  for(const [k,v] of Object.entries(attrs))e.setAttribute(k,String(v));
  if(text)e.textContent=text; return e;
}
function setText(el,value){if(el.textContent!==value)el.textContent=value;}
const PLOT={left:24,right:298,top:16,bottom:84};

function drawProfile(svg,key,live) {
  const profile=atlasProfile(key), coords=profile.nodes.map(n=>plotPosition(profile,n.recovery,PLOT));
  svg.setAttribute('viewBox','0 0 320 112');
  const title=elem('title',{},COURSES[key].title+' · checkpoint anchor elevation profile');
  const desc=elem('desc',{},'Longitudinal start to beacon; vertical scale shows recovery and beacon heights. Dotted joins are schematic, not playable terrain.');
  const grid=elem('g',{class:'atlas-grid','aria-hidden':'true'});
  for(let i=0;i<=4;i++){
    const y=PLOT.top+i/4*(PLOT.bottom-PLOT.top),h=profile.maxY-i/4*(profile.maxY-profile.minY);
    grid.append(elem('line',{x1:PLOT.left,x2:PLOT.right,y1:y,y2:y}));
    if(i===0||i===4)grid.append(elem('text',{x:3,y:y+3,class:'atlas-axis-label'},Math.round(h)+'m'));
  }
  for(let i=0;i<=4;i++){
    const x=PLOT.left+i/4*(PLOT.right-PLOT.left);
    grid.append(elem('line',{x1:x,x2:x,y1:PLOT.top,y2:PLOT.bottom}));
  }
  const line=elem('polyline',{class:'atlas-route-line',points:coords.map(c=>c.x.toFixed(2)+','+c.y.toFixed(2)).join(' ')});
  const markers=coords.map((q,i)=>{
    const anchorLabel=i===0?'Launch':i===coords.length-1?'Beacon':COURSES[key].gates[i-1];
    const node=elem('g',{class:'atlas-node'+(i===0?' atlas-start':i===coords.length-1?' atlas-finish':''),'data-node':i});
    node.append(elem('title',{},anchorLabel+' · '+profile.nodes[i].recovery[1].toFixed(1)+' m elevation'));
    node.append(elem('circle',{cx:q.x,cy:q.y,r:i===0||i===coords.length-1?4:3.5}));
    const label=i===0?'S':i===coords.length-1?'B':String(i);
    // Number labels are separated vertically on the tight last climb.
    node.append(elem('text',{x:q.x,y:q.y-8,'text-anchor':'middle'},label));
    return node;
  });
  const axis=elem('g',{class:'atlas-axis-label'},'');
  axis.append(elem('text',{x:PLOT.left,y:104},'START'));
  axis.append(elem('text',{x:PLOT.right,y:104,'text-anchor':'end'},Math.round(profile.span)+'m · BEACON'));
  const player=elem('g',{class:'atlas-player',visibility:'hidden'});
  player.append(elem('circle',{cx:0,cy:0,r:6,class:'atlas-player-ring'}),elem('circle',{cx:0,cy:0,r:2.7,class:'atlas-player-core'}));
  svg.replaceChildren(title,desc,grid,line,...markers,axis,...(live?[player]:[]));
  return {profile,markers,player};
}

/** Only use existing 4Hz game observation loop; no RAF or GPU readback. */
export function createAtlasPresenter({briefSvg,briefMeta,liveSvg,liveCard,liveReadout,checkbox,hud,stats}) {
  let key=null, current=null, stateKey='', markerKey='';
  const update=(course,checkpoint,state,getPlayerPos)=>{
    const id=courseId(course); if(!id)return;
    if(id!==key){
      key=id;stateKey=markerKey='';
      const brief=drawProfile(briefSvg,key,false);
      setText(briefMeta,Math.round(brief.profile.span)+'m course axis · '+(brief.profile.netHeight>=0?'+':'')+Math.round(brief.profile.netHeight)+'m net elevation');
      current=drawProfile(liveSvg,key,true);
    }
    const c=checkpoint;
    const visible=checkbox.checked&&c?.total===current.profile.route.gates.length&&
      ['ready','running'].includes(state)&&!hud.classList.contains('hidden')&&
      stats.classList.contains('hidden');
    liveCard.classList.toggle('hidden',!visible);
    if(!visible){if(markerKey||current.player.getAttribute('visibility')!=='hidden')current.player.setAttribute('visibility','hidden');markerKey='';return;}
    const gateState=String(c.reached);
    if(stateKey!==gateState){
      stateKey=gateState;
      current.markers.forEach((m,i)=>{
        m.classList.toggle('reached',i===0||i<=c.reached);
        m.classList.toggle('next',i===c.reached+1);
      });
    }
    let p=null;try{p=getPlayerPos();}catch{}
    const q=plotPosition(current.profile,p,PLOT);
    const dist=nextGateDistance(key,c.reached,p);
    if(!q||dist===null){markerKey='';current.player.setAttribute('visibility','hidden');setText(liveReadout,'Position unavailable');return;}
    const marker=q.x.toFixed(1)+','+q.y.toFixed(1)+','+q.offProfile+','+Math.round(q.height)+','+Math.round(dist);
    if(marker===markerKey)return;
    markerKey=marker;
    current.player.setAttribute('visibility','visible');
    current.player.setAttribute('transform','translate('+q.x.toFixed(1)+' '+q.y.toFixed(1)+')');
    current.player.classList.toggle('off-profile',q.offProfile);
    setText(liveReadout,Math.round(q.height)+'m high · '+Math.round(dist)+'m direct to '+(c.reached===c.total?'beacon':'gate')+(q.offProfile?' · off profile':''));
  };
  return {update};
}
