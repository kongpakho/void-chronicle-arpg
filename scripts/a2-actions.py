"""Run in Blender 4.5 after node scripts/a2-blocking.mjs."""
import bpy, json, math
from pathlib import Path
from mathutils import Vector, Quaternion, Euler, Matrix
from math import radians as rad

root=Path.cwd()
src=json.loads((root/'art_raw/a2/blocking.json').read_text())
scene=bpy.context.scene
bpy.ops.wm.read_factory_settings(use_empty=True)
scene=bpy.context.scene
scene.render.fps=60
bpy.ops.import_scene.gltf(filepath=str(root/'public/echo/knight.glb'),bone_heuristic='BLENDER')
rig=next(o for o in scene.objects if o.type=='ARMATURE')
rig.animation_data_clear()
for a in list(bpy.data.actions): bpy.data.actions.remove(a)
rig.name='Hero'
rig.show_in_front=False
rig.data.display_type='STICK'
bpy.context.view_layer.objects.active=rig
bpy.ops.object.mode_set(mode='EDIT')
hand=rig.data.edit_bones['hand_r']
w=rig.data.edit_bones.new('Grip')
w.parent=hand
w.head=(0,0,0);w.tail=(0,.45,0)
w.matrix=hand.matrix @ Matrix.Translation((0,.09,.012))
w.use_deform=False
bpy.ops.object.mode_set(mode='OBJECT')
def quat(v):return Quaternion((v[3],*v[:3])).normalized()
bones=src['bones']+['Grip']
rest=[quat(v) for v in src['rest']]+[Quaternion()]
rig['bones']=json.dumps(bones)
rig['rest']=json.dumps(src['rest']+[[0,0,0,1]])
# Check that Blender preserved the local glTF axes. A changed import heuristic
# must not silently rotate the arms when re-exporting to the game.
for n,q in zip(bones,rest):
    b=rig.data.bones[n]
    local=b.parent.matrix_local.inverted() @ b.matrix_local
    assert abs(local.to_quaternion().dot(q))>.99999,(n,local.to_quaternion(),q)
    rig.pose.bones[n].rotation_mode='QUATERNION'
def angles(x=0,y=0,z=0):return Euler(tuple(map(rad,(x,y,z))),'XYZ').to_quaternion()

# Wind-up roll, follow-through roll, girdle reach, chin, counter-arm opening,
# torso drive. Opposite leads are intentional, especially on the return cut.
design={
 'hero':{'cut':(-8,6,12,4,14,4),'return':(9,-10,15,-5,21,-3),
 'finish':(-5,12,18,7,12,9),'charge':(-12,-8,6,5,9,2),
 'smash':(-9,13,21,8,16,10),'backswing':(14,-9,16,-3,24,5),
 'rush':(-4,5,23,2,29,8),'verdict':(-13,15,20,6,22,12),
 'cleave':(-11,9,14,4,26,6),'dawn':(-16,8,16,2,25,4),
 'wheel':(12,-12,13,6,27,3),'corona':(-10,11,19,5,23,8),
 'guard':(3,-6,9,7,-10,1),'intercept':(7,-7,19,3,8,4),'flashcut':(-12,14,22,5,30,9)},
 'echo':{'cut':(11,-8,18,-3,29,5),'return':(-13,11,17,3,26,1),
 'finish':(9,-12,21,3,24,7),'charge':(10,-6,10,4,17,3),
 'smash':(8,-14,22,5,19,6),'backswing':(-15,12,19,1,27,4),
 'rush':(8,-8,24,0,33,7),'verdict':(12,-12,24,5,21,8),
 'cleave':(14,-9,19,3,33,4),'dawn':(12,-14,20,-5,28,3),
 'wheel':(-17,16,17,3,35,2),'corona':(13,-12,21,2,30,5),
 'guard':(-5,9,11,3,-7,1),'intercept':(-10,8,17,0,13,2),'flashcut':(14,-16,25,4,34,6)},
 'boss':{'sweep':(-13,12,13,5,21,5),'pursuit':(-7,9,18,2,30,9),
 'hook':(12,-16,15,3,26,4),'quake':(-6,6,19,7,15,11),
 'punish':(9,-8,16,6,17,7),'finale':(-11,15,22,8,26,13),'brace':(0,14,8,8,18,6)}}
