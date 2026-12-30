"""Build the A2 environment with Blender 4.5. Coordinates in metres, Y up.
Run from the repo root with blender -b --factory-startup --python-exit-code 1 -P scripts/a2-abbey.py
"""
import bpy, bmesh, random
import numpy as np
from math import pi, tau, sin, cos, atan2, sqrt
from mathutils import Vector as V
from pathlib import Path
from collections import defaultdict

root = Path(__file__).resolve().parents[1]
out = root / 'public/a2'
work = root / 'art_raw/a2'
work.mkdir(exist_ok=True, parents=True)
rng = random.Random(4812)
rand = rng.random
bpy.ops.wm.read_factory_settings(use_empty=True)
materials = {}
batches = defaultdict(lambda: [[], [], []])
part = '01 Flagstones'
def emit(mat, points, faces, uv=None):
    vs, fs, us = batches[part,mat]
    offset = len(vs)
    vs.extend((x,-z,y) for x,y,z in points)
    fs.extend(tuple(offset+i for i in f) for f in faces)
    if uv: us.extend(uv)

def grid(mat, rows, uv=None):
    n = len(rows[0])
    emit(mat, [p for row in rows for p in row],
         [(i,i+1,i+1+n,i+n) for i in range(n*(len(rows)-1)) if i%n!=n-1],uv)

def box(m,x,y,z,w,h,d):
    emit(m,[(x+a*w/2,y+b*h/2,z+c*d/2) for a in (-1,1) for b in (-1,1) for c in (-1,1)],
         [(0,1,3,2),(4,6,7,5),(0,4,5,1),(2,3,7,6),(0,2,6,4),(1,5,7,3)])

def shaft(m,x,y,z,profile,n=12):
    rows=[[(x+r*sin(tau*i/n),y+h,z+r*cos(tau*i/n)) for i in range(n)] for h,r in profile]
    vs=[p for row in rows for p in row]
    fs=[(j*n+i,j*n+(i+1)%n,(j+1)*n+(i+1)%n,(j+1)*n+i) for j in range(len(rows)-1) for i in range(n)]
    emit(m,vs,fs+[tuple(reversed(range(n))),tuple(range(len(vs)-n,len(vs)))])

def rope(m,path,r,n=5):
    path=[V(p) for p in path]
    rows=[]
    axis=None
    for i,p in enumerate(path):
        d=(path[min(i+1,len(path)-1)]-path[max(0,i-1)]).normalized()
        if axis is None: axis=d.orthogonal().normalized()
        v=d.cross(axis).normalized()
        axis=v.cross(d).normalized()
        rows.append([p+r*(axis*cos(tau*j/n)+v*sin(tau*j/n)) for j in range(n+1)])
    grid(m,rows)

def ring(m,x,y,z,r,w,n=48):
    rope(m,[(x+r*sin(tau*i/n),y+r*cos(tau*i/n),z) for i in range(n+1)],w,7)

def bevel_and_uv(name,mat,mesh):
    bm=bmesh.new()
    bm.from_mesh(mesh)
    if mat!='Flags':
        bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces))
    if mat in ['Ashlar','Trim','Coping']:
        # Only cut corners. Beveling every edge of circular ribs swamps the mesh.
        corners=[e for e in bm.edges if e.is_manifold and e.calc_face_angle(0)>1.12]
        if corners:
            bmesh.ops.bevel(bm,geom=corners,offset=.023 if mat!='Trim' else .012,
                           segments=1,affect='EDGES',clamp_overlap=True)
    if mat in ['Bell','BellInside','Filigree','Flags','Wax','Column','RoseLead','Crown','Leaf','Litter']:
        for f in bm.faces: f.smooth=True
    bm.normal_update()
    if not bm.loops.layers.uv.active:
        layer=bm.loops.layers.uv.new('UVMap')
        for f in bm.faces:
            axis=1 if mat in ('Leaf','Litter') else max(range(3),key=lambda k:abs(f.normal[k]))
            for l in f.loops:
                x,y,z=l.vert.co
                u,v=[(y,z),(x,z),(x,y)][axis]
                l[layer].uv=(u*.43,v*.43)
    bm.to_mesh(mesh)
    bm.free()

