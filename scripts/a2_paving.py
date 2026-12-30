"""Bake one non-repeating 32 m paving atlas. Called by a2-abbey.py in Blender."""
import subprocess
import numpy as np


def bake(out, work):
    size = 3072
    gen = np.random.default_rng(717)
    def read(name, n):
        data = subprocess.check_output(['ffmpeg', '-v', 'error', '-i', str(work/'maps'/name),
                                        '-vf', f'scale={n}:{n}', '-pix_fmt', 'gray', '-f', 'rawvideo', '-'])
        return np.frombuffer(data, np.uint8).reshape(n,n).astype('f')/255

    def write(name, rgb):
        rgb = np.clip(rgb*255, 0, 255).astype('uint8')
        subprocess.run(['ffmpeg','-nostdin','-loglevel','error','-y','-f','rawvideo','-pix_fmt','rgb24',
                        '-s', f'{size}x{size}', '-i','-', '-c:v','libwebp','-q:v','93',
                        str(out/f'flags-{name}.webp')], input=rgb.tobytes(), check=True)

    def noise(n):
        # Interpolated, seeded variations at several physical scales.
        knots = gen.standard_normal((n+1,n+1),dtype='f')
        u = np.arange(size,dtype='f')*(n/size)
        i = u.astype('i')
        f = u-i.astype('f')
        f *= f*(3-2*f)
        row = knots[:,i]*(1-f)+knots[:,i+1]*f
        return row[i]*(1-f[:,None])+row[i+1]*f[:,None]

    # Distort the joints before measuring the distance to each slab edge.
    dust = gen.standard_normal((size,size),dtype='f')
    grit = noise(625)*.56+noise(141)*.44+dust*.49
    weather = noise(15)*.58 + noise(47)*.31 + noise(177)*.22 + grit*.12
    x = np.arange(size,dtype='f')[None,:] + noise(75)*1.35 + grit*.86
    y = np.arange(size,dtype='f')[:,None] + noise(53)*1.21 + grit*.71
    edges = np.cumsum(gen.uniform(54,91,64)).astype('f')-56
    row = np.searchsorted(edges,y).astype('i')
    widths = gen.uniform(48,96,(65,66)).astype('f')
    joints = widths.cumsum(axis=1)-gen.uniform(5,52,(65,1)).astype('f')
    col = np.zeros_like(row)
    for r in range(row.max()+1):
        lo,hi = max(0,int(edges[max(r-1,0)])-9) if r else 0,min(size,int(edges[r])+10)
        band = np.s_[lo:hi,:]
        col[band] = np.where(row[band]==r,np.searchsorted(joints[r],x[band]),col[band])
    dx = np.minimum(joints[row,col]-x,x-joints[row,col]+widths[row,col])
    dy = np.minimum(edges[row]-y,y-np.where(row>0,edges[row-1],-68))
    variation = gen.standard_normal(widths.shape,dtype='f')[row,col]
    chip = np.maximum(0,5.1+variation*2.6+grit*1.5-dx-dy)
    edge = np.maximum(0,np.minimum(dx,dy)-chip*.64)
    joint = np.exp(-edge*1.17)
    bevel = np.exp(-edge*.37)
    # Hairline fractures on individual slabs. Fade each branch before the next joint.
    fracture = np.zeros_like(edge)
    for _ in range(245):
        i,j=gen.integers(118,size-118,size=2)
        r,c=row[i,j],col[i,j]
        phi=gen.uniform(0,2*np.pi)
        for branch in [0,1]:
            angle=phi+branch*1.24
            u,v=float(i),float(j)
            steps=gen.integers(9,23) if not branch else gen.integers(4,10)
            for k in range(steps):
                angle+=gen.normal(0,.37)
                for _ in range(4):
                    u+=np.cos(angle)
                    v+=np.sin(angle)
                    a,b=round(u),round(v)
                    if row[a,b]!=r or col[a,b]!=c: break
                    fracture[a,b]=max(fracture[a,b],(1.-k/steps)**.43)
    # Blend stone and weathered rock at unequal scales to break up the courses.
    rock = read('lichen-Diffuse.jpg',1024)
    stone = read('flags-Diffuse.jpg',1536)
    detail = (np.tile(rock,(3,3))-.33)*.78 + (np.tile(stone.T,(2,2))-.22)*.39
    # Fissures trap mineral deposits. Larger flakes spall along exposed corners.
    damp = noise(23)*.49 + noise(79)*.26 + noise(308)*.2
    oxide = np.clip((damp+.23*weather+.21*grit-.46)*1.7,0,1)
    pits = np.clip((noise(811)*.68+dust*.51+oxide*.35-1.18)*1.8,0,1)
    flake = np.clip((.38*grit+.46*weather+.26*dust-.35)*2,0,1)*np.exp(-edge*.16)
    vein = np.clip(.83-np.abs(noise(54)+grit*.046+noise(183)*.17)*9,0,1)
    h = .68 + weather*.063 + damp*.077 + detail*.29 + variation*.029 - bevel*.105 - joint*.067 + grit*.028 - fracture*.114 - pits*.064 - flake*.12
    h = np.clip(h,0,1)
    shade = (.226 + weather*.014 + variation*.019 + detail*.39 + grit*.021 + vein*.022 - flake*.045 - pits*.041)*(1-joint*.22-bevel*.07-fracture*.61)
    ochre = np.maximum(0,weather-.68)*.024 + oxide*.018
    shade *= 1-.14*oxide
    write('Diffuse',np.stack([shade+ochre,shade*.99+oxide*.008,shade*.98-ochre],axis=-1))
    slope_y,slope_x = np.gradient(h)
    # glTF UVs run down the image, whereas OpenGL green points up.
    normal = np.stack([-slope_x*2.65,slope_y*2.65,np.ones_like(h)],axis=-1)
    normal /= np.linalg.norm(normal,axis=-1,keepdims=True)
    write('nor_gl',normal*.5+.5)
    # Blue is unused by the dielectric floor. Store height there for the water shader.
    write('arm',np.stack([1-joint*.26-bevel*.05,.73+grit*.104-detail*.36+joint*.25+flake*.19+oxide*.12,h],axis=-1))
    np.save(work/'paving.npy',h)
    return h