# Synchronized triptych. Columns are tick, rib roll, shoulder protraction,
# neck pitch, free arm, lean, gaze, pelvis twist, lateral weight shift (cm).
pair={
 'hero':[(0,0,0,0,0,0,0,0,0),(3,-11,-8,6,5,-4,12,6,-3),
 (6,-16,-12,2,8,-6,19,9,-5),(9,7,25,-7,32,8,-9,-6,4),
 (12,10,23,-5,34,9,-13,-8,6),(15,12,12,0,23,6,-11,-7,4),(20,4,4,2,10,1,-4,-2,2),(24,0,0,0,0,0,0,0,0)],
 'echo':[(0,0,0,0,0,0,0,0,0),(3,8,-6,3,-8,5,-6,-5,2),
 (6,15,-14,-8,12,-9,-15,-8,4),(10,5,16,-4,26,-5,5,4,1),
 (12,-11,24,2,38,3,11,8,-5),(15,-15,21,4,32,1,14,9,-6),
 (19,-12,13,7,20,6,8,5,-4),(21,-8,8,5,17,8,6,3,-3),(26,-3,2,1,9,2,3,1,-1),(30,0,0,0,0,0,0,0,0)],
 'boss':[(0,0,0,0,0,0,0,0,0),(5,-4,-6,-3,-7,-4,-9,-4,-2),
 (9,7,8,9,10,3,10,7,3),(12,14,17,11,27,7,22,13,7),
 (15,18,20,6,32,10,28,16,8),(19,12,15,2,28,8,23,12,6),
 (24,6,9,-4,19,2,13,7,3),(30,0,0,0,0,0,0,0,0)]}
def interp(rows,t):
    for a,b in zip(rows,rows[1:]):
        if t<=b[0]:
            x=max(0,(t-a[0])/(b[0]-a[0]))
            return [v+(u-v)*x for v,u in zip(a[1:],b[1:])]
    return rows[-1][1:]

acts=src['actions']
for role,base in [('hero','dawn'),('echo','cleave'),('boss','brace')]:
    source=acts[role+'.'+base]
    rows=source['frames']
    if role=='boss':
        rows=[dict(rows[j],i=k) for j,k in zip([0,0,1,2,2,3,3,4],[0,5,9,12,15,19,24,30])]
    acts[role+'.pincer']=dict(frames=rows,contact=source['contact'] if role!='boss' else 12)
