"""Bake static ambient visibility for the exported villa. Run after export_model.py.

Large flat surfaces get planar lightmaps. Small details interpolate visibility
along a grey ramp in the same atlas, so the runtime only needs one AO sampler.
"""
import io
import json
import struct
from pathlib import Path
import numpy as np
from scipy.spatial.transform import Rotation
from scipy.ndimage import gaussian_filter
from PIL import Image
from embreex.rtcore_scene import EmbreeScene
from embreex.mesh_construction import TriangleMesh

root = Path(__file__).resolve().parents[1]
path = root/'site/files/golden-ray-villa.glb'
raw = path.read_bytes()
length = struct.unpack_from('<I', raw, 12)[0]
g = json.loads(raw[20:20+length])
binary = raw[28+length:]
if any('occlusionTexture' in m for m in g['materials']):
    raise ValueError('Export a fresh GLB before baking')
views, acc = g['bufferViews'], g['accessors']
types = {5126:'<f4', 5123:'<u2', 5125:'<u4'}
def read(index):
    a = acc[index]
    v = views[a['bufferView']]
    return np.frombuffer(binary, dtype=types[a['componentType']], count=v['byteLength']//np.dtype(types[a['componentType']]).itemsize,
                         offset=v.get('byteOffset',0)).reshape(a['count'],-1)

# Blender reuses equal accessors for different mesh primitives. Split them
# before editing geometry so that UV seams never change a sibling mesh.
seen = set()
for m in g['meshes']:
    for p in m['primitives']:
        for mapping, keys in [(p,['indices']), (p['attributes'],p['attributes'].keys())]:
            for key in keys:
                a=mapping[key]
                if a in seen:
                    mapping[key]=len(acc)
                    src=acc[a]
                    acc.append(dict(src,bufferView=len(views)))
                    views.append(views[src['bufferView']].copy())
                seen.add(a)
parts, triangles, charts = [], [], []
for node in g['nodes']:
    if 'mesh' not in node: continue
    mat = Rotation.from_quat(node.get('rotation',[0,0,0,1])).as_matrix() * node.get('scale',[1,1,1])
    name = node['name']
    for p in g['meshes'][node['mesh']]['primitives']:
        attrs = p['attributes']
        pos = read(attrs['POSITION']) @ mat.T + node.get('translation',[0,0,0])
        norm = read(attrs['NORMAL']) @ np.linalg.inv(mat)
        norm /= np.maximum(np.linalg.norm(norm,axis=1,keepdims=True),.00001)
        ids = read(p['indices']).reshape(-1,3)
        tri = pos[ids]
        triangles.append(tri)
        part = dict(prim=p, pos=pos, norm=norm, ids=ids, charts=[], name=name)
        parts.append(part)
        # Ignore slim bevels, loose foliage and the internal faces of the foundation.
        if name.startswith(('Site plinth','Ten-corner mapped ground','Tile bed','Raised covered','Widened lobby floor','Limestone terrace tile','Glazing recess','Door shadow','Recessed soffit')): continue
        cross = np.cross(tri[:,1]-tri[:,0],tri[:,2]-tri[:,0])
        axes = np.argmax(abs(cross),axis=1)
        for axis in range(3):
            ix = np.flatnonzero((axes==axis)&(abs(cross[:,axis])>.011)&(np.ptp(tri[:,:,axis],axis=1)<.0001))
            if not len(ix):continue
            sign = np.sign(cross[ix,axis])*np.sign(np.linalg.det(mat))
            groups = np.round(tri[ix,0,axis]*1000)+sign*100000
            for group in np.unique(groups):
                faces = ix[groups==group]
                normal = np.eye(3)[axis]*np.sign(group)
                axes2 = [i for i in range(3) if i!=axis]
                coord = tri[faces][:,:,axes2]
                low = coord.min(axis=(0,1))
                delta = coord.max(axis=(0,1))-low
                if min(delta)<.04:continue
                if normal[1]<0 and tri[faces[0],0,1]<.5:continue
                if delta.prod()>.5 and (abs(cross[faces,axis]).sum() < delta.prod()*.12):continue
                density = 38
                if name.startswith(('Ten-corner','Perimeter wall','Ground perimeter','Pavilion white upper')):density=12
                if delta.prod()>160:density=11
                if name.startswith('Paved hotel'):density=24
                if name.startswith(('Boundary wall','Low rear','Rear garden lawn','Grass verge','Rear planting','Garden coping','Garden wall plinth','Garden pier','Rear boundary')):density=18
                if name.startswith('Continuous mapped'):density=16
                dims = np.ceil(delta*density).astype(int)+1
                chart = dict(axes=axes2,n=normal,axis=axis,d=tri[faces[0],0,axis],low=low,delta=delta,faces=faces,
                             uv=(coord-low)/delta, dims=dims)
                part['charts'].append(chart)
                charts.append(chart)

