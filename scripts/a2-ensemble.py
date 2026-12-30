"""Blender 4.5. Reauthor the 37 companion actions over the approved J phrase."""
import bpy, json
from math import radians as rad, sin, pi, sqrt
from mathutils import Vector as V, Quaternion as Q, Euler
from pathlib import Path

folder=Path.cwd()/'art_raw/a2'
bpy.ops.wm.open_mainfile(filepath=str(folder/'SingleSword.blend'))
scene=bpy.context.scene
rig=bpy.data.objects['Hero']
bones=rig.pose.bones
# Each pose is frame / lateral shift / forward travel / height correction
# (cm) / pelvic turn / spine pitch / rib bank (degrees). Foot marks are
# start / plant / lateral / forward / toe clearance, in local centimetres.
plans={}
def score(label,keys,left,right):
    plans[label]=(keys,[left,right])

score('hero.charge',[(6,-6,-2,-3,-6,2,-4),(17,-10,-5,-6,-12,-3,-8),(29,-7,-4,-4,-8,2,-5)],
      [(2,12,24,38,8)],[(13,22,-26,-28,6)])
score('hero.smash',[(4,-10,-6,-4,-13,-4,-8),(8,-2,0,1,8,1,-4),(12,12,5,-6,18,9,11),(19,8,3,-3,12,5,6)],
      [(0,10,25,55,17),(21,31,21,30,8)],[(11,19,-22,-9,9)])
score('hero.backswing',[(4,9,-4,-5,14,5,8),(8,3,2,-4,-5,0,4),(12,-11,4,2,-16,-5,-9),(18,-8,2,1,-8,-3,-6)],
      [(12,19,22,-7,9)],[(0,10,-24,48,13),(20,28,-20,-15,9)])
score('hero.rush',[(2,-7,-7,-4,-8,5,-4),(6,6,4,-4,11,7,5),(10,11,6,-6,14,4,8),(15,4,1,-2,5,-2,2)],
      [(0,6,21,57,14),(15,22,22,32,7)],[(6,14,-21,4,13)])
score('hero.verdict',[(3,-10,-6,-3,-12,-6,-5),(7,3,0,-1,9,4,3),(11,13,5,-7,19,11,9),(20,10,4,-3,13,6,6),(26,2,0,0,5,2,2)],
      [(0,8,27,56,19),(22,33,22,31,11)],[(10,19,-24,-12,9)])
score('hero.cleave',[(6,-9,-4,-6,-13,-3,-9),(10,-2,0,-2,6,1,-2),(14,12,4,-5,21,6,11),(20,9,2,-2,15,4,7)],
      [(2,12,26,52,13),(21,30,22,31,8)],[(13,20,-22,-12,9)])
score('hero.dawn',[(4,-8,-3,-4,-13,4,-7),(8,2,0,-2,7,0,1),(11,10,4,-4,17,5,9),(16,6,1,0,9,-4,5)],
      [(0,9,24,49,14),(17,24,21,30,8)],[(10,16,-24,-14,7)])
score('hero.wheel',[(5,8,-3,-6,13,5,8),(10,1,1,-1,-6,0,-2),(14,-10,3,-2,-21,-4,-12),(20,-6,2,-3,-12,3,-6)],
      [(13,19,27,3,11)],[(1,11,-29,39,15),(19,26,-21,-17,10)])
score('hero.corona',[(6,-8,-4,-4,-14,-3,-7),(13,11,4,-4,17,6,9),(19,7,-2,-5,9,3,7),
 (25,-11,4,-3,-18,-2,-9),(31,-8,-3,0,-12,-6,-4),(37,12,4,-6,19,9,11),(42,7,2,-3,10,5,6)],
 [(2,12,24,48,14),(13,18,20,6,9),(26,36,25,54,18),(43,49,22,32,9)],
 [(18,24,-23,43,13),(37,43,-22,-12,11)])
