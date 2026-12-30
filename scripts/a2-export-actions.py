"""Bake the saved Blender Actions, including edits made in the Action Editor."""
import bpy, json, struct, math, sys
from pathlib import Path
from mathutils import Vector
root=Path.cwd()
polished='--polished' in sys.argv
ensemble=polished or '--ensemble' in sys.argv
sword=ensemble or '--sword' in sys.argv
file='Polished.blend' if polished else 'Ensemble.blend' if ensemble else 'SingleSword.blend' if sword else 'Convergence.blend'
bpy.ops.wm.open_mainfile(filepath=str(root/'art_raw/a2'/file))
cuts={'A2.hero.cut':0,'A2.hero.return':18,'A2.hero.finish':39} if sword else {}
scene=bpy.context.scene
rig=bpy.data.objects['Hero']
bones=json.loads(rig['bones'])
data=bytearray()
header={'version':1,'bones':bones,'clips':{}}
def pack(numbers,scale):
    for x in numbers:
        assert math.isfinite(x) and abs(x*scale)<32768
        data.extend(struct.pack('<h',round(x*scale)))
for action in sorted(bpy.data.actions,key=lambda a:a.name):
    if not action.name.startswith('A2.'):continue
    if ensemble and action.name not in cuts:
        header.setdefault('plans',{})[action.name[3:]]=json.loads(action['footwork'])
    offset=cuts.get(action.name,0)
    rig.animation_data.action=bpy.data.actions['Single sword - J1 J2 J3'] if action.name in cuts else action
    end=int(action.frame_range[1])
    header['clips'][action.name[3:]]=[len(data)//2,end]
    previous={}
    for i in range(end+1):
        scene.frame_set(i+offset)
        pose=rig.evaluated_get(bpy.context.evaluated_depsgraph_get()).pose
        for name in bones:
            b=pose.bones[name]
            local=b.parent.matrix.inverted() @ b.matrix
            if name=='pelvis':pack(local.translation,10000)
            q=local.to_quaternion().normalized()
            if name in previous:q.make_compatible(previous[name])
            previous[name]=q
            pack((q.x,q.y,q.z,q.w),32767)
assert len(header['clips'])==40
header['sword']=sword
if sword:header['steps']=json.loads(rig['swordSteps'])
s=json.dumps(header,separators=(',',':')).encode()
if len(s)%2:s+=b' '
path=root/'public/a2/convergence.bin'
path.write_bytes(struct.pack('<I',len(s))+s+data)
print('Baked',len(header['clips']),'Actions,',len(data)//(6+8*len(bones)),'poses,',path.stat().st_size,'bytes')