def finish():
    tint={'Flags':(.12,.14,.16),'Bell':(.34,.15,.046),'Filigree':(.54,.33,.11),'Crown':(.43,.23,.07),
          'Glass':(1,.44,.08),'Ivory':(1,.76,.29),'Ember':(.93,.16,.01),'Leaf':(.065,.12,.043),
          'Wax':(.99,.8,.52),'RoseLead':(.048,.039,.026),'Trim':(.24,.25,.25),'BellInside':(.042,.028,.016)}
    count=0
    for (name,m),(v,f,uv) in batches.items():
        data=bpy.data.meshes.new(m)
        data.from_pydata(v,[],f)
        if uv:
            assert len(uv)==len(v)
            layer=data.uv_layers.new()
            layer.data.foreach_set('uv',np.array([uv[l.vertex_index] for l in data.loops],dtype='f').ravel())
        bevel_and_uv(name,m,data)
        obj=bpy.data.objects.new(name+' - '+m,data)
        if m not in materials:
            a=bpy.data.materials.new(m); a.use_nodes=True
            b=a.node_tree.nodes.get('Principled BSDF')
            a.diffuse_color=b.inputs['Base Color'].default_value=(*tint.get(m,(.115,.13,.15)),1)
            if m in ['Bell','Filigree','Crown','RoseLead']: b.inputs['Metallic'].default_value=.75
            if m in ['Glass','Ivory','Ember']:
                b.inputs['Emission Color'].default_value=a.diffuse_color
                b.inputs['Emission Strength'].default_value=3
            if m=='Flags':
                tex=a.node_tree.nodes.new('ShaderNodeTexImage')
                tex.image=bpy.data.images.load(str(out/'flags-Diffuse.webp'))
                a.node_tree.links.new(tex.outputs[0],b.inputs['Base Color'])
            materials[m]=a
        data.materials.append(materials[m])
        if name not in bpy.data.collections:
            bpy.context.scene.collection.children.link(bpy.data.collections.new(name))
        bpy.data.collections[name].objects.link(obj)
        count+=sum(len(p.vertices)-2 for p in data.polygons)
    print('A2 triangles:',count,'objects',len(batches))
    bpy.context.preferences.filepaths.save_version=0
    bpy.ops.wm.save_as_mainfile(filepath=str(work/'FourthBell.blend'),compress=True,relative_remap=True)
    bpy.ops.export_scene.gltf(filepath=str(out/'abbey.glb'),export_format='GLB',export_image_format='NONE',
                              export_yup=True,export_animations=False,export_extras=False)
    print('Exported', (out/'abbey.glb').stat().st_size)

# Bake relief and material maps in the same coordinate system.
import sys
sys.path.insert(0,str(root/'scripts'))
from a2_paving import bake
field = np.load(work/'paving.npy') if '--reuse-paving' in sys.argv else bake(out,work)
rim=[(-3.08,-7.31),(-.98,-7.4),(1.32,-7.4),(3.5,-7.3),(5.56,-6.99),
     (7.24,-5.81),(8.71,-4.33),(9.7,-2.55),(10.29,-.61),(10.5,1.5),(10.5,3.63),(10.5,5.75),(10.5,7.78)]
def edge_z(x):
    for (a,b),(c,d) in zip(rim,rim[1:]):
        if a<=x<c:
            return b+(x-a)/(c-a)*(d-b)
    return -7.48 if x<rim[0][0] else 1.5
rows=[];uv=[]
for j in range(251):
    row=[]
    for i in range(241):
        x=(i-120)*.089
        lip=edge_z(x)
        z=lip+(11.25-lip)*j/250
        u=.5+(.904*x-.428*z)/32
        v=.5+(-.428*x-.904*z)/32
        h=field[int((1-v)*len(field)),int((u%1)*field.shape[1])]
        row.append((x,float(.036*(h-.68)),z))
        uv.append((u,v))
    rows.append(row)
