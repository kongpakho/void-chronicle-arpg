"""Author the single-sword phrase on the original A2 rig. Blender 4.5."""
import bpy, json
from math import radians as rad, sin, cos, sqrt
from mathutils import Vector as V, Quaternion as Q, Matrix
from pathlib import Path

folder=Path.cwd()/'art_raw/a2'
bpy.ops.wm.open_mainfile(filepath=str(folder/'Convergence.blend'))
scene=bpy.context.scene
rig=bpy.data.objects['Hero']
bones=rig.pose.bones
for o in scene.objects:
    if o!=rig and o.parent!=rig:
        o.hide_set(True)
        o.hide_render=True
rig.location=(0,0,0)
rig.rotation_euler.z=0
scene.frame_start=0
scene.frame_end=70
scene.timeline_markers.clear()
for t,label in [(0,'I   Mandritto'),(5,'Cut'),(18,'II   Rising riverso'),(25,'Return'),
                (39,'III   Fendente'),(50,'Fall'),(55,'Settle'),(70,'Guard')]:
    scene.timeline_markers.new(label,frame=t)
master=bpy.data.actions.new('Single sword - J1 J2 J3')
master.use_fake_user=True
rig.animation_data.action=master
names=json.loads(rig['bones'])
# Frame, hip height/advance/side (cm), pelvic and thoracic yaw, forward
# lean, bank, sword hand x/forward/height (cm), blade yaw/pitch/edge roll,
# free hand x/forward/height. X is negative on the sword side.
poses=[
 (0,84,0,0,-6,-13,4,-3, -42,17,115,-44,24,43, 31,18,110),
 (2,78,-5,-4,-9,-36,2,-10, -51,11,146,-88,42,23, 28,39,128),
 (3,76,-2,-4,2,-29,5,-8, -49,31,155,-65,37,26, 31,36,126),
 (4,73,6,-2,13,-5,9,-3, -43,49,147,-27,22,31, 39,20,116),
 (5,71,11,1,18,21,12,4, -29,64,129,20,1,36, 45,-4,109),
 (6,69,14,4,22,37,15,8, -7,65,113,49,-14,32, 47,-18,108),
 (7,69,15,5,23,47,16,9, 11,59,99,69,-21,24, 46,-25,109),
 (8,69,15,6,24,54,16,10, 21,52,94,80,-24,18, 44,-30,111),
 (11,71,13,6,21,56,14,9, 30,28,97,112,-23,14, 41,-33,111),
 (14,75,8,4,16,46,11,6, 23,27,99,105,-20,21, 41,-21,109),
 (18,76,4,3,12,38,10,4, 18,32,99,86,-19,28, 41,-10,106),
 (21,70,1,4,9,45,14,6, 19,29,91,79,-23,31, 42,-16,102),
 (23,68,4,1,-4,30,14,2, 11,42,91,63,-22,39, 47,-5,108),
 (24,69,8,0,-9,17,11,-2, 4,54,107,26,-10,42, 49,5,111),
 (25,73,12,-2,-13,3,8,-5, -4,63,126,-11,10,42, 48,16,114),
 (26,77,13,-3,-17,-14,4,-8, -26,60,146,-41,30,38, 42,23,119),
 (28,82,9,-5,-19,-32,-3,-10, -48,35,164,-72,54,29, 31,39,125),
 (31,86,3,-5,-17,-39,-6,-8, -47,11,172,-94,72,30, 26,44,132),
 (35,83,0,-3,-12,-33,-2,-6, -43,15,161,-70,63,36, 26,39,126),
 (39,81,-3,-2,-11,-25,1,-5, -40,17,157,-50,60,47, 29,36,122),
 (43,76,-8,-4,-16,-32,-6,-8, -36,5,172,-40,86,55, 25,44,134),
 (46,85,-10,-5,-12,-28,-13,-4, -24,-6,188,-19,123,73, 19,52,146),
 (47,87,-6,-4,-2,-19,-12,-2, -21,3,192,-12,124,78, 21,48,137),
 (48,83,2,-2,9,-9,-6,0, -20,25,186,-8,95,81, 32,34,129),
 (49,76,11,0,16,8,7,3, -19,54,165,-4,53,83, 42,11,119),
 (50,67,18,2,21,24,18,6, -15,72,132,4,9,81, 50,-17,104),
 (51,61,21,3,23,31,25,8, -10,77,99,13,-18,78, 47,-32,96),
 (53,59,23,4,24,36,29,8, -4,73,77,21,-26,71, 45,-38,94),
 (56,61,22,4,24,35,26,7, -2,70,81,28,-22,63, 46,-33,98),
 (60,67,17,3,20,29,21,6, -3,66,91,26,-16,60, 46,-21,99),
 (65,78,7,1,8,11,10,2, -20,49,110,-9,4,48, 42,3,103),
 (70,84,0,0,-6,-13,4,-3, -37,34,123,-44,29,43, 31,18,110)]