# Pack charts with a replicated texel border.
size=2048
while True:
    x,y,h=0,16,0
    for c in sorted(charts,key=lambda c:-c['dims'][1]):
        w,ht=c['dims']+6
        if x+w>size:
            y+=h
            x=h=0
        c['offset']=np.array([x+3,y+3])
        h=max(ht,h)
        x+=w
    if y+h<=size:break
    size+=512
print('Atlas',size,len(charts),'charts,',sum(np.prod(c['dims']) for c in charts),'points',flush=True)
atlas=np.zeros((size,size),np.uint8)
atlas[:16,:]=np.clip((np.arange(size)-4)/4,0,255).astype('u1')
# Approximate the diffuse light bounced from nearby sunlit surfaces.
reflectance=[]
for part,tri in zip(parts,triangles):
    mat=g['materials'][part['prim']['material']]
    rgb=mat['pbrMetallicRoughness'].get('baseColorFactor',[1,1,1,1])[:3]
    energy=.64*np.dot(rgb,[.25,.6,.15])
    if 'grass' in mat['name'] or 'lawn' in mat['name']: energy=.18
    reflectance.extend([energy]*len(tri))
reflectance=np.array(reflectance,'f')
sun=np.array([-17,23,12],'f')
sun/=np.linalg.norm(sun)
scene=EmbreeScene()
mesh=TriangleMesh(scene,np.vstack(triangles).astype('f'))
rng=np.random.default_rng(19)

def visibility(x,n,samples):
    # Golden-angle cosine-weighted samples with a random azimuth per point.
    result=np.empty(len(x),'f')
    for i in range(0,len(x),16000):
        p=x[i:i+16000].astype('f')
        z=n[i:i+16000].astype('f')
        u=np.cross(z, np.eye(3,dtype='f')[np.argmin(abs(z),axis=1)])
        u/=np.maximum(np.linalg.norm(u,axis=1,keepdims=True),1e-5)
        v=np.cross(z,u)
        seq=np.arange(samples,dtype='f')
        r=(seq+.5)/samples
        a=rng.uniform(0,6.283,(len(z),1)).astype('f')+seq*2.399963
        rays=(u[:,None]*np.cos(a)[:,:,None]+v[:,None]*np.sin(a)[:,:,None])*np.sqrt(r)[None,:,None]+z[:,None]*np.sqrt(1-r)[None,:,None]
        origin=np.repeat(p+z*.002,samples,axis=0)
        rays=rays.reshape(-1,3)
        query=scene.run(origin,rays,output=1)
        d=query['tfar']
        # Sky illumination, short-range occlusion and bounced light.
        sky=(d>60)
        d=np.clip(d,0,40)
        s=.065+.29*(1-np.exp(-d*2.7))+.20*(1-np.exp(-d*.16))
        s+=sky*(.45+.25*rays[:,1])
        ng=query['Ng']
        ng/=np.maximum(np.linalg.norm(ng,axis=1,keepdims=True),1e-10)
        ng[(ng*rays).sum(axis=1)>0]*=-1
        cosine=(ng*sun).sum(axis=1)
        mask=(cosine>0)&(~sky)
        if mask.any():
            point=origin[mask]+rays[mask]*d[mask,None]+ng[mask]*.003
            light=scene.run(point,np.tile(sun,(len(point),1)),query='DISTANCE')>50
            s[mask]+=1.45*light*cosine[mask]*reflectance[query['primID'][mask]]
        s=np.minimum(s.reshape(-1,samples),1.65)
        result[i:i+len(p)]=np.minimum(s.mean(axis=1),1.)
    return result

def bake_charts(batch):
    points,normals=[],[]
    for c in batch:
        w,h=c['dims']
        a,b=np.meshgrid(np.linspace(0,1,w),np.linspace(0,1,h))
        pts=np.zeros((w*h,3),'f')
        pts[:,c['axis']]=c['d']
        pts[:,c['axes']]=c['low']+c['delta']*np.column_stack([a.ravel(),b.ravel()])
        points.append(pts)
        normals.append(np.tile(c['n'],(len(pts),1)))
    values=visibility(np.vstack(points),np.vstack(normals),42)
    i=0
    for c in batch:
        w,h=c['dims']
        x,y=c['offset']
        val=gaussian_filter(values[i:i+w*h].reshape(h,w),1.14,mode='nearest')
        atlas[y-3:y+h+3,x-3:x+w+3]=np.pad(255*val,3,mode='edge').astype('u1')
        i+=w*h
for j in range(0,len(charts),120):
    bake_charts(charts[j:j+120])
    print('Baked',j+120,flush=True)

vals=visibility(np.vstack([p['pos'] for p in parts]),np.vstack([p['norm'] for p in parts]),18)
print('Vertex samples',len(vals),flush=True)
# Rebuild buffers with extra vertices only at UV seams.
out=bytearray()
def append(blob):
    start=len(out)
    out.extend(blob)
    out.extend(b'\0'*(-len(out)%4))
    return {'buffer':0,'byteOffset':start,'byteLength':len(blob)}
