"""Polish the assembled Actions without rewriting the source workfiles."""
from pathlib import Path
from math import radians, sin, pi
from mathutils import Euler, Vector
import bpy

base=Path.cwd()/'art_raw/a2'
bpy.ops.wm.open_mainfile(filepath=str(base/'Ensemble.blend'))
scene=bpy.context.scene
rig=bpy.data.objects['Hero']
bones=rig.pose.bones
# Tick, yield of the torso, reverse shoulder roll, settling duration.
# Keep the actual contact and the foot marks unchanged.
profile={
 'hero':{'charge':(19,-3,4,10),'guard':(4,4,-4,9),'smash':(10,6,4,14),
  'backswing':(10,-3,-6,10),'rush':(6,4,2,9),'verdict':(8,7,3,15),
  'cleave':(12,3,6,11),'dawn':(9,3,4,9),'wheel':(12,-4,-6,10),
  'corona':(12,4,5,10),'intercept':(5,2,-3,7),'flashcut':(7,2,5,8),'pincer':(9,3,2,10)},
 'echo':{'cut':(5,2,-4,8),'return':(7,-3,5,10),'finish':(11,5,-4,13),
  'charge':(20,-2,-5,9),'guard':(4,3,4,9),'smash':(10,5,-4,14),
  'backswing':(10,-4,4,11),'rush':(6,3,-4,10),'verdict':(8,6,-5,13),
  'cleave':(12,4,-6,12),'dawn':(9,2,-6,10),'wheel':(12,-3,7,9),
  'corona':(12,3,-6,10),'intercept':(5,2,4,7),'flashcut':(7,3,-5,9),'pincer':(12,3,-3,12)},
 'boss':{'brace':(3,5,-4,12),'sweep':(62,6,7,19),'hook':(43,5,-7,17),
  'pursuit':(59,6,4,18),'quake':(56,8,3,22),'punish':(40,7,-4,18),
  'finale':(50,9,6,23),'pincer':(12,4,2,14)}}
def ease(a,b,t):
    u=min(1,max(0,(t-a)/(b-a)))
    return u*u*(3-2*u)
def wave(t,hit,duration):
    # Slight counter-motion, continue through contact, rebound, settle.
    a=min(hit,6)
    if t<=hit:return -.35*sin(pi*ease(hit-a,hit,t))
    u=(t-hit)/duration
    if u<=.28:return ease(0,.28,u)
    if u<.76:return 1-1.18*ease(.28,.76,u)
    return -.18*(1-ease(.76,1,u))

for action in bpy.data.actions:
    if action.name=='Single sword - J1 J2 J3':
        role,name='hero','chain'
        beats=[(5,3,4,10),(25,-3,-5,11),(50,6,3,15)]
    elif action.name.startswith('A2.'):
        _,role,name=action.name.split('.')
        if name not in profile[role]:continue
        beats=[profile[role][name]]
        if name=='corona':
            _,bend,side,span=beats[0]
            beats.extend([(24,bend,-side,10),(36,bend+2,side,12)])
    else:continue
    rig.animation_data.action=action
    end=int(action.frame_range[1])
    # Retain manually positioned grips. Remove one-frame pops in the
    # shoulder girdle without delaying hits or blending through the joins.
    targets=['spine_01','spine_02','spine_03','neck_01','Head','clavicle_r','clavicle_l','upperarm_l']
    samples=[]
    for t in range(end+1):
        scene.frame_set(t)
        samples.append({n:bones[n].rotation_quaternion.normalized() for n in targets})
    previous={}
    for t,frame in enumerate(samples):
        if name=='chain' and t in (18,39):continue
        if t in (0,end):continue
        pitch=roll=tail=0
        for hit,bend,side,span in beats:
            scale=wave(t,hit,span)
            pitch+=bend*scale
            roll+=side*scale
            tail+=wave(t-(2 if role=='boss' else 1),hit,span)*bend
        offsets={'spine_01':(pitch*.45,0,roll*.28),'spine_02':(pitch*.3,roll*.18,roll*.32),
          'spine_03':(pitch*.25,roll*.26,roll*.4),'neck_01':(-tail*.5,-roll*.28,-roll*.48),
          'Head':(-tail*.36,-roll*.18,-roll*.23),'clavicle_r':(pitch*.22,0,roll*.55),
          'clavicle_l':(-pitch*.3,0,-roll*.65),'upperarm_l':(-tail*.45,roll*.45,-roll*.41)}
        for n in targets:
            q=frame[n]
            if not any(t==beat[0] for beat in beats):
                avg=samples[t-1][n].slerp(samples[t+1][n],.5)
                q=q.slerp(avg,.38 if role=='boss' else .29)
            q=q @ Euler(tuple(radians(a) for a in offsets[n]),'XYZ').to_quaternion()
            if q.dot(previous.get(n,samples[t-1][n]))<0:q.negate()
            previous[n]=q.copy()
            pb=bones[n]
            pb.rotation_quaternion=q
            pb.keyframe_insert('rotation_quaternion',frame=t,group=n)
    print(action.name, end)
rig.animation_data.action=bpy.data.actions['A2.hero.pincer']
scene.frame_set(12)
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=str(base/'Polished.blend'),compress=True)