# The feet pass on the rising cut. Store lift and landing marks with the
# Action so the game can pin the support foot despite collision corrections.
# Start, landing, lateral and forward target, clearance (centimetres).
steps=[[(0,5,24,50,14),(29,36,22,-5,9),(39,50,26,54,22),(60,70,20,30,13)],
       [(5,14,-21,-7,12),(18,25,-26,46,18),(51,60,-23,-22,13)]]
rig['swordSteps']=json.dumps(steps)
def step(side,t):
    x,z=(21,30) if side==0 else (-21,-18)
    for start,end,dx,dz,lift in steps[side]:
        if t<start:break
        if t<end:
            u=(t-start)/(end-start)
            w=u*u*(3-2*u)
            return x+(dx-x)*w,z+(dz-z)*w,lift*sin(u*3.14159265)**2
        x,z=dx,dz
    return x,z,0

# Frame, hips height / advance / lateral, belt, ribcage, forward lean,
# side bend, gaze. Load the supporting leg before sending the shoulders.
body=[
 (0,80,-4,-5,-13,-18,7,-6,0),(2,70,-12,-12,-19,-43,11,-12,5),
 (3,68,-9,-9,4,-36,13,-10,6),(4,66,0,-3,22,-6,17,-3,4),
 (5,64,10,5,31,23,21,6,2),(7,62,18,11,34,54,24,13,-4),
 (10,66,17,13,30,63,21,11,-7),(14,77,10,9,20,53,13,5,-5),
 (18,72,4,10,14,42,16,6,1),(21,60,-4,13,5,49,24,13,6),
 (23,62,1,6,-12,36,22,8,9),(25,69,12,-4,-24,1,13,-3,5),
 (28,81,15,-13,-32,-43,-3,-14,-1),(31,84,11,-12,-26,-49,-8,-12,-5),
 (35,77,5,-10,-15,-38,1,-6,-3),(39,72,1,-8,-19,-29,8,-7,2),
 (43,67,-9,-14,-25,-42,-3,-13,7),(46,80,-12,-12,-16,-35,-16,-7,9),
 (47,84,-8,-9,2,-25,-14,-4,8),(48,79,1,-5,16,-13,-7,0,5),
 (49,69,12,1,24,8,11,5,3),(50,59,20,7,30,29,26,9,1),
 (53,54,24,13,33,43,35,12,-6),(56,56,23,12,30,43,31,10,-4),
 (60,64,16,6,23,33,23,8,-2),(65,72,5,-8,9,11,11,2,2),
 (70,82,0,0,-6,-13,4,-3,0)]
def transfer(t):
    for a,b in zip(body,body[1:]):
        if t<=b[0]:
            u=(t-a[0])/(b[0]-a[0])
            return [x+(y-x)*u for x,y in zip(a[1:],b[1:])]
rest={n:bones[n].bone.matrix_local.to_quaternion() for n in names}
def rot(axis,degrees):return Q({'X':(1,0,0),'Y':(0,1,0),'Z':(0,0,1)}[axis],rad(degrees))
def point(x,f,h):return V((x,-f,h))*.01
def orient(n,q):
    pb=bones[n]
    parent=pb.parent
    pb.rotation_quaternion=rest[n].inverted() @ parent.bone.matrix_local.to_quaternion() @ parent.matrix.to_quaternion().inverted() @ q
    bpy.context.view_layer.update()

def reach(side,goal,palm=None):
    a,b,c=[s+'_'+side for s in ('upperarm','lowerarm','hand')]
    start=bones[a].head.copy()
    d=goal-start
    length=min(.493,max(.14,d.length))
    d.normalize()
    # Keep the free elbow outside the ribs even as the wrist swings back.
    # A downward pole here crosses the wrist path and flips the elbow.
    pole=V((-1,.58,-.95)) if side=='r' else V((1,.72,-.04))
    pole=(pole-d*pole.dot(d)).normalized()
    u,v=(bones[x].bone.head_local-bones[y].bone.head_local for x,y in [(b,a),(c,b)])
    along=(u.length_squared-v.length_squared+length*length)/(2*length)
    elbow=d*along+pole*sqrt(max(0,u.length_squared-along*along))
    for name,source,vec in [(a,u,elbow),(b,v,d*length-elbow)]:
        orient(name,source.rotation_difference(vec) @ rest[name])
    if palm:orient(c,palm)