for img in g['images']:
    i=img['bufferView']
    v=views[i]
    start=v['byteOffset']
    views[i]=append(binary[start:start+v['byteLength']])
idx=0
for part in parts:
    p=part['prim']
    ids=part['ids'].copy()
    if len(part['pos'])*2 > 65535:
        ids=ids.astype('<u4')
        acc[p['indices']]['componentType']=5125
    total=len(part['pos'])
    v=vals[idx:idx+total]
    idx+=total
    if 'curtain' in part['name']:v=.68+.31*v
    if any(k in part['name'] for k in ('foliage','leaf','leaflets','Bamboo leaves')):v=.15+.84*v
    tex=[np.column_stack([4.5+1020*v,np.full(total,8)])]
    dup=[np.arange(total)]
    for c in part['charts']:
        sel=c['faces']
        indices,first,inv=np.unique(ids[sel].ravel(),return_index=True,return_inverse=True)
        dup.append(indices)
        tex.append(.5+c['offset']+c['uv'].reshape(-1,2)[first]*(c['dims']-1))
        ids[sel]=total+inv.reshape(-1,3)
        total+=len(indices)
    remap=np.concatenate(dup)
    for a in list(p['attributes'].values())+[p['indices']]:
        spec=acc[a]
        if a==p['indices']:
            data=ids.reshape(-1,1)
            spec['max']=[int(ids.max())]
            spec['min']=[int(ids.min())]
        else:data=read(a)[remap]
        spec['count']=len(data)
        views[spec['bufferView']]=dict(append(data.tobytes()),target=34963 if a==p['indices'] else 34962)
    mat=g['materials'][p['material']]
    mat['occlusionTexture']=dict(index=len(g['textures']),texCoord=1)
    p['attributes'].setdefault('TEXCOORD_0',len(acc))
    p['attributes']['TEXCOORD_1']=len(acc)
    acc.append(dict(type='VEC2',count=total,componentType=5123,normalized=True,bufferView=len(views)))
    views.append(dict(append(np.rint(np.vstack(tex)*65535/size).astype('<u2').tobytes()),target=34962))
stream=io.BytesIO()
Image.fromarray(atlas).save(stream,format='PNG',optimize=True)
g['images'].append(dict(name='Villa ambient visibility',mimeType='image/png',bufferView=len(views)))
views.append(append(stream.getvalue()))
g['samplers'].append(dict(magFilter=9729,minFilter=9729,wrapS=33071,wrapT=33071))
g['textures'].append(dict(source=len(g['images'])-1,sampler=len(g['samplers'])-1))
# Store tangent space in the GLB for viewers that cannot derive it on load.
# Geometry has already been split at UV seams by the Blender exporter.
binary=bytes(out)
def unit(v):
    return v/np.maximum(np.linalg.norm(v,axis=1,keepdims=True),1e-15)

def tangent_frame(p):
    attr=p['attributes']
    normal=read(attr['NORMAL']).astype(float)
    idx=read(p['indices']).reshape(-1,3)
    xyz=read(attr['POSITION'])[idx].astype(float)
    uv=read(attr['TEXCOORD_0'])[idx].astype(float)
    a,b=(xyz[:,1]-xyz[:,0]),(xyz[:,2]-xyz[:,0])
    s,t=(uv[:,1]-uv[:,0]),(uv[:,2]-uv[:,0])
    sign=np.sign(s[:,0]*t[:,1]-s[:,1]*t[:,0])[:,None]
    t1=sign*unit(t[:,1,None]*a-s[:,1,None]*b)
    t2=sign*unit(s[:,0,None]*b-t[:,0,None]*a)
    u,v=np.zeros_like(normal),np.zeros_like(normal)
    for i in idx.T:
        np.add.at(u,i,t1)
        np.add.at(v,i,t2)
    u-=normal*(normal*u).sum(axis=1,keepdims=True)
    bad=np.linalg.norm(u,axis=1)<1e-7
    fallback=np.eye(3)[np.argmin(np.abs(normal[bad]),axis=1)]
    u[bad]=np.cross(normal[bad],fallback)
    u=unit(u)
    hand=np.where((np.cross(normal,u)*v).sum(axis=1)<0,-1.,1.)
    return np.column_stack([u,hand]).astype('<f4')

for m in g['meshes']:
    for p in m['primitives']:
        if 'normalTexture' not in g['materials'][p['material']]:continue
        data=tangent_frame(p)
        p['attributes']['TANGENT']=len(acc)
        acc.append(dict(type='VEC4',count=len(data),componentType=5126,bufferView=len(views)))
        views.append(dict(append(data.tobytes()),target=34962))
g['buffers'][0]['byteLength']=len(out)
meta=json.dumps(g,separators=(',',':')).encode()
meta+=b' '*(-len(meta)%4)
temp = path.with_suffix(".tmp")
temp.write_bytes(struct.pack('<4s4I',b'glTF',2,28+len(meta)+len(out),len(meta),0x4e4f534a)+meta+struct.pack('<I4s',len(out),b'BIN\0')+out)
temp.replace(path)