# Reverse row order so the top normal points up.
grid('Flags',rows[::-1],[p for j in reversed(range(251)) for p in uv[j*241:(j+1)*241]])

part='02 The fallen hour'
origin=V((-6.83,2.38,-8.34))
Y=V((-.49,.655,-.805)).normalized()
X=Y.cross(V((0,1,0))).normalized()
Z=X.cross(Y)
def point(y,r,a):
    return origin+.845*(y*Y+r*(Z*cos(a)+X*sin(a)))

def split(y):
    return -.26+.136*sin(11*y)+.077*sin(22*y)+.079*y

def gap(y): return .018+.065*(1-y)+.32*max(0,-y-.8)
def arc(y,r,n=104):
    return [point(y,r,split(y)+gap(y)+(tau-2*gap(y))*i/n) for i in range(n+1)]

profile=[(-1.52,1.66),(-1.49,1.73),(-1.44,1.74),(-1.4,1.71),(-1.37,1.65),(-1.31,1.61),
         (-1.17,1.52),(-1.07,1.49),(-1.02,1.48),(-.94,1.43),(-.86,1.4),(-.71,1.33),(-.56,1.28),
         (-.48,1.26),(-.33,1.225),(-.21,1.2),(-.12,1.182),(0,1.16),(.13,1.14),(.22,1.132),
         (.38,1.117),(.54,1.106),(.62,1.1),(.79,1.092),(.86,1.088),(.94,1.06),(.99,1.01),
         (1.04,.94),(1.08,.78),(1.12,.72),(1.18,.41),(1.2,.16)]
outer=[arc(y,r) for y,r in profile]
inner=[arc(y,r-.16) for y,r in profile[:-1]]
grid('Bell',outer)
grid('BellInside',inner[::-1])
grid('Crown',[inner[0],outer[0]])
for j in [0,-1]:
    grid('Crown',[[a[j],b[j]] for a,b in zip(inner,outer)])
for k in [2,6,8,11,13,20,22,24,26,28]:
    y,r=profile[k]
    rope('Crown' if k in [2,8,24] else 'Filigree',arc(y,r+.007),.032 if k in [2,8,24] else .015,7)
for j in range(40):
    a=tau*j/40
    if abs((a+.26+pi)%tau-pi)<.43: continue
    for y,r in [(-.92,1.425),(.699,1.1)]:
        rope('Filigree',[point(y+.072*cos(tau*k/8),r+.019-.024*cos(tau*k/8),a+.047*sin(tau*k/8)) for k in range(9)],.011)
    if j%2==0:
        rope('Filigree',[point(y,r+.006,a+o) for y,r,o in [(.52,1.11,-.056),(.37,1.12,0),(.52,1.11,.056)]],.016)
for sign in [-1,1]:
    rope('BellInside',[point(y,r+.005,split(-.12)+sign*(.04+.51*(y+.12))) for y,r in profile[16:22]],.019)
for sign in [-1,1]:
    for k in [10,16]:
        rope('BellInside',[point(y,r+.003,split(profile[k][0])+sign*(.07+.94*(y-profile[k][0])+.039*sin(y*34))) for y,r in profile[k:k+6]],.016)
for j in range(4):
    rope('Bell',[point(1.12+.58*sin(pi*i/20),.27+.34*cos(pi*i/20),j*pi/2) for i in range(21)],.095,10)
rope('BellInside',[origin+.8*Y,origin-Y*1.12-Z*.43],.085,10)
rope('BellInside',[origin-Y*.94-Z*.4,origin-Y*1.21-Z*.46],.19,16)

part='03 Oculus'
cx,cy,cz=-6.53,4.05,-9.57
def pane(a,r,d=0,z=0):
    return (cx+r*sin(a)+d*cos(a),cy+r*cos(a)-d*sin(a),cz+z)
