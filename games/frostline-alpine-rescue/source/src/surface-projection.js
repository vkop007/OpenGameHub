/** Sample actual rendered terrain triangles, not the smoother physics height.
 * Used for cosmetic tire contact only; does not modify handling/colliders. */
export function gridHeightSampler(xs,zs,yvals){
  const cols=xs.length, rows=zs.length;
  function cell(axis,value){
    let lo=0,hi=axis.length-1;
    while(hi-lo>1){const mid=(lo+hi)>>1;if(axis[mid]<=value)lo=mid;else hi=mid;}
    return lo;
  }
  return (x,z)=>{
    if(x<xs[0]||z<zs[0]||x>xs[cols-1]||z>zs[rows-1])return -Infinity;
    const i=cell(xs,x),j=cell(zs,z),u=(x-xs[i])/(xs[i+1]-xs[i]),v=(z-zs[j])/(zs[j+1]-zs[j]);
    const a=yvals[j*cols+i],b=yvals[j*cols+i+1],c=yvals[(j+1)*cols+i],d=yvals[(j+1)*cols+i+1];
    // Matches the a,c,b and b,c,d triangle diagonal in world.js.
    return u+v<=1?a+(b-a)*u+(c-a)*v:d+(c-d)*(1-u)+(b-d)*(1-v);
  };
}

/** Spatially index the road and plow-bank ribbon triangles; return topmost
 * rendered surface including the terrain. No per-contact scene raycasts. */
export function makeSurfaceProjector(terrainHeight,meshes,cellSize=12){
  const cells=new Map(),triangles=[];
  for(const mesh of meshes){
    const g=mesh.geometry,p=g.attributes.position.array,indices=g.index.array;
    for(let i=0;i<indices.length;i+=3){
      const a=3*indices[i],b=3*indices[i+1],c=3*indices[i+2];
      const ax=p[a],az=p[a+2],bx=p[b],bz=p[b+2],cx=p[c],cz=p[c+2];
      const denom=(bz-cz)*(ax-cx)+(cx-bx)*(az-cz);
      if(Math.abs(denom)<1e-8)continue;
      const id=triangles.length;
      triangles.push([ax,p[a+1],az,bx,p[b+1],bz,cx,p[c+1],cz,1/denom]);
      for(let x=Math.floor(Math.min(ax,bx,cx)/cellSize);x<=Math.floor(Math.max(ax,bx,cx)/cellSize);x++)
        for(let z=Math.floor(Math.min(az,bz,cz)/cellSize);z<=Math.floor(Math.max(az,bz,cz)/cellSize);z++){
          const key=`${x},${z}`;let list=cells.get(key);if(!list){list=[];cells.set(key,list);}list.push(id);
        }
    }
  }
  return (x,z)=>{
    let height=terrainHeight(x,z);
    const list=cells.get(`${Math.floor(x/cellSize)},${Math.floor(z/cellSize)}`);
    if(list)for(const id of list){
      const [ax,ay,az,bx,by,bz,cx,cy,cz,inv]=triangles[id];
      const u=((bz-cz)*(x-cx)+(cx-bx)*(z-cz))*inv;
      const v=((cz-az)*(x-cx)+(ax-cx)*(z-cz))*inv;
      const w=1-u-v;
      if(u>=-1e-5&&v>=-1e-5&&w>=-1e-5)height=Math.max(height,u*ay+v*by+w*cy);
    }
    return height;
  };
}