score('hero.guard',[(3,6,1,-5,7,5,3),(7,-9,-5,-7,-12,7,-7),(14,-6,-2,-3,-6,1,-4)],
 [(0,4,25,39,6)],[(5,12,-27,-26,8),(15,22,-21,-19,5)])
score('hero.intercept',[(2,5,-2,-3,9,3,4),(5,-8,3,-4,-12,5,-6),(9,-9,2,0,-9,0,-7)],
 [(6,11,24,2,8)],[(0,5,-24,38,9),(12,18,-20,-14,8)])
score('hero.flashcut',[(3,-8,-5,-6,-11,4,-8),(6,3,1,-2,9,4,3),(9,12,5,-3,18,7,9),(14,7,3,-1,11,2,7)],
 [(0,7,23,55,16),(15,22,21,31,10)],[(7,14,-23,1,11)])
score('hero.pincer',[(5,-9,-4,-5,-12,-3,-6),(9,4,1,-2,8,3,3),(12,6,0,-1,5,2,2),(16,10,3,-4,14,6,8)],
 [(0,9,26,54,14),(17,24,22,31,8)],[(10,16,-24,-14,7)])

# The echo coils on the opposite leg and opens its stance while airborne.
score('echo.cut',[(2,-7,-4,-4,-9,4,-7),(5,4,2,1,8,-2,5),(9,10,3,0,16,-4,8),(13,4,0,-4,7,3,4)],
 [(0,5,26,49,12),(12,18,21,29,8)],[(5,11,-22,-18,10)])
score('echo.return',[(3,9,-3,1,12,-6,7),(7,-5,2,-2,-10,3,-4),(11,-12,4,-5,-18,6,-9),(15,-7,1,-3,-12,4,-6)],
 [(8,15,24,1,9)],[(0,7,-25,47,15),(15,21,-21,-12,9)])
score('echo.finish',[(5,-11,-5,-5,-14,4,-7),(10,1,1,2,7,-4,1),(14,9,4,-2,14,4,7),(18,12,4,-4,17,7,10),(24,4,0,-1,6,1,3)],
 [(1,11,28,56,18),(21,30,22,32,9)],[(11,18,-25,-17,14)])
score('echo.charge',[(6,5,-2,-4,8,2,4),(16,10,-5,-4,15,-5,9),(25,6,-3,1,11,-3,4),(29,4,-1,0,9,1,2)],
 [(0,9,25,32,7)],[(9,17,-23,-31,11)])
score('echo.smash',[(4,8,-4,3,12,-6,7),(9,0,2,0,-5,1,1),(14,-13,4,-6,-17,8,-9),(22,-7,1,-2,-10,3,-5)],
 [(11,19,23,-9,11)],[(0,10,-24,53,19),(22,32,-21,-13,12)])
score('echo.backswing',[(4,-7,-3,-4,-12,3,-6),(10,6,3,2,13,-5,7),(15,12,4,0,18,-2,10),(19,6,2,-5,10,5,5)],
 [(0,10,25,46,17),(19,28,21,31,8)],[(10,18,-22,-19,12)])
score('echo.rush',[(2,-6,-6,-4,-8,4,-6),(6,5,5,2,10,0,4),(11,10,4,-2,13,4,8),(15,6,1,-4,8,6,4)],
 [(0,6,23,59,17),(15,22,22,32,9)],[(6,14,-20,-6,15)])
score('echo.verdict',[(3,7,-4,0,9,-4,6),(6,1,1,2,-6,-3,1),(10,-13,4,-6,-20,10,-11),(18,-9,2,-3,-13,6,-7),(26,-3,0,0,-5,1,-2)],
 [(8,17,26,-8,11)],[(0,8,-26,54,18),(21,34,-21,-14,12)])
score('echo.cleave',[(4,-10,-4,-5,-15,3,-8),(9,-2,0,2,6,-4,-2),(13,7,2,1,13,-2,7),(19,12,4,-3,18,6,11),(23,6,1,-5,8,5,4)],
 [(0,12,28,55,19),(22,30,21,32,9)],[(12,21,-26,-15,14)])