for j in range(96):
    a,b=tau*j/96,tau*(j+1)/96
    for r,s in zip([0,.4,.57,1.05,1.63,1.97,2.18],[.4,.57,1.05,1.63,1.97,2.18,2.42]):
        emit(rng.choice(['Ivory','Glass','Glass','Glass','Ember']),[pane(a,r),pane(a,s),pane(b,s),pane(b,r)],[(0,1,2,3)])
    rope('RoseLead',[pane(a,.45,0,.03),pane(a,2.38,0,.03)],.009)
for r,w,m in [(.36,.046,'RoseLead'),(.52,.074,'RoseLead'),(1.96,.054,'RoseLead'),(2.02,.023,'Filigree'),
              (2.35,.081,'RoseLead'),(2.46,.085,'Column'),(2.66,.16,'Column'),(2.85,.045,'Column')]:
    ring(m,cx,cy,cz+.12,r,w,96)
for j in range(12):
    a=tau*j/12
    for scale in [1,.78]:
        rope('RoseLead',[pane(a,1.24+.73*cos(k*pi/16)*scale,.32*sin(pi*k/16)*scale,.12) for k in range(33)],.048 if scale==1 else .013,7)
    for k in range(3):
        ring('RoseLead',*pane(a+k*tau/36,2.18,0,.1),.162,.025,16)
    ring('RoseLead',*pane(a+pi/12,1.745,0,.1),.175,.032,16)
    rope('RoseLead',[pane(a+pi/12,.53,0,.1),pane(a+pi/12,1.59,0,.1)],.037)
for j in range(40):
    a,b=tau*j/40+.002,tau*(j+1)/40-.002
    emit('Ashlar',[pane(t,r,0,d) for t in (a,b) for r in (2.49,3.17) for d in (-.3,.19+rand()*.06)],
         [(0,1,3,2),(4,6,7,5),(0,4,5,1),(2,3,7,6),(0,2,6,4),(1,5,7,3)])
# Set the rose deeper into the wall, inside two orders of stone mouldings.
for (section,material),(points,faces,uvs) in batches.items():
    if section==part:
        points[:]=[(cx+(x-cx)*.757,z+.79,cy+(y-cy)*.757-.36) for x,z,y in points]
cz-=.79
for r,w in [(2.34,.125),(2.55,.095),(2.69,.043)]:
    ring('Column',cx,cy-.36,cz+.19,r,w,96)
for j in range(17):
    for i in range(-4,5):
        box('Ashlar',cx+i*1.055+(j%2)*.52,j*.57+.28,cz-.64,1.04,.558,.84+rand()*.09)
wear=random.Random(7481)
for i in range(7):
    for j in range(6):
        erosion=wear.uniform(-.018,.012)
        box('Coping',cx+(j-2.5)*1.46,i*.151-.05+erosion,-6.09-i*.449,1.452,.34,.47)
        box('Trim',cx+(j-2.5)*1.46,i*.151+.063+erosion,-6.31-i*.449+.42,1.45,.066,.12)
box('Ashlar',cx,.51,-9.87,8.76,1.02,1.96)

# Fallen stone and fragments of the lip caught on the worn treads.
for i in range(116):
    j=wear.choice([1,2,3,4,5])
    x=wear.choice([-8.32,-5.38])+wear.gauss(0,.38)
    z=-6.09-j*.449+wear.uniform(-.15,.17)
    r=.017+.137*wear.random()**3
    shaft('Bell' if i%5==1 else 'Column',x,j*.151+.095,z,[(0,r),(.38*r,.87*r),(.94*r,.45*r)],5)
