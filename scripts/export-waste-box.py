"""One-time web export of the registered USD (requires numpy, Pillow, usd-core).

Usage: python scripts/export-waste-box.py SOURCE.usda REGISTRATION.json
Run from the project root. The original scene/data bundle stays unchanged.
"""
import hashlib
import json
from pathlib import Path
import struct
import sys
from io import BytesIO
from zipfile import ZipFile, ZIP_STORED

import numpy as np
from PIL import Image
from pxr import Gf, Usd, UsdGeom, UsdShade

source, registration = map(Path, sys.argv[1:3])
registration = json.loads(registration.read_text(encoding='utf-8'))
assert hashlib.sha256(source.read_bytes()).hexdigest() == registration['asset_sha256']
folder = Path('scene/data')
scene = json.loads((folder/'scene.json').read_text(encoding='utf-8'))
assert registration['source_scene_sha256'] == scene['source_stage_sha256']
assert registration['source_map_sha256'] == scene['source_map_sha256']
spec = registration['waste_box']
stage = Usd.Stage.Open(str(source.resolve()))
assert UsdGeom.GetStageUpAxis(stage) == 'Z' and UsdGeom.GetStageMetersPerUnit(stage) == 1
UsdGeom.Xformable(stage.GetPrimAtPath('/WasteContainer/Lid')).AddRotateYOp().Set(spec['table_contact_angle_deg'])
cache = UsdGeom.XformCache()
# Column-vector basis change: source Z-up -> web Y-up, x,y,z -> x,z,-y.
basis = np.array([[1.,0.,0.],[0.,0.,1.],[0.,-1.,0.]])
binary = bytearray()
gltf = dict(asset={'version':'2.0','generator':'BioAgent-world registered USD web export'},
            scene=0,scenes=[{'nodes':[]}],nodes=[],meshes=[],materials=[],accessors=[],bufferViews=[])
all_points = []

def accessor(values, component, kind, target):
    values = np.ascontiguousarray(values)
    while len(binary)%4: binary.append(0)
    view = len(gltf['bufferViews'])
    gltf['bufferViews'].append(dict(buffer=0,byteOffset=len(binary),byteLength=values.nbytes,target=target))
    binary.extend(values.tobytes())
    entry = dict(bufferView=view,componentType=component,count=len(values),type=kind)
    if kind=='VEC3': entry.update(min=values.min(axis=0).tolist(),max=values.max(axis=0).tolist())
    gltf['accessors'].append(entry)
    return len(gltf['accessors'])-1

for prim in stage.Traverse():
    if not prim.IsA(UsdGeom.Mesh) or '/Visual/' not in str(prim.GetPath()): continue
    mesh = UsdGeom.Mesh(prim)
    local = np.array(cache.GetLocalToWorldTransform(prim)).T
    points = np.array(mesh.GetPointsAttr().Get(), dtype=np.float64)
    points = ((points@local[:3,:3].T+local[:3,3])@basis.T).astype('<f4')
    all_points.append(points)
    normals = (np.array(mesh.GetNormalsAttr().Get())@local[:3,:3].T@basis.T).astype('<f4')
    normals /= np.linalg.norm(normals,axis=1)[:,None]
    assert len(normals)==len(points)
    assert all(count==3 for count in mesh.GetFaceVertexCountsAttr().Get())
    indices = np.array(mesh.GetFaceVertexIndicesAttr().Get(),dtype='<u4')
    material,_ = UsdShade.MaterialBindingAPI(prim).ComputeBoundMaterial()
    shader = UsdShade.Shader(stage.GetPrimAtPath(str(material.GetPath())+'/Surface'))
    color = list(shader.GetInput('diffuseColor').Get())
    roughness = float(shader.GetInput('roughness').Get())
    mi = len(gltf['materials'])
    gltf['materials'].append(dict(name=material.GetPrim().GetName(),pbrMetallicRoughness=dict(baseColorFactor=color+[1.],metallicFactor=0,roughnessFactor=roughness)))
    attrs=dict(POSITION=accessor(points,5126,'VEC3',34962),NORMAL=accessor(normals,5126,'VEC3',34962))
    gltf['meshes'].append(dict(name=prim.GetName(),primitives=[dict(attributes=attrs,indices=accessor(indices,5125,'SCALAR',34963),material=mi)]))
    ni=len(gltf['nodes']);gltf['nodes'].append(dict(name=str(prim.GetPath()),mesh=len(gltf['meshes'])-1));gltf['scenes'][0]['nodes'].append(ni)
