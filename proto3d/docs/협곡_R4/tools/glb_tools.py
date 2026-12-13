import json,struct
from pathlib import Path
import numpy as np
DT={5120:'i1',5121:'u1',5122:'<i2',5123:'<u2',5125:'<u4',5126:'<f4'}
SZ={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4,'MAT4':16}
def load(file):
 b=Path(file).read_bytes();n=struct.unpack_from('<I',b,12)[0];j=json.loads(b[20:20+n]);off=20+n+8
 def acc(i):
  a=j['accessors'][i];v=j['bufferViews'][a['bufferView']];dt=np.dtype(DT[a['componentType']]);cols=SZ[a['type']];start=off+v.get('byteOffset',0)+a.get('byteOffset',0);stride=v.get('byteStride',cols*dt.itemsize)
  x=np.ndarray((a['count'],cols),dtype=dt,buffer=b,offset=start,strides=(stride,dt.itemsize)).copy()
  if a.get('normalized')and a['componentType']!=5126:x=x.astype(float)/np.iinfo(dt).max
  return x[:,0]if cols==1 else x
 out=[]
 for node in j['nodes']:
  if 'mesh'not in node:continue
  assert not any(k in node for k in ['rotation','matrix','scale']),node
  pp=[]
  for q in j['meshes'][node['mesh']]['primitives']:
   a={k:acc(i)for k,i in q['attributes'].items()};a['POSITION']=a['POSITION'].astype(float)+np.array(node.get('translation',[0,0,0]));idx=acc(q['indices']).astype(int)if'indices'in q else np.arange(len(a['POSITION']));pp.append({'attributes':a,'triangles':idx.reshape(-1,3)})
  out.append({'name':node.get('name',''),'primitives':pp})
 return out
def zup(p):return np.column_stack((p[:,0],-p[:,2],p[:,1]))
def mainmesh(file):
 m=load(file)[0];q=m['primitives'][0];p=zup(q['attributes']['POSITION']);return m['name'],p,q['triangles']
def signature(file,name=None,below=None):
 out=[]
 for m in load(file):
  if name is not None and m['name']!=name:continue
  for q in m['primitives']:
   p=zup(q['attributes']['POSITION']);t=p[q['triangles']]
   if below is not None:t=t[np.max(t[:,:,2],axis=1)<below]
   for tri in t:
    out.append(tuple(sorted(tuple(np.round(v,5))for v in tri)))
 return sorted(out)