part='04 Cloister'
def pier(x,z,s,h):
    profile=[(0,1.23),(.21,1.23),(.24,1.16),(.29,1.1),(.88,1.1),(.96,1.16),(1.06,1.16),
             (1.11,.97),(1.22,.95),(1.29,.84),(1.34,.91),(1.43,.91),(1.46,.79),(1.5,.75)]
    shaft('Ashlar',x,0,z,[(y*s,r*s) for y,r in profile],8)
    shaft('Column',x,0,z,[(s*1.47,.72*s),(h,.7*s)],24)
    for i in range(8):
        a=tau*i/8
        u,v=x+.66*s*sin(a),z+.66*s*cos(a)
        shaft('Column',u,0,v,[(s*1.38,.23*s),(s*1.58,.22*s),(s*1.66,.16*s),(h,.16*s)],10)
    for y in [1.05*s,1.41*s,3.91*s,h-.48]:
        r=(1.17 if y<1.1*s else .924 if y<1.5*s else .86)*s
        shaft('Trim',x,y,z,[(-.055,r),(.055,r)],16)
        shaft('Crown',x,y,z,[(-.016,r+.006),(.016,r+.006)],16)
    for i in range(8):
        # Pointed recessed panels and a gilt boss on each face of the plinth.
        t=tau*(i+.5)/8
        def relief(u,v,d):
            return (x+s*(d*sin(t)+u*cos(t)),v*s,z+s*(d*cos(t)-u*sin(t)))
        rope('Trim',[relief(u,v,1.022) for u,v in
             [(-.27,.33),(-.27,.68),(-.21,.756),(0,.85),(.21,.756),(.27,.68),(.27,.33),(-.27,.33)]],.031*s)
        rope('Crown',[relief(.122*sin(k*pi/6),.575+.158*cos(k*pi/6),1.036) for k in range(13)],.021*s)
    shaft('Ashlar',x,h-.45,z,[(0,.87*s),(.22,1.05*s),(.28,1.21*s),(.55,1.21*s)],8)
for x in [cx-3.46,cx+3.46]:
    pier(x,-9.32,.88,9)
    pier(x,-6.53,.72,8)
    box('Ashlar',x,4.1,-8.09,1.01,8.2,2.91)
for x in [-9.9]:
    for z in [-4.1,.6]:
        pier(x,z,1.24 if z>4 else .72,10)
def vine(x,y,z,l):
    path=[]
    for i in range(16):
        u=x+.1*sin(i*.38)+.05*rand()
        v=y-l*i/16
        path.append((u,v,z))
        for side in [-1,1]:
            w=side*(.047+.106*rand())
            d=.14*rand()
            emit('Leaf',[(u,v,z),(u+w*.55,v+.045,z+d),(u+w,v-.114,z+d+.035),
                         (u+w*.39,v-.09,z+d),(u+w*.55,v-.04,z+d+.036)],[(0,1,4),(1,2,4),(2,3,4),(3,0,4)])
    rope('RoseLead',path,.012)
for x in [-10.31,-3.45,-3.19,-9.96]:
    for j in range(7): vine(x+.43*rand(),rand()*2.1+2.4,-6.04,1+rand()*1.37)
part='05 Balustrade'
def parapet(x,z,dx,dz):
    def block(m,u,y,w,h,d):
        box(m,x+dx*u,y,z+dz*u,w if dx else d,h,d if dx else w)
    block('Ashlar',0,.6,.68,1.2,.7)
    for y,r in [(.16,.81),(.96,.73),(1.25,.82),(1.36,.68)]:
        block('Coping',0,y,r,.135,r)
    block('Trim',1,.13,1.45,.25,.39)
    block('Coping',1,1,1.51,.155,.43)
    for i in range(4):
        u=.45+i*.36
        shaft('Column',x+dx*u,.22,z+dz*u,[(0,.122),(.106,.128),(.17,.081),(.58,.066),(.71,.133)],8)
        if rand()<.42: vine(x+dx*u-.16*dz,1.12,z+dz*u+.16*dx,.34+rand()*.69)
for sign in [-1]:
    for i in range(7): parapet(sign*10.56,-7.29+i*2,0,1)
    for i in range(3):
        rope('RoseLead',[(sign*10.45,4.3-2*sin(pi*k/40)+i*.27,-4.2+k*.245) for k in range(41)],.031)