score('echo.dawn',[(4,10,-4,-4,11,4,8),(9,-6,3,2,-13,-5,-6),(14,-11,3,-2,-19,4,-10),(18,-6,1,-4,-8,6,-4)],
 [(10,17,24,-6,12)],[(0,9,-27,51,16),(17,24,-21,-13,9)])
score('echo.wheel',[(5,-9,-4,-6,-13,6,-8),(11,1,2,2,6,-3,1),(15,11,3,1,21,-3,13),(20,7,2,-5,11,5,8)],
 [(2,12,30,44,18),(20,26,21,33,7)],[(12,19,-28,-13,11)])
score('echo.corona',[(6,8,-3,-5,12,3,7),(13,-10,3,1,-17,-4,-10),(18,-6,0,2,-9,-3,-4),
 (25,11,4,-3,18,4,10),(31,7,-2,1,11,-5,6),(37,-13,4,-4,-19,7,-11),(42,-7,1,-4,-11,5,-5)],
 [(13,18,22,2,8),(18,24,27,47,15),(37,43,22,-13,10)],
 [(2,12,-25,48,15),(25,30,-23,-9,11),(30,36,-27,53,17),(43,49,-21,-15,10)])
score('echo.guard',[(3,-6,1,-3,-9,3,-6),(7,8,-4,-6,12,6,7),(14,6,-2,-3,7,2,4)],
 [(5,12,27,41,9)],[(0,4,-24,-29,6),(15,22,-22,-17,6)])
score('echo.intercept',[(2,-6,-2,-3,-8,2,-4),(5,7,2,1,12,-2,6),(9,10,2,-4,15,4,8)],
 [(0,5,26,45,11),(12,18,21,32,7)],[(6,11,-21,-8,8)])
score('echo.flashcut',[(3,7,-4,-3,11,4,6),(7,-6,4,2,-13,-4,-5),(12,-12,4,-1,-17,3,-11),(16,-6,1,-4,-9,5,-5)],
 [(8,15,23,-4,12)],[(0,7,-26,56,19),(15,22,-21,-14,8)])
score('echo.pincer',[(4,-9,-4,-5,-12,5,-7),(9,-3,1,1,5,-2,-3),(12,3,1,0,4,1,2),(16,9,3,-1,14,3,7),(21,11,2,-4,13,6,9)],
 [(0,12,28,56,18),(22,30,22,31,10)],[(12,21,-27,-19,15)])

# Heavy telegraphs: early stance change, both soles down before contact,
# delayed compression from the hammer and a separate recovery step.
score('boss.sweep',[(14,-6,-2,-4,-9,3,-5),(38,-12,-5,-3,-17,-5,-10),(51,-8,-4,0,-8,-3,-5),(60,5,1,-2,13,3,4),(65,13,4,-4,18,7,10),(76,7,2,-2,11,4,6)],
 [(36,55,42,44,13),(79,90,34,28,7)],[(3,15,-41,-23,9),(68,78,-38,-11,8)])
score('boss.pursuit',[(17,-8,-4,-6,-11,6,-6),(38,-11,-6,-4,-15,-3,-7),(50,1,-1,-1,7,2,1),(60,13,5,-4,19,9,7),(67,9,4,-5,14,7,5),(78,5,1,-1,7,2,3)],
 [(4,17,39,32,9),(38,58,38,54,18),(76,87,34,27,9)],[(19,37,-37,-14,13),(62,76,-36,-5,12)])
score('boss.hook',[(10,7,-3,-3,11,3,6),(27,12,-5,-4,19,-4,10),(38,1,1,-1,-7,0,1),(46,-13,4,-4,-20,7,-11),(55,-8,3,-2,-13,4,-6)],
 [(2,14,42,22,8),(50,61,40,3,10)],[(22,40,-42,34,13),(61,71,-34,-16,8)])