assert len(gltf['meshes'])==5
while len(binary)%4: binary.append(0)
gltf['buffers']=[dict(byteLength=len(binary))]
document=json.dumps(gltf,separators=(',',':')).encode()
document+=b' '*((-len(document))%4)
glb=struct.pack('<III',0x46546c67,2,28+len(document)+len(binary))+struct.pack('<II',len(document),0x4e4f534a)+document+struct.pack('<II',len(binary),0x004e4942)+binary
model='models/waste_container-20261116.glb'
(folder/model).write_bytes(glb)
asset=next(a for a in scene['assets'] if a['id']=='waste_container')
world=np.array(spec['world_from_box']);rotation=basis@world[:3,:3]@basis.T;position=basis@world[:3,3]
quaternion=Gf.Matrix3d(*rotation.T.ravel().tolist()).ExtractRotation().GetQuat()
quat=list(quaternion.GetImaginary())+[quaternion.GetReal()]
matrix=np.eye(4);matrix[:3,:3]=rotation;matrix[:3,3]=position
points=np.concatenate(all_points)
asset.update(name=dict(en='Hinged tip waste box',zh='翻盖废枪头盒'),files=dict(glb=model),
    world_from_asset=matrix.tolist(),position_m=position.tolist(),rotation_xyzw=quat,
    source_prim_paths=[spec['body_path'],spec['lid_path']],
    dimensions_source_xyz_m=[spec['length_m'],spec['width_m'],spec['closed_height_m']],
    dimensions_evidence='scan-fitted closed-box envelope',
    pick_bounds_y_up_m=[points.min(axis=0).tolist(),points.max(axis=0).tolist()],
    provenance='Registered white polypropylene model, open lid',
    geometry=dict(triangles=sum(a['count']//3 for a in gltf['accessors'] if a['type']=='SCALAR')),
    description=dict(en='Collects discarded pipette tips; the hinged lid rests open on the table',zh='收集废弃枪头，翻盖打开并由台面承托'))
scene['web_update']=dict(date='2026-11-16',asset_id='waste_container',
    source_repository='suiuko/BioagentNav',source_branch='codex/waste-tip-box-1021',
    source_commit='68c76bacff41d8dcbd69fbd4c9b05127e0cc6750',source_asset_sha256=registration['asset_sha256'],
    lid_angle_deg=spec['table_contact_angle_deg'],note='Original room and other equipment unchanged; source registration supplies the updated box pose.')
# Mirror prepare_waste_container.py's local residual-appearance mask. Keep the
# original SOG intact; change only alpha texels in a versioned copy, losslessly.
background='splats/room-20261116.sog'
with ZipFile(folder/scene['background_sog']) as archive:
    meta=json.loads(archive.read('meta.json'))
    assert meta['version']==2
    lower=np.array(Image.open(BytesIO(archive.read('means_l.webp')))).reshape(-1,4)
    upper=np.array(Image.open(BytesIO(archive.read('means_u.webp')))).reshape(-1,4)
    quantized=(upper[:meta['count'],:3].astype(np.uint16)<<8)+lower[:meta['count'],:3]
    minimum=np.array(meta['means']['mins']);maximum=np.array(meta['means']['maxs'])
    mapped=minimum+(maximum-minimum)*quantized/65535
    centers=np.sign(mapped)*np.expm1(np.abs(mapped))
    local=(centers-position)@rotation
    inside=(np.abs(local[:,0])<spec['length_m']/2+.009)&(np.abs(local[:,2])<spec['width_m']/2+.009)
    inside&=(local[:,1]>-.012)&(local[:,1]<spec['closed_height_m']+.014)
    image=Image.open(BytesIO(archive.read('sh0.webp'))).convert('RGBA')
    rgba=np.array(image);flat=rgba.reshape(-1,4)
    affected=np.flatnonzero(inside&(flat[:meta['count'],3]>0))
    assert 0<len(affected)<20000
    flat[affected,3]=0
    encoded=BytesIO();Image.fromarray(rgba).save(encoded,format='WEBP',lossless=True,exact=True,method=6)
    # Round-trip proves every color and all unaffected opacity bytes survive.
    assert np.array_equal(np.array(Image.open(BytesIO(encoded.getvalue()))),rgba)
    with ZipFile(folder/background,'w',compression=ZIP_STORED) as output:
        for name in archive.namelist():output.writestr(name,encoded.getvalue() if name=='sh0.webp' else archive.read(name))
scene['background_sog']=background
scene['web_update'].update(masked_web_splats=len(affected),note='Only residual scan alpha in the registered box footprint changes; original room geometry and other equipment are unchanged.')
scene['export_status']='Registered USD converted to metric Y-up GLB; static open-lid display, no physics.'
manifest='scene-20261116.json'
(folder/manifest).write_text(json.dumps(scene,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
(folder/'SHA256SUMS-20261116').write_text(''.join(hashlib.sha256((folder/f).read_bytes()).hexdigest()+'  '+f+'\n' for f in [manifest,model,background]),encoding='utf-8')
print(json.dumps(dict(meshes=len(gltf['meshes']),triangles=asset['geometry']['triangles'],bytes=len(glb),position=asset['position_m'],bounds=asset['pick_bounds_y_up_m'],quaternion=quat)))