for i in range(135):
    x,z=(rand()*13-8.5,-6.25+rand()*1.63) if i%3==0 else (-(8+rand()*2),rand()*13-7)
    r=.02+.13*rand()**3
    shaft('Ashlar' if r>.09 else 'Column',x,0,z,[(0,r),(r*.55,r*.81),(r*.83,r*.37)],5)

part='08 Gallery'
# The outer ambulatory follows the edge of the clock instead of a square grid.
def local(x,z,t,u,v,w):
    return (x+cos(t)*u-sin(t)*w,v,z+sin(t)*u+cos(t)*w)

def tracery(x,z,t,width,base,rise,thick,m):
    for side in (-1,1):
        path=[]
        for k in range(11):
            a=pi*k/30
            path.append(local(x,z,t,side*width*(2*cos(a)-1),base+rise*sin(a)/sin(pi/3),0))
        rope(m,path,thick,6)

def railing(x,z,t,length):
    def piece(u,y,w,h,d,m):
        emit(m,[local(x,z,t,u+i*w/2,y+j*h/2,k*d/2) for i in (-1,1) for j in (-1,1) for k in (-1,1)],
            [(0,1,3,2),(4,6,7,5),(0,4,5,1),(2,3,7,6),(0,2,6,4),(1,5,7,3)])
    piece(0,.56,.52,1.12,.54,'Ashlar')
    for y,r in [(.12,.68),(.24,.59),(.94,.6),(1.07,.69),(1.17,.59),(1.23,.46)]:
        piece(0,y,r,.115,r,'Coping')
    piece(length/2,.105,length,.19,.38,'Ashlar')
    piece(length/2,.82,length,.105,.32,'Trim')
    piece(length/2,.9,length,.073,.39,'Coping')
    span=(length-.52)/3
    for j in range(3):
        u=.26+span*j
        a,b,c=local(x,z,t,u+span*.5,0,0)
        tracery(a,c,t,span*.5,.43,.35,.049,'Column')
        if j:
            a,b,c=local(x,z,t,u,0,0)
            shaft('Column',a,.18,c,[(0,.082),(.11,.075),(.17,.05),(.31,.054),(.36,.082)],7)
    for i in range(rng.choice([0,0,2,3,5])):
        u=rand()*.76-.28
        a,b,c=local(x,z,t,u,1.28 if abs(u)<.32 else .95,.24)
        vine(a,b,c,.37+rand()*.76)

for (x,z),(a,b) in zip(rim,rim[1:]):
    railing(x,z,atan2(b-z,a-x),sqrt((a-x)**2+(b-z)**2))

# Narrow mullions, recessed panes and corbels across the chasm.
for i in range(15):
    t=-.45+i*.173
    x,z=19*sin(t),-19*cos(t)
    top=rand()*5+.5
    for u in [-1.48,1.48]:
        a,b,c=local(x,z,t,u,0,0)
        shaft('Ashlar',a,-17,c,[(0,.39),(top+16,.27),(top+16.21,.37),(top+16.4,.35),(top+17,.31)],8)
        shaft('Column',a,top,c,[(0,.42),(.22,.38),(.4,.31),(2.39,.023)],8)
    for level in [top-3.5,top-9.7]:
        tracery(x,z,t,1.49,level,3,.16,'Column')
        for u in [-.72,.72]:
            a,b,c=local(x,z,t,u,0,0)
            tracery(a,c,t,.71,level,1.93,.068,'Column')
            for du in [-.26,.26]:
                if rand()<.53:
                    emit('Lantern',[local(x,z,t,u+du+s,v,-.22) for s,v in [(-.052,level-.74),(.052,level-.74),(.052,level+.18),(0,level+.45),(-.052,level+.18)]],[(0,1,2,3,4)])
        shaft('Column',x,level-4.2,z,[(0,.128),(4.16,.093),(4.32,.176)],8)
        rope('Column',[local(x,z,t,.4*sin(i*pi/8),level+1.97+.4*cos(i*pi/8),0)
                       for i in range(17)],.072)