def plant(side,x,advance,lift):
    a,b,c,toe=[s+'_'+side for s in ('thigh','calf','foot','ball')]
    sign=1 if side=='l' else -1
    yaw=rot('Z',5 if sign==1 else -19)
    ankle=yaw @ rot('X',30.7)
    delta=bones[toe].bone.head_local-bones[c].bone.head_local
    goal=point(x,advance,5.6+lift)-ankle @ rest[c].inverted() @ delta
    start=bones[a].head.copy()
    d=goal-start
    u,v=(bones[x].bone.head_local-bones[y].bone.head_local for x,y in [(b,a),(c,b)])
    length=min(d.length,u.length+v.length-.001)
    d.normalize()
    pole=V((sign*.16,-1,0))
    pole=(pole-d*pole.dot(d)).normalized()
    along=(u.length_squared-v.length_squared+length*length)/(2*length)
    knee=d*along+pole*sqrt(max(0,u.length_squared-along*along))
    for name,source,vec in [(a,u,knee),(b,v,d*length-knee)]:
        orient(name,source.rotation_difference(vec) @ rest[name])
    orient(c,ankle)
    orient(toe,yaw @ rot('Y',180))

prev={}
for row in poses:
    t,h,z,x,hip,ribs,lean,bank,hx,hf,hy,yaw,pitch,roll,lx,lf,ly=row
    h,z,x,hip,ribs,lean,bank,gaze=transfer(t)
    for n in names:
        pb=bones[n]
        pb.rotation_quaternion=Q()
    bones['pelvis'].location=bones['pelvis'].bone.matrix_local.inverted() @ point(x,z,h)
    bpy.context.view_layer.update()
    for n,s in [('pelvis',0),('spine_01',.34),('spine_02',.69),('spine_03',1)]:
        orient(n,rot('Z',hip+(ribs-hip)*s) @ rot('X',lean*s) @ rot('Y',bank*s) @ rest[n])
    plant('l',*step(0,t))
    plant('r',*step(1,t))
    for n,s in [('neck_01',.48),('Head',.18)]:
        orient(n,rot('Z',ribs*s+gaze) @ rot('X',lean*s+3) @ rot('Y',bank*s) @ rest[n])
    for side,sign in [('r',-1),('l',1)]:
        n='clavicle_'+side
        lift=max(-4,min(17,(hy-135)*.34)) if side=='r' else 2
        orient(n,rot('Z',ribs) @ rot('X',lean) @ rot('Y',bank-sign*lift) @ rest[n])
    # Keep the cutting edge in the plane of travel. The blade is fixed in
    # the fist, even when it passes behind the head during the third wind-up.
    a,e,r=map(rad,(yaw,pitch,roll))
    shaft=V((sin(a)*cos(e),-cos(a)*cos(e),sin(e)))
    horizontal=V((cos(a),sin(a),0))
    edge=horizontal*cos(r)-shaft.cross(horizontal)*sin(r)
    sword=Matrix((edge,shaft,edge.cross(shaft))).transposed().to_quaternion()
    palm=sword @ rot('X',-90)
    reach('r',point(hx,hf,hy)-palm @ V((0,.09,.012)),palm)
    reach('l',point(lx+.35*x,lf-.32*ribs,ly+.34*(h-76)))
    bones['Grip'].rotation_quaternion=rot('X',90)
    for n in names:
        pb=bones[n]
        q=pb.rotation_quaternion.normalized()
        if n in prev:q.make_compatible(prev[n])
        prev[n]=q.copy()
        pb.rotation_quaternion=q
        pb.keyframe_insert('rotation_quaternion',frame=t,group=n)
        if n=='pelvis':pb.keyframe_insert('location',frame=t,group=n)
for fc in master.fcurves:
    for key in fc.keyframe_points:key.handle_left_type=key.handle_right_type='AUTO_CLAMPED'
    fc.update()
scene.frame_set(5)
for area in bpy.context.screen.areas:
    if area.type=='VIEW_3D':
        view=area.spaces.active.region_3d
        view.view_location=(0,0,1.4)
        view.view_distance=5.8
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=str(folder/'SingleSword.blend'),compress=True)
print('J chain:',len(poses),'key poses on',len(names),'bones')