score('boss.quake',[(12,-6,-2,-6,-7,5,-4),(31,-10,-4,0,-12,-6,-7),(46,-6,-3,2,-4,-7,-3),(53,3,1,-1,8,3,2),(59,9,5,-5,13,10,7),(69,6,3,-3,8,6,5)],
 [(24,48,44,45,17),(71,84,35,29,9)],[(3,17,-43,-21,10),(60,70,-41,-14,6)])
score('boss.punish',[(9,8,-4,-4,11,4,7),(25,10,-3,1,15,-5,9),(35,0,0,-2,-7,2,-2),(43,-12,4,-5,-17,9,-9),(54,-7,2,-2,-10,5,-5)],
 [(1,12,41,26,8),(45,56,37,5,9)],[(18,37,-40,42,14),(57,68,-35,-17,9)])
score('boss.finale',[(11,-9,-4,-6,-13,6,-7),(28,6,-4,-2,9,-3,6),(39,-11,-5,2,-17,-7,-9),(47,2,1,-1,8,2,2),(54,14,4,-5,21,10,12),(65,7,2,-2,11,4,7)],
 [(13,25,40,24,9),(34,47,43,49,16),(67,78,35,29,10)],[(1,12,-42,-25,9),(55,66,-39,-11,10)])
score('boss.brace',[(2,3,-1,-1,4,1,3),(5,8,-5,-4,12,5,7),(10,5,-3,-2,8,3,4)],
 [],[(5,13,-43,-26,6)])
score('boss.pincer',[(5,-6,-2,-4,-9,2,-5),(9,-2,-1,-1,-3,1,-2),(12,2,-1,-1,3,1,2),(16,9,-4,-5,13,6,8),(23,5,-2,-3,8,3,4)],
 [(1,8,44,39,9)],[(15,24,-45,-23,8)])

assert len(plans)==37
names=json.loads(rig['bones'])
rest={n:bones[n].bone.matrix_local.to_quaternion() for n in names}
def rot(axis,degrees):return Q({'X':(1,0,0),'Y':(0,1,0),'Z':(0,0,1)}[axis],rad(degrees))
def point(x,f,h):return V((x,-f,h))*.01
def orient(n,q):
    pb=bones[n]
    parent=pb.parent
    pb.rotation_quaternion=rest[n].inverted() @ parent.bone.matrix_local.to_quaternion() @ parent.matrix.to_quaternion().inverted() @ q
    bpy.context.view_layer.update()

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


def at(rows,t):
    for a,b in zip(rows,rows[1:]):
        if t<=b[0]:
            u=max(0,(t-a[0])/(b[0]-a[0]))
            w=u*u*(3-2*u)
            return [x+(y-x)*w for x,y in zip(a[1:],b[1:])]
    return rows[-1][1:]

def foot(side,t,marks,heavy):
    x,z=((34,27) if not side else (-34,-19)) if heavy else ((21,30) if not side else (-21,-18))
    for a,b,dx,dz,h in marks:
        if t<a:break
        if t<=b:
            u=(t-a)/(b-a)
            w=u*u*(3-2*u)
            return x+(dx-x)*w,z+(dz-z)*w,h*sin(u*pi)**2
        x,z=dx,dz
    return x,z,0