# Scatter leaves and rubble mainly at the base of walls.
for i in range(620):
    a,b=rng.choice(rim[:10]+[(-3.25,-5.62),(-9,-4.51),(-9,.51),(-8.7,3.5)])
    u=rand()**1.45*1.84
    x,z=a+u*cos(i*4.1),b+u*sin(i*4.1)
    if x*x+z*z<38 or z<edge_z(x) or x>10.45: continue
    t=rand()*tau
    r=.023+rand()**1.8*.096
    emit('Litter' if rand()<.6 else 'Leaf',[local(x,z,t,r*d,.022+h*r,r*w) for d,h,w in
         [(-1,0,0),(-.19,.11,.42),(1,.3,0),(.16,0,-.51),(-.12,.32,0)]],[(0,1,4),(1,2,4),(2,3,4),(3,0,4)])

part='07 Forecourt'
for x in [-7.66]:
    pier(x,8.98,1.26,13)
    for j in range(9): vine(x-.99+rand()*.52,1.6+rand()*.6,8.1,1.84)
for j in range(10): parapet(-9.75+2*j,10.68,1,0)
for x in [-10.56,10.56]:
    for i in range(2): parapet(x,6.71+i*2,0,1)
part='09 Ivy'
# Windblown clusters drape over the coping, with shorter stems at the edge.
def ivy(x,z,t,height,spread,depth):
    for i in range(8):
        u=(i/7-.5)*spread
        length=(.23+.83*rand())*(1-abs(u)/spread)
        path=[]
        for j in range(8):
            w=j/7
            lateral=u+.09*sin(7*w+i)
            drop=w*length
            face=depth*(.46+.61*sin(min(w*6,pi/2)))
            v=height+.035-drop
            path.append(local(x,z,t,lateral,v,face))
            for s in (-1,1):
                r=(.05+rand()*.09)*(1-.37*w)
                a=rand()*.9
                leaf=[local(x,z,t,lateral+s*r*(p+a*q),v-r*q,face+r*d)
                      for p,q,d in [(0,0,0),(.67,-.24,.34),(.69,.21,.41),(1,.4,.27),
                                    (.45,.57,.45),(.15,1.18,.4),(-.35,.41,.27),(.24,.28,.64)]]
                emit('Leaf',leaf,[(k,(k+1)%7,7) for k in range(7)])
        rope('RoseLead',path,.009,4)

for k in [0,2,4,6,7,9]:
    x,z=rim[k]
    a,b=rim[k+1]
    t=atan2(b-z,a-x)
    ivy(x,z,t,1.31,.66,.314)
    if k%3:
        x,z=x*.68+a*.32,z*.68+b*.32
        ivy(x,z,t,.98,.8,.19)
for x,z in [(-9.88,-6.54),(-3.09,-6.53),(-9.86,.6),(-7.9,8.3)]:
    ivy(x,z,0 if z<2 else pi,1.14,.84,.67)

part='09 Ironwork'
# Forged links on the outer chain, alternating between two planes.
shaft('Column',10.5,1.19,1.5,[(0,.24),(.23,.25),(.38,.19),(4.91,.124),(5.12,.18),
                                 (5.21,.24),(5.35,.25),(5.62,.19),(6.4,.01)],10)
for h in [1.51,3.1,4.82,6.49]:
    shaft('Crown',10.5,h,1.5,[(-.045,.201 if h<6 else .26),(.045,.201 if h<6 else .26)],10)
ring('RoseLead',10.41,6.45,1.37,.158,.038,18)
for j in range(50):
    u=j/49
    x,y,z=9.64+u*.77,1.18+u*5.17-1.29*sin(pi*u),-2.55+u*3.92
    axis=V((.77,5.17-1.29*pi*cos(pi*u),3.92)).normalized()
    cross=axis.cross(V((0,1,0))).normalized()
    if j%2: cross=axis.cross(cross)
    rope('RoseLead',[V((x,y,z))+axis*(.063+.061*u)*cos(k*pi/6)+cross*.051*sin(k*pi/6)
                     for k in range(13)],.014,4)

