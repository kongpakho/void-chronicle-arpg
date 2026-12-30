"""Fourth Bell armours. Mesh coordinates are joint-local, Y up, in metres."""
from pathlib import Path
from collections import defaultdict
from math import sin, cos, tau, pi, sqrt
import bpy
import bmesh
from mathutils import Vector

root=Path(__file__).resolve().parents[1]
work=root/'art_raw/a2'
out=root/'public/a2'
work.mkdir(parents=True,exist_ok=True)
out.mkdir(parents=True,exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
parts=defaultdict(lambda: [[],[]])

def emit(m,pts,faces):
    v,f=parts[role,joint,m]
    k=len(v)
    v.extend((x,-z,y) for x,y,z in pts)
    f.extend(tuple(i+k for i in face) for face in faces)

def sheet(m,rows,loop=False,caps=False):
    n=len(rows[0])
    pts=[p for row in rows for p in row]
    faces=[]
    for j in range(len(rows)-1):
        for i in range(n if loop else n-1):
            a=j*n+i
            b=j*n+(i+1)%n
            faces.append((a,b,b+n,a+n))
    if caps:
        faces.extend([tuple(reversed(range(n))),tuple(range(len(pts)-n,len(pts)))])
    emit(m,pts,faces)

def loft(m,profile,n=32,flute=0,warp=0):
    rows=[]
    for y,rx,rz,*offset in profile:
        z=offset[0] if offset else 0
        row=[]
        for i in range(n):
            a=tau*i/n
            r=1+flute*cos(a*8)
            row.append((rx*r*sin(a),y+warp*cos(4*a),z+rz*r*cos(a)))
        rows.append(row)
    sheet(m,rows,True,True)

def wire(m,pts,r,n=5):
    path=list(map(Vector,pts))
    rows=[]
    u=None
    for i,p in enumerate(path):
        tangent=(path[min(i+1,len(path)-1)]-path[max(i-1,0)]).normalized()
        if u is None: u=tangent.orthogonal()
        v=tangent.cross(u).normalized()
        u=v.cross(tangent).normalized()
        rows.append([p+r*(u*cos(tau*k/n)+v*sin(tau*k/n)) for k in range(n)])
    sheet(m,rows,True)

def hoop(m,x,y,z,r,thick,n=32):
    wire(m,[(x+r*sin(tau*i/n),y+r*cos(tau*i/n),z) for i in range(n+1)],thick,7)

def bosslet(m,x,y,z,r,h=None,d=None):
    h=h or r
    d=d or r
    sheet(m,[[(x+u*r*cos(tau*k/10),y+u*h*sin(tau*k/10),z+v*d) for k in range(10)]
             for v,u in [(-1,.12),(-.53,.86),(0,1),(.62,.82),(1,.12)]],True,True)

def ridge(m,sections):
    for s in [-1,1]:
        sheet(m,[[(s*w*u,y+lift*u*u,front+(edge-front)*(.51*u+.49*u*u)) for u in [0,.16,.4,.67,.87,1]]
                 for y,w,front,edge,lift in sections])

def band(m,y,r,d,h=.012,z=0,warp=0):
    loft(m,[(y-h,r*.954,d*.954,z),(y-h*.55,r,d,z),(y+h*.55,r,d,z),(y+h,.95*r,.95*d,z)],32,warp=warp)

def bezel(m,x,y,z,w,h,d,c):
    # Clipped corners and separate face bevels preserve the cutting edge in profile.
    rows=[]
    for dz,b in [(-d,.012),(-d+.013,0),(d-.013,0),(d,.012)]:
        a=w-b
        t=h-b
        rows.append([(x+i,y+j,z+dz) for i,j in [(-a+c,-t),(a-c,-t),(a,-t+c),(a,t-c),(a-c,t),(-a+c,t),(-a,t-c),(-a,-t+c)]])
    sheet(m,rows,True,True)

steel='Steel'
trim='Gilt'
dark='Black'
edge='Edge'
for role in ('Vesper','Sexton'):
    heavy=role=='Sexton'
    joint='Head'
    if heavy:
        loft(steel,[(-.111,.247,.229),(-.098,.251,.235),(-.072,.228,.219),(.058,.201,.211),
                    (.185,.181,.184),(.259,.154,.155),(.302,.118,.124),(.338,.061,.068),(.351,.02,.022)],48,.016)
        band(trim,-.096,.255,.241,.013)
        band(dark,-.065,.232,.226,.009)
        band(trim,.192,.187,.191,.008)
        band(trim,.327,.096,.094,.011)
        hoop(trim,0,.399,0,.056,.015,24)
        for i in range(10):
            a=tau*(i+.5)/10
            wire(trim,[(sin(a)*r,y,cos(a)*r) for r,y in [(.237,-.078),(.209,.053),(.186,.19),(.158,.254),(.115,.312),(.067,.342)]],.005)
            bosslet(trim,.236*sin(a),-.046,.232*cos(a),.009)
        ridge(dark,[(-.092,.022,.265,.232,0),(.067,.115,.263,.188,.053),(.166,.078,.229,.181,.015)])
        wire('Fire',[(0,-.035,.268),(0,.061,.272),(0,.137,.251)],.011,8)
        for s in [-1,1]:
            wire(trim,[(s*.019,-.094,.257),(s*.026,.054,.26),(s*.127,.113,.181),(s*.186,.141,.071)],.009)
            wire(dark,[(s*.017,.057,.261),(s*.12,.103,.195),(s*.178,.124,.09)],.019)
            wire('Fire',[(s*.019,.06,.28),(s*.09,.093,.225)],.004)
    else:
        loft(steel,[(-.077,.085,.116),(-.022,.135,.16),(.071,.149,.177),(.153,.156,.177),
                    (.21,.139,.155),(.264,.094,.115),(.286,.051,.072),(.295,.006,.01)],48)
        band(trim,.131,.159,.185,.007)
        loft(trim,[(.275,.067,.078),(.293,.068,.075),(.312,.038,.043),(.33,.034,.035)])
        ridge(dark,[(-.073,.072,.196,.129,.015),(.046,.146,.231,.071,.023),(.125,.147,.219,.061,.026)])
        ridge(steel,[(-.078,.045,.201,.14,.007),(-.041,.117,.224,.105,.013),(.045,.145,.245,.081,.006)])
        ridge(edge,[(.074,.149,.24,.082,.013),(.109,.151,.226,.071,.01),(.156,.126,.179,.085,.008)])
        for s in [-1,1]:
            wire(trim,[(0,.048,.245),(s*.085,.05,.177),(s*.143,.055,.084),(s*.156,.079,.011)],.005)
            wire(trim,[(s*.018,.119,.223),(s*.028,.191,.17),(s*.024,.267,.105),(s*.013,.295,-.014),(s*.022,.235,-.139),(s*.033,.143,-.176)],.005)
            wire('Ice',[(0,.062,.235),(s*.066,.072,.179),(s*.121,.081,.114)],.004)
            for j in range(3):
                a=.036+j*.022
                wire(dark,[(s*a,.024,.25-a*.76),(s*(a+.008),-.015,.232-a*.78)],.004)
            bosslet(trim,s*.151,.081,.024,.014,.042,.043)
            bosslet(dark,s*.164,.081,.024,.008,.027,.028)
            bosslet(edge,s*.172,.081,.024,.009)
        for j in range(3):
            y=-.022-j*.032
            loft(steel,[(y,.134,.161,-.019),(y+.027,.141,.169,-.012)])
            band(trim if j==2 else edge,y,.137,.163,.004,-.018)

    joint='spine_03'
    # Fluted cuirass, shaped to leave the existing phase core unobstructed.
    loft(steel,[(-.155,.151,.125,-.015),(-.096,.199,.152),(.013,.254,.182),(.104,.276,.201),
                (.159,.26,.185),(.205,.189,.152),(.227,.135,.118)],40,.016)
    for i in range(4):
        y=-.21+i*.05
        r=.188+i*.014
        loft(steel,[(y-.026,r,.165,-.012),(y-.012,r+.005,.167,-.012),(y+.039,r-.012,.154,-.009)])
        band(trim if i==0 else edge,y-.023,r+.004,.169,.005,-.012)
    for s in (-1,1):
        for i in range(3):
            wire(trim if i==0 else edge,[(0,-.078+i*.039,.168+i*.016),(s*.113,-.018+i*.04,.182),
                (s*.192,.085+i*.025,.154),(s*.211,.158+i*.007,.105)],.006 if i==0 else .003)
        for i in range(3):
            bosslet(trim,s*(.15+i*.028),.154-i*.025,.158-i*.016,.009)
    if not heavy:
        ridge(steel,[(-.119,.017,.177,.162,0),(.012,.114,.223,.157,.062),(.115,.166,.237,.152,.024),
                      (.18,.109,.19,.14,0)])
        hoop(trim,0,.087,.232,.054,.006)
        for s in (-1,1):
            wire(trim,[(0,-.081,.193),(s*.042,.042,.22),(s*.133,.136,.175),(s*.173,.172,.14)],.005)
        bosslet('Ice',0,.084,.241,.012,.031,.009)
    for side in ('l','r'):
        sign=-1 if side=='l' else 1
        joint='upperarm_'+side
        size=1.21 if heavy else .948
        # Scalloped lames slide beneath the raised shoulder cap.
        for i in reversed(range(4)):
            r=(.191-i*.016)*size
            y=.047+i*.059
            scallop=.013-i*.001
            loft(steel,[(y-.229,r*.12,r*.12),(y-.206,r*.51,r*.54),(y-.166,r*.776,r*.81),
                        (y-.107,r*.94,r*.93),(y-.052,r*.988,r*.99),(y-.013,r,r),(y,r*1.018,r*1.026)],
                        40,.012,scallop)
            band(trim if not i or heavy else edge,y,r*1.039,r*1.036,.008,warp=scallop)
            band(dark,y-.019,r*1.025,r*1.024,.004,warp=scallop)
            for j in range(9):
                a=tau*(j+.5)/9
                bosslet(trim,r*sin(a),y-.032+scallop*cos(4*a),r*cos(a),.007)
        for j in range(8):
            a=j*tau/8
            r=.191*size
            if j%2==0:
                for b in (-1,1):
                    wire(trim,[(sin(a+b*o)*r*k,h+.013*cos(4*(a+b*o)),cos(a+b*o)*r*k)
                               for o,k,h in [(0,.83,-.118),(.19,.97,-.062),(.29,1,-.029),(0,1.02,.015)]],.0028)
            wire(trim if j%2==0 else edge,[(sin(a)*r*k,h+.013*cos(4*a),cos(a)*r*k) for h,k in
                [(-.185,.11),(-.159,.547),(-.119,.82),(-.06,.968),(.009,1.005)]],.004)
        joint='lowerarm_'+side
        loft(steel,[(-.06,.048,.055),(-.011,.101,.101),(.057,.105,.1),(.133,.083,.085),
                    (.212,.066,.072),(.249,.065,.067)],32,.04)
        for y,r in [(.012,.11),(.067,.108),(.194,.078),(.231,.076)]:
            band(trim if y<.025 or y>.21 else edge,y,r,r,.007)
        bosslet(steel,.096*sign,.011,0,.04,.091,.085)
        bosslet(trim,.131*sign,.011,0,.009,.05,.05)
        bosslet(dark,.14*sign,.011,0,.008,.039,.039)
        for s in (-1,1):
            wire(trim,[(.093*sign,.057,s*.053),(.085*sign,.125,s*.029),(.069*sign,.19,0)],.004)
        joint='calf_'+side
        loft(steel,[(-.08,.065,.08,-.022),(-.031,.117,.135,-.022),(.055,.126,.122,-.023),
                    (.156,.115,.121),(.281,.092,.094),(.353,.076,.082),(.443,.089,.09)],32,.035)
        ridge(steel,[(-.124,.019,-.133,-.106,0),(-.057,.114,-.181,-.079,.017),
                     (.018,.139,-.207,-.054,.023),(.092,.089,-.166,-.078,-.016),(.147,.006,-.129,-.112,0)])
        ridge(steel,[(.094,.105,-.147,-.058,.013),(.17,.084,-.137,-.064,.008),
                     (.326,.062,-.118,-.053,0),(.406,.074,-.111,-.036,0),(.45,.075,-.104,-.047,-.011)])
        for s in (-1,1):
            wire(trim,[(0,-.12,-.134),(.094*s,-.056,-.119),(.126*s,.032,-.092),(.071*s,.077,-.108),(0,.145,-.132)],.005)
            wire(edge,[(s*.064,.137,-.108),(s*.038,.253,-.104),(s*.027,.373,-.104)],.0035)
        for y,r in [(.361,.086),(.398,.091),(.439,.097)]:
            band(trim if y==.398 else edge,y,r,r+.005,.006)
        bosslet(trim,-sign*.121,.018,-.021,.015,.053,.058)
        bosslet(steel,-sign*.136,.018,-.021,.012,.037,.04)

        joint='thigh_'+side
        # Separate hip guards overlap the cuirass, each tail follows its own leg.
        for i in range(3):
            y=.068+.074*i
            rad=.154-i*.008
            loft(steel,[(y-.076,rad*.91,rad*.94),(y-.032,rad,rad),(y+.048,rad,rad,.004)],
                 28,.024,.018)
            band(trim if i==0 or heavy else edge,y+.047,rad+.004,rad+.004,.006,.004,.018)
        loft(steel,[(.25,.129,.124),(.357,.097,.112),(.405,.092,.096)])
        band(dark,.322,.117,.12,.013)
        for s in [-1,1]:
            wire(trim,[(s*.078,.031,-.134),(s*.083,.169,-.121),(s*.064,.246,-.129),(0,.305,-.147)],.0038)
        def tail(u,t):
            ripple=.013*cos(u*6.7+1.37*t)
            torn=.056*sin(16*u+3*sign)*t**7 if heavy else .006*cos(7*u)*t**4
            return (u*(.089 if heavy else .068)+sign*.054+.024*sign*t*t,
                    .024+t*(.394 if heavy else .266)-abs(u)*.059*t**3+torn,
                    -.173-.035*t+ripple+.017*u*u)
        sheet('Linen',[[tail(j/12-1,i/15) for j in range(25)] for i in range(16)])
        for s in [-1,1]:
            wire(trim,[tail(s*.88,i/15) for i in range(15)],.003)
        for j in range(4):
            x,y,z=tail(-.76+j*.506,.075)
            bosslet(trim,x,y,z-.009,.007)
        joint='pelvis'
        for k in range(13):
            t=k/12
            a=(.034+.195*t)*sign
            y=.081-.126*sin(pi*t*.81)
            z=.201-.099*t*t
            wire(trim,[(a+.015*sin(i*tau/10),y+.012*cos(i*tau/10),z+.01*(k%2)*sin(i*tau/10))
                       for i in range(11)],.0038,4)
    band(dark,.062,.206,.16,.036)
    bosslet(trim,0,.068,.179,.056,.058,.02)
    hoop(trim,0,.068,.193,.067,.006)
    joint='weapon'
    loft(dark,[(-.28,.038,.038),(-.23,.04,.04),(.135,.033,.033),(.18,.038,.038)],16)
    for j in range(9):
        band(trim if j in [0,8] else steel,-.218+j*.044,.041,.041,.005)
    bosslet(trim,0,-.274,0,.05,.063,.05)
    if heavy:
        loft(dark,[(.127,.053,.053),(.443,.048,.048),(.7,.054,.054),(.92,.084,.084)],20,.055)
        for y in [.155,.245,.467,.735,.832,.886]:
            band(trim,y,.071,.071,.015)
        loft(steel,[(.824,.07,.07),(.87,.118,.118),(.954,.147,.146)])
        bezel(steel,0,1.18,0,.54,.244,.18,.041)
        for s in (-1,1):
            bezel(dark,s*.476,1.18,0,.072,.247,.187,.025)
            bezel(trim,s*.416,1.18,0,.021,.249,.19,.016)
            bezel(edge,s*.525,1.18,0,.039,.248,.182,.018)
            for z in [-.198,.198]:
                for i in [-1,0,1]:
                    bosslet(trim,s*.474,1.18+i*.157,z,.019,.019,.009)
            z=s*.196
            for x in [-.352,.352]:
                for y in [1.029,1.331]:
                    bosslet(trim,x,y,z,.014,.014,.009)
                wire(trim,[(x,.993,z),(x*.66,1.18,z),(x,1.365,z)],.006)
            for y in [.981,1.379]:
                wire(trim,[(-.402,y,z),(.402,y,z)],.009)
            for r in [.169,.143]:
                hoop(trim,0,1.18,z,r,.009,40)
            for k in range(12):
                a=k*tau/12
                wire(trim,[(sin(a)*r,1.18+cos(a)*r,z) for r in [.104,.149]],.005,4)
            for a in [.48,2.1]:
                wire(trim,[(0,1.18,z),(sin(a)*.126,1.18+cos(a)*.126,z)],.009)
            bosslet(trim,0,1.18,z,.031,.031,.012)
            bosslet('Fire',0,1.18,z*1.078,.013)
        for side in [-1,1]:
            # Iron ends with a recessed border and a compass rose.
            for w,h in [(.132,.191),(.114,.171)]:
                wire(trim,[(side*.565,y+1.18,z) for y,z in [(-h+.023,-w),(-h,-w+.023),
                     (-h,w-.023),(-h+.023,w),(h-.023,w),(h,w-.023),(h,-w+.023),(h-.023,-w),(-h+.023,-w)]],.004)
            wire(trim,[(side*.565,1.18+.095*cos(k*pi/12),.095*sin(k*pi/12)) for k in range(25)],.006)
            for j in range(4):
                a=j*pi/2
                wire(trim,[(side*.565,1.18+r*cos(a+b),r*sin(a+b)) for r,b in
                           [(.021,-.75),(.10,0),(.021,.75)]],.005)
            bosslet(trim,side*.565,1.18,0,.005,.016,.016)
        # The exposed crown of the maul carries a clock visible from the arena camera.
        for r in [.124,.156]:
            wire(trim,[(r*sin(i*tau/32),1.432,r*cos(i*tau/32)) for i in range(33)],.007)
        for a in [.62,2.64]:
            wire(trim,[(sin(a)*r,1.434,cos(a)*r) for r in [-.043,.127]],.008)
    else:
        sections=[(.192,.062),(.327,.066),(.541,.052),(1.385,.035),(1.59,.021),(1.69,.0003)]
        for s in [-1,1]:
            for f in [-1,1]:
                for a,b,k,l,m in [(0,.2,.31,.39,steel),(.2,.76,.39,.18,edge),(.76,1,.18,0,'Hone')]:
                    sheet(m,[[(s*a*w,y,f*w*k),(s*b*w,y,f*w*l)] for y,w in sections])
            wire(trim,[(0,.188,0),(s*.084,.16,0),(s*.184,.175,0),(s*.269,.25,0)],.019,8)
            wire(steel,[(0,.155,0),(s*.112,.134,0),(s*.184,.158,0),(s*.256,.225,0)],.011)
            bosslet(trim,s*.268,.247,0,.024,.037,.02)
            wire(trim,[(0,.175,s*.035),(0,.33,s*.027),(0,.72,s*.02)],.004)
        bosslet(trim,0,.184,0,.079,.101,.039)
        for s in [-1,1]:bosslet('Ice',0,.184,s*.041,.027,.041,.011)

role='Sexton'
joint='dial'
for r,w,m in [(.517,.022,dark),(.523,.009,trim),(.595,.027,steel),(.614,.009,trim),(.576,.006,trim)]:
    hoop(m,0,0,0 if m!=trim else .018,r,w,72)
    if m==trim:hoop(m,0,0,-.018,r,w,72)
for k in range(24):
    a=tau*k/24
    for d in ([-.021,.021] if k%2==0 else [0]):
        wire(trim,[(r*sin(a+d),r*cos(a+d),0) for r in ([.292,.588] if not k%2 else [.493,.59])],.009,6)
    if k%2==0:bosslet(trim,.598*sin(a),.598*cos(a),0,.019,.019,.037)
hoop(trim,0,0,0,.286,.015,48)
for s in (-1,1):
    wire(steel,[(0,-.55,0),(s*.191,-.27,0),(s*.26,.08,0)],.023)
joint='pointer'
for f in [-1,1]:
    ridge(trim,[(-.188,.004,.009*f,0,0),(-.13,.044,.023*f,0,0),(0,.021,.028*f,0,0),
                (.436,.014,.023*f,0,0),(.528,.036,.019*f,0,0),(.756,.001,.002*f,0,0)])
bosslet(trim,0,0,0,.06,.06,.056)

tints={'Steel':(.16,.174,.19),'Gilt':(.56,.31,.108),'Edge':(.42,.48,.52),'Hone':(.81,.88,.93),
       'Linen':(.15,.079,.053),'Black':(.025,.02,.019),'Ice':(.16,.69,.75),'Fire':(1,.19,.018)}
materials={}
count=0
for (role,joint,m),(points,faces) in parts.items():
    name='__'.join((role,joint,m))
    data=bpy.data.meshes.new(name)
    data.from_pydata(points,[],faces)
    bm=bmesh.new()
    bm.from_mesh(data)
    bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces))
    bm.normal_update()
    uv=bm.loops.layers.uv.new('UVMap')
    for face in bm.faces:
        face.smooth=joint!='weapon' or m=='Gilt'
        axis=max(range(3),key=lambda k:abs(face.normal[k]))
        for corner in face.loops:
            x,y,z=corner.vert.co
            u,v=[(y,z),(x,z),(x,y)][axis]
            corner[uv].uv=(u*2.14,v*2.14)
    for e in bm.edges:
        if e.is_manifold and e.calc_face_angle(0)>.95: e.smooth=False
    bm.to_mesh(data)
    bm.free()
    obj=bpy.data.objects.new(name,data)
    if m not in materials:
        mat=bpy.data.materials.new(m)
        mat.diffuse_color=(*tints[m],1)
        mat.metallic=.78
        mat.roughness=.37
        materials[m]=mat
    data.materials.append(materials[m])
    if role not in bpy.data.collections:
        bpy.context.scene.collection.children.link(bpy.data.collections.new(role))
    bpy.data.collections[role].objects.link(obj)
    count+=sum(len(f.vertices)-2 for f in data.polygons)
    # Keep the authoring file as an exploded set of parts. GLB stays joint-local.
    obj['socket']=joint
    obj['role']=role
    obj['finish']=m
bpy.ops.export_scene.gltf(filepath=str(out/'vestments.glb'),export_format='GLB',export_yup=True,
                          export_animations=False,export_extras=True)
for obj in bpy.context.scene.objects:
    joint=obj['socket']
    row={'Head':2.18,'spine_03':1.54,'upperarm':1.54,'lowerarm':1.07,'calf':.48,'weapon':.54,'dial':2.04,'pointer':2.04}
    col={'weapon':-1.42,'dial':1.52,'pointer':1.52}
    obj.location.x=(0 if obj['role']=='Vesper' else 3.8)+col.get(joint,0)+(.53 if joint.endswith('_l') else -.53 if joint.endswith('_r') else 0)
    obj.location.z=row.get(joint,row.get(joint.split('_')[0],0))
    if joint.startswith('thigh_'):obj.location.z=.956
    if joint=='pelvis':obj.location.z=1.104
    if joint.endswith(('_l','_r')):obj.rotation_euler[1]=pi
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=str(work/'Vestments.blend'),compress=True)
print('Armour triangles',count,'bytes',(out/'vestments.glb').stat().st_size)
