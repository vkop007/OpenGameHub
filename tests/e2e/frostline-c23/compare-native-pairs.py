import sys,pathlib,json
from PIL import Image, ImageDraw
import numpy as np
root=pathlib.Path(sys.argv[1]);report=json.loads((root/'report.json').read_text());results=[]
for c in report['cases']:
 assert len(c['frames'])==2
 a,b=c['frames'];x=np.asarray(Image.open(root/a['filename']).convert('RGB'),dtype=np.int16);y=np.asarray(Image.open(root/b['filename']).convert('RGB'),dtype=np.int16);assert x.shape==y.shape
 delta=np.abs(x-y).astype(np.float32).mean(axis=2);h,w=delta.shape
 def mask(polygons):
  im=Image.new('1',(w,h));draw=ImageDraw.Draw(im)
  for q in polygons:draw.polygon([tuple(p) for p in q],fill=1)
  return np.asarray(im,dtype=bool)
 def stat(m):
  vals=delta[m];return {'pixels':int(m.sum()),'meanAbsoluteRGBCodes':float(vals.mean()) if len(vals) else None,'p95RGBCodes':float(np.percentile(vals,95)) if len(vals) else None,'pctAbove5':float((vals>5).mean()*100) if len(vals) else None}
 projection=c['setup']['projectedShoulder'];change=mask(projection['changedShoulder']);join=mask(projection['finalJoin']);center=mask(projection['centralLane'])&~change
 results.append({'view':c['view'],'fullFrame':stat(np.ones((h,w),dtype=bool)),'projectedChangedShoulder':stat(change),'projectedFinalJoin':stat(join),'projectedCenterLane':stat(center),'outsideProjectedChangedShoulder':stat(~change)})
print(json.dumps({'scope':'pixel difference of actual native A/B PNGs, projected source polygons only (no depth/occlusion guarantee and excludes partially clipped polygons); exact visual QA needs side-by-side manual inspection, diagnostic not an automated pass threshold.', 'results':results},indent=2))