# A few trailing leaves catch on the bridge and under the stairs.
for x,z in [(-9.86,-6.06),(-10.17,-6.05),(-3.24,-6.05),(-2.95,-6.07)]:
    ivy(x,z,0,2.89+rand()*1.46,.52,.14)
part='06 Votives'
for x,z,y in [(-3.82,-5.85,0),(-8.7,-5.8,0),(-8.9,.35,0),(9.49,.72,0),(6.38,-5.72,0),(-1.25,-6.96,0)]:
    for i in range(4+int(rand()*5)):
        u,v=x+rand()*.62-.31,z+rand()*.34
        h=.07+rand()*.23
        shaft('Wax',u,y,v,[(0,.052),(h,.046)],9)
        shaft('Ivory',u,y+h,v,[(0,.009),(.044,.032),(.072+rand()*.035,.001)],7)
# Attached buttress shafts and recessed blind arcades on the two near piers.
part='10 Crossing'
for x,z in [(-9.86,3.18),(5.02,9.32)]:
    pier(x,z,1.43,12)
    shaft('Ashlar',x,.08,z,[(0,1.92),(.2,1.92),(.29,1.75),(1.53,1.66),(1.65,1.73)],12)
    for y,r in [(1.65,1.75),(1.8,1.59),(2.02,1.41),(2.28,1.29),(2.43,1.27)]:
        shaft('Column',x,y,z,[(-.085,r-.085),(-.03,r),(.029,r),(.084,r-.075)],32)
        shaft('Crown',x,y,z,[(-.014,r+.005),(.014,r+.005)],32)
    for k in range(12):
        t=k*tau/12
        u,v=x+1.59*sin(t),z+1.59*cos(t)
        shaft('Column',u,.23,v,[(0,.21),(.17,.22),(.24,.148),(1.13,.136),(1.21,.218),(1.34,.2)],8)
        a=t+pi/12
        tracery(x+1.69*sin(a),z+1.69*cos(a),-a,.34,.96,.49,.061,'Trim')
        if k%2==0:
            ivy(x+1.39*sin(a),z+1.39*cos(a),-a,1.79,.63,.38)
    for y in [2.56,3.84,5.14,6.45]:
        shaft('Trim',x,y,z,[(0,1.179),(.056,1.18)],32)

# Deep buttresses alternate with recessed stained-glass bays behind the gallery.
part='11 Nave'
for j in range(10):
    t=.22+j*.15
    x,z=22*sin(t),-22*cos(t)
    top=1.6+1.1*sin(j*.89)+(.85 if j%4==0 else 0)
    def course(u,v,w,width,h,d,m='Nave'):
        emit(m,[local(x,z,t,u+i*width/2,v+k*h/2,w+l*d/2)
             for i in (-1,1) for k in (-1,1) for l in (-1,1)],
             [(0,1,3,2),(4,6,7,5),(0,4,5,1),(2,3,7,6),(0,2,6,4),(1,5,7,3)])
    course(0,top-10,0,3.38,20,.93)
    for y in [top,top-5.65]:
        course(0,y,.42,3.36,.19,.52)
        course(0,y-.19,.42,3.36,.11,.36)
        for u in [-.65,0,.65]:
            a,b,c=local(x,z,t,u,y-2.03,.52)
            tracery(a,c,t,.315,b,.92,.058,'Nave')
            for side in [-1,1]:
                course(u+.31*side,y-3.34,.53,.085,2.72,.16)
            for col in [-.115,.115]:
                for row in range(5):
                    course(u+col,y-2.09-row*.48,.5,.142,.397,.031,
                           'Lantern' if (j*17+row//3+int(u*4))%5==1 else 'RoseLead')
    course(-1.45,top-8.4,.83,.61,18.4,1.42)
    for y in [top+.85,top-1.24,top-4.86,top-9.1]:
        course(-1.45,y,.86,.75,.23,1.52)
    a,b,c=local(x,z,t,-1.45,top+.95,.89)
    shaft('Nave',a,b,c,[(0,.54),(.4,.51),(.5,.38),(3.14,.018)],8)

finish()