for label,act in acts.items():
    role,name=label.split('.')
    action=bpy.data.actions.new('A2.'+label)
    action.use_fake_user=True
    rig.animation_data_create().action=action
    hit=act['contact']
    end=act['frames'][-1]['i']
    action.pose_markers.new('Contact').frame=hit
    if name=='corona':
        for i in [24,36]:action.pose_markers.new('Contact '+str(i)).frame=i
    last={}
    for frame in act['frames']:
        t=frame['i']
        if name=='pincer':
            roll,reach,chin,open_arm,lean,look,drive,shift=interp(pair[role],t)
        else:
            wind,follow,r,c,o,l=design[role][name]
            h=hit
            if name=='corona':
                h=12 if t<18 else 24 if t<31 else 36
                if h==24:wind,follow=-wind,-follow
            timing=[[max(0,h-12) if name=='corona' else 0,0,0,0,0,0,0,0,0],
              [max(1,h-(4 if name=='corona' else max(1,round(hit*.34)))),wind,-r*.5,c,o*-.28,-l*.55,-wind*.9,-wind*.45,wind*.25],
              [h,follow*.65,r,-c*.6,o,l,-follow*.55,follow*.42,follow*.27],
              [h+max(1,min(5,(end-h)//3)),follow,r*.65,c*.4,o*.82,l*.86,-follow,follow*.5,follow*.35],
              [min(end,h+11) if name=='corona' and h<36 else end,0,0,0,0,0,0,0,0]]
            roll,reach,chin,open_arm,lean,look,drive,shift=interp(timing,t)
        offsets={'pelvis':angles(0,drive,0),'spine_01':angles(lean*.45,-drive*.3,roll*.28),
          'spine_02':angles(lean*.35,-drive*.35,roll*.42),'spine_03':angles(lean*.2,-drive*.35,roll*.3),
          'neck_01':angles(chin*.61-lean*.4,look*.63,-roll*.45),'Head':angles(chin*.39-lean*.25,look*.37,-roll*.21),
          'clavicle_r':angles(0,-reach*.23,reach*.68),'clavicle_l':angles(0,open_arm*.24,-open_arm*.39),
          'upperarm_l':angles(open_arm*.63,-open_arm*.25,roll*.42),'lowerarm_l':angles(-open_arm*.36,0,0),
          'hand_l':angles(chin,-open_arm*.6,roll),'upperarm_r':angles(-lean*.3,reach*.24,-reach*.45),
          'lowerarm_r':angles(-reach*.32,0,0),'hand_r':angles(chin*.32,roll*.28,0)}
        if name=='pincer':
            # Turn into the diagonal instead of hiding the chest behind the
            # dial. Counter-rotate the neck so the gaze stays on the swords.
            w=interp([(0,0),(5,.15),(9,.88),(12,1),(15,.91),(20,.31),(24,0)],t)[0]
            twist={'boss':43,'hero':27,'echo':16}[role]*w
            offsets['spine_01'] @= angles(0,twist*.32,0)
            offsets['spine_02'] @= angles(0,twist*.42,0)
            offsets['spine_03'] @= angles(0,twist*.26,0)
            offsets['neck_01'] @= angles(0,-twist*.44,0)
            offsets['Head'] @= angles(0,-twist*.22,0)
            offsets['upperarm_r'] @= angles(0,0,-twist*.56)
        if role=='echo' and name=='pincer':
            flight=interp([(0,0),(3,0),(10,.85),(12,1),(15,.8),(19,.2),(21,0)],t)[0]
            offsets.update(thigh_r=angles(24*flight,0,-9*flight),calf_r=angles(-20*flight),foot_r=angles(-12*flight),
                           thigh_l=angles(-16*flight,0,5*flight),calf_l=angles(10*flight))
        for n,q,v in zip(bones,rest,frame['q']+[frame['weapon']]):
            pb=rig.pose.bones[n]
            result=q.inverted() @ quat(v) @ offsets.get(n,Quaternion())
            if n in last:result.make_compatible(last[n])
            last[n]=result.copy()
            pb.rotation_quaternion=result
            pb.keyframe_insert('rotation_quaternion',frame=t,group=n)
            if n=='pelvis':
                loc=Vector(frame['p']);loc.x+=shift*.01
                local=pb.parent.bone.matrix_local.inverted() @ pb.bone.matrix_local
                pb.location=local.inverted() @ loc
                pb.keyframe_insert('location',frame=t,group=n)
    for fc in action.fcurves:
        for k in fc.keyframe_points:
            k.handle_left_type=k.handle_right_type='AUTO_CLAMPED'
        fc.update()

# Three independent armatures and editable weapon proxies for contact review.
skin=next(o for o in scene.objects if o.type=='MESH' and o.find_armature()==rig)
for idx,(role,x,y,yaw,size,color) in enumerate([
 ('hero',-2.42,-1.91,2.22,1.13,(.15,.23,.5,1)),('echo',1.92,1.48,-.9,1.13,(.13,.95,.87,1)),
 ('boss',-.4,-.4,-.9,1.7775,(.54,.31,.12,1))]):
    obj=rig if not idx else rig.copy()
    mesh=skin if not idx else skin.copy()
    if idx:
        scene.collection.objects.link(obj);scene.collection.objects.link(mesh)
        obj.data=rig.data.copy()
        mesh.parent=obj
        for mod in mesh.modifiers:
            if mod.type=='ARMATURE':mod.object=obj
    mesh.color=color
    obj.name=role.title()
    obj.rotation_mode="XYZ";obj.location=(x,y,0);obj.rotation_euler.z=yaw;obj.scale=(size*(1.27 if idx==2 else 1),size,size)
    obj.animation_data.action=bpy.data.actions['A2.'+role+'.pincer']
    for name,offset,dims in ([('Haft',.44,(.052,.63,.052)),('Maul',1.04,(.24,.18,.26))] if idx==2 else [('Blade',.76,(.046,.79,.018)),('Guard',.075,(.18,.025,.025))]):
        bpy.ops.mesh.primitive_cube_add(size=2)
        prop=bpy.context.object
        prop.name=role+' '+name;prop.parent=obj;prop.parent_type='BONE';prop.parent_bone='Grip'
        prop.location=(0,offset-.45,0);prop.scale=dims;prop.color=color
# Finish the contact arc on the actual Blender bones. Turn the upper
# arm towards the mark first, then aim down the weapon from the wrist.
# The live game makes a final adjustment for a moving pauldron.
scene.frame_start=0
def aim_bone(pb,old,new,weight,t):
    turn=old.normalized().rotation_difference(new.normalized())
    turn=Quaternion().slerp(turn,weight)
    orient=pb.matrix.to_quaternion()
    q=pb.rotation_quaternion @ orient.inverted() @ turn @ orient
    q.normalize()
    q.make_compatible(pb.rotation_quaternion)
    pb.rotation_quaternion=q
    pb.keyframe_insert('rotation_quaternion',frame=t,group=pb.name)
    bpy.context.view_layer.update()
for role,beats in [('Hero',[(6,.07),(9,1),(12,1),(15,.38)]),
                   ('Echo',[(6,.08),(10,.72),(12,1),(15,.78),(19,.2)]),
                   ('Boss',[(5,.28),(9,.74),(12,1),(15,1),(19,.68),(24,.23)])]:
    obj=bpy.data.objects[role]
    upper,wrist,grip=[obj.pose.bones[n] for n in ['upperarm_r','hand_r','Grip']]
    for t,influence in beats:
        scene.frame_set(t)
        goal=Vector((-3.46,-.12,.67) if role=='Boss' else (.09,-.87,2.04))
        dest=obj.matrix_world.inverted() @ goal
        aim_bone(upper,wrist.head-upper.head,dest-upper.head,.85*influence,t)
        aim_bone(wrist,grip.tail-grip.head,dest-grip.head,influence,t)
        if influence==1:aim_bone(wrist,grip.tail-grip.head,dest-grip.head,1,t)
    # Resolve quaternion sign choices over the whole curve, including keys
    # on either side of the newly aligned arm.
    for pb in (upper,wrist):
        curves=[fc for fc in obj.animation_data.action.fcurves if fc.data_path==pb.path_from_id('rotation_quaternion')]
        last=None
        for pts in zip(*(fc.keyframe_points for fc in curves)):
            v=Quaternion([p.co.y for p in pts])
            if last is not None and v.dot(last)<0:
                for p in pts:p.co.y*=-1
                v.negate()
            last=v
        for fc in curves:fc.update()
for area in bpy.context.screen.areas:
    if area.type=='VIEW_3D':
        view=area.spaces.active
        view.shading.color_type='OBJECT'
        view.region_3d.view_location=(0,0,1.3)
        view.region_3d.view_distance=7.4
        view.region_3d.view_rotation=Euler((rad(57),0,rad(6)),'XYZ').to_quaternion()
bpy.ops.object.select_all(action='DESELECT')
rig.select_set(True)
bpy.context.view_layer.objects.active=rig
scene.frame_start=0;scene.frame_end=30
for t,label in [(6,'Coil'),(9,'Sword'),(12,'Echo'),(15,'Absorb'),(21,'Land')]:
    scene.timeline_markers.new(label,frame=t)
scene.frame_set(12)
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=str(root/'art_raw/a2/Convergence.blend'),compress=True)
print('Authored',len(acts),'actions')