# Sample the original blocking before editing. Keep hands and weapon binds,
# stagger rotation from the hips to the chest and counter-rotate the gaze.
restLoc=bones['pelvis'].bone.matrix_local
for label,(poses,steps) in plans.items():
    action=bpy.data.actions['A2.'+label]
    rig.animation_data.action=action
    end=int(action.frame_range[1])
    assert all(0<=a<b<=end for marks in steps for a,b,*_ in marks)
    heavy=label.startswith('boss.')
    ghost=label.startswith('echo.')
    keys=[(0,0,0,0,0,0,0)]+poses
    if poses[-1][0]<end:keys.append((end,0,0,0,0,0,0))
    frames=set(range(0,end+1,3))|{end}
    for fc in action.fcurves:frames.update(int(k.co.x) for k in fc.keyframe_points)
    for marks in steps:
        for a,b,*_ in marks:frames.update([a,(a+b)//2,b])
    frames.update(k[0] for k in keys)
    frames=sorted(frames)
    cache=[]
    for t in frames:
        scene.frame_set(t)
        cache.append((bones['pelvis'].location.copy(),{n:bones[n].rotation_quaternion.copy() for n in names}))
    last={}
    for t,(loc,old) in zip(frames,cache):
        x,dz,dh,turn,lean,bank=at(keys,t)
        delay=2 if heavy else 1
        _,_,_,follow,pitch,roll=at(keys,t-delay)
        if t==end:follow,pitch,roll=turn,lean,bank
        offsets={'pelvis':(0,turn,0),'spine_01':(lean*.43,-turn*.33,bank*.35),
            'spine_02':(pitch*.31,follow*.16-turn*.27,roll*.4),
            'spine_03':(pitch*.26,follow*.22-turn*.19,roll*.25),
            'neck_01':(-pitch*.42,-follow*.33,-roll*.44),'Head':(-pitch*.31,-follow*.19,-roll*.26),
            'clavicle_l':(-bank*.22,turn*.21,-pitch*.41),'clavicle_r':(bank*.21,-turn*.18,pitch*.34),
            'upperarm_l':(-pitch*.44,follow*.39,-bank*.31),'lowerarm_l':(lean*.35,0,bank*.21)}
        for n,q in old.items():
            if n in offsets:q=q @ Euler(tuple(map(rad,offsets[n])),'XYZ').to_quaternion()
            bones[n].rotation_quaternion=q
        # Set the lateral load explicitly. The original spine counterturn
        # moves the belt in the opposite direction on several rising cuts.
        base=restLoc @ loc
        dx=x-100*base.x if not heavy else x
        if not heavy and t in (0,end) and label!='hero.charge':dx=0
        bones['pelvis'].location=loc+restLoc.to_3x3().inverted() @ point(dx,dz,dh)
        bpy.context.view_layer.update()
        for i,side in enumerate(('l','r')):
            fx,fz,lift=foot(i,t,steps[i],heavy)
            if ghost:
                # The original echo is airborne during the cut. Retain its
                # leg tuck, opening the leading knee and trailing ankle.
                k=sin(pi*t/end)*lift
                bones['thigh_'+side].rotation_quaternion @= rot('X',k*(1 if i else -.85))
                bones['calf_'+side].rotation_quaternion @= rot('X',-k*.65)
                bones['foot_'+side].rotation_quaternion @= rot('X',-k*.55)
            else:plant(side,fx,fz,lift)
        for n in names:
            if n not in offsets and not n.startswith(('thigh','calf','foot','ball')):continue
            pb=bones[n]
            q=pb.rotation_quaternion.normalized()
            if n in last and q.dot(last[n])<0:q.negate()
            pb.rotation_quaternion=q
            last[n]=q.copy()
            pb.keyframe_insert('rotation_quaternion',frame=t,group=n)
            if n=='pelvis':pb.keyframe_insert('location',frame=t,group=n)
    action['footwork']=json.dumps(steps)
    for fc in action.fcurves:
        for k in fc.keyframe_points:k.handle_left_type=k.handle_right_type='AUTO_CLAMPED'
        fc.update()
    print(label,len(frames),flush=True)

for o in scene.objects:
    if o.type in {'ARMATURE','MESH'} and o.name!='Icosphere':o.hide_set(False)
for role in ('hero','echo','boss'):
    bpy.data.objects[role.title()].animation_data.action=bpy.data.actions['A2.'+role+'.pincer']
rig.rotation_euler.z=2.22
rig.location=(-2.42,-1.91,0)
scene.timeline_markers.clear()
for t,name in [(5,'Load'),(9,'Sword'),(12,'Echo'),(16,'Absorb'),(21,'Land')]:
    scene.timeline_markers.new(name,frame=t)
scene.frame_end=30
scene.frame_set(12)
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=str(folder/'Ensemble.blend'),compress=True)
