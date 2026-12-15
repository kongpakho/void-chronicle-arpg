import {painted,tau} from './batch'
import {mulberry32} from '../game/rng.js'

// The observatory is built from concentric courses of individually shaded basalt.
export function pavement() {
  const rand = mulberry32(43)
  const map = painted(2048,c=>{
    c.translate(1024,1024)
    const disk = (r:number,stroke:string,w:number)=>{
      c.beginPath()
      c.arc(0,0,r,0,tau)
      c.strokeStyle=stroke
      c.lineWidth=w
      c.stroke()
    }
    c.fillStyle='#13132c'
    c.fillRect(-1024,-1024,2048,2048)
    const rings=[0,184,281,319,420,520,620,718,745,838,925,951,1023]
    rings.slice(1).forEach((r,i)=>{
      const n=[12,24,32,24,28,36,40,48,52,56,64,64][i]
      for (let j=0;j<n;j++) {
        const a=(j+(i%2)/2)*tau/n, b=a+tau/n
        c.beginPath()
        c.arc(0,0,r-1,a,b)
        c.arc(0,0,rings[i]+2,b,a,true)
        c.closePath()
        const g=c.createRadialGradient(0,0,rings[i],0,0,r)
        const l=([2,7,10].includes(i)?20:32)+rand()*8
        g.addColorStop(0,'hsl(235,24%,'+l+'%)')
        g.addColorStop(1,'hsl(228,26%,'+(l+6)+'%)')
        c.fillStyle=g
        c.fill()
        c.lineWidth=3
        c.strokeStyle='#1c1a35'
        c.stroke()
        c.beginPath()
        c.arc(0,0,r-5,a,b)
        c.lineWidth=2
        c.strokeStyle='#8f8eac'
        c.stroke()
      }
    })
    for (let i=0;i<80000;i++){
      c.fillStyle=i%2?'#ffffff0b':'#04021516'
      c.fillRect(rand()*2048-1024,rand()*2048-1024,rand()*6,rand()*3)
    }
    for (const r of [123,187,197,278,317,325,710,719,742,922,950,1008]){
      disk(r,'#171327',11)
      disk(r,'#ab7647',6)
      disk(r+2,'#f5d895',2)
    }
    disk(730,'#80bbef',3)
    for (let i=0;i<96;i++){
      c.rotate(tau/96)
      c.fillStyle='#efd295'
      c.fillRect(-2,930,4,i%4?9:16)
      if (i%2) continue
      c.save()
      c.translate(0,297)
      c.rotate(Math.PI/4)
      c.strokeStyle='#fee4ac'
      c.lineWidth=2
      c.strokeRect(-6,-6,12,12)
      c.restore()
      if(i%3) continue
      c.beginPath()
      c.moveTo(-26,326)
      c.lineTo(0,i%6?416:706)
      c.lineTo(26,326)
      c.lineTo(0,349)
      c.closePath()
      c.fillStyle='#302c4b'
      c.fill()
      c.lineWidth=3
      c.strokeStyle='#d4a35d'
      c.stroke()
      c.beginPath()
      c.moveTo(-23,33)
      c.lineTo(0,i%6?171:266)
      c.lineTo(23,33)
      c.fillStyle='#d3ac73'
      c.fill()
      c.lineTo(0,47)
      c.fillStyle='#71503e'
      c.fill()
      c.fillStyle='#ffeac4'
      c.fillRect(-2,748,4,165)
    }
    disk(82,'#ffda87',5)
    disk(70,'#7bc3e9',3)
  })
  map.anisotropy=4
  return map
}
