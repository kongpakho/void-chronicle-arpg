import type {Texture} from 'three'
import {paint,PI,turn} from './art'

// One cached colour plate per dye. The ghosts use its alpha for the frayed
// hem and sample the green channel for the metallic thread on their capes.
const maps=new Map<number,Texture>()
export function brocade(tone:number){
  if(!maps.has(tone))maps.set(tone,paint(448,592,c=>{
    c.fillStyle='#'+tone.toString(16).padStart(6,'0')
    c.fillRect(0,0,448,592)
    const shade=c.createLinearGradient(0,0,0,592)
    shade.addColorStop(0,'#080326b0')
    shade.addColorStop(.42,'#b998e918')
    shade.addColorStop(.82,'#1b092e38')
    shade.addColorStop(1,'#0c071ec9')
    c.fillStyle=shade;c.fillRect(0,0,448,592)
    // Alternating weft and worn fibres. Use the same weave on every skin.
    for(let i=0;i<592;i+=2){
      c.fillStyle=i%4?'#22072327':'#ffedde0f'
      c.fillRect(0,i,448,1)
    }
    for(let i=0;i<850;i++){
      c.fillStyle=i%3?'#12082319':'#ffe4ee21'
      c.fillRect(i*293%448,i*283%592,1,3+i%13)
    }
    const gilt=c.createLinearGradient(7,0,420,563)
    for(const [i,color] of ['#b67542','#ffda86','#a77242','#fff0ae','#ab6638','#ffd284'].entries()){
      gilt.addColorStop(i/5,color)
    }
    c.strokeStyle=gilt;c.lineJoin='round'
    function star(x:number,y:number,r:number){
      c.beginPath()
      for(let i=0;i<8;i++){
        const a=i*PI/4,d=r*(i%2?.23:1)
        c.lineTo(x+Math.cos(a)*d,y+Math.sin(a)*d)
      }
      c.closePath();c.fillStyle=gilt;c.fill()
    }
    c.fillStyle='#0e08186b'
    for(const x of [0,421])c.fillRect(x,0,27,556)
    c.fillRect(0,530,448,26)
    c.lineWidth=3.5;c.strokeRect(8,-4,432,557)
    c.lineWidth=2;c.strokeRect(25,-4,398,535)
    c.setLineDash([4,4]);c.lineWidth=1.5;c.strokeRect(30,-4,388,530)
    c.setLineDash([])
    for(let i=0;i<20;i++){
      const y=10+i*27
      for(const x of [16,432]){
        star(x,y,6)
        c.beginPath();c.moveTo(x,y+5);c.lineTo(x,y+22);c.stroke()
      }
    }
    for(let x=16;x<448;x+=26)star(x,542,8)

    // The same broken orbits and compass rose recur in the armour.
    c.save();c.translate(224,304)
    for(const r of [80,105,111]){
      c.lineWidth=r===105?3:1.6
      c.beginPath();c.arc(0,0,r,-1.31,4.43);c.stroke()
    }
    c.lineWidth=2
    for(let i=0;i<48;i++){
      c.rotate(turn/48)
      c.beginPath();c.moveTo(0,91);c.lineTo(0,i%3?95:101);c.stroke()
    }
    for(let i=0;i<8;i++){
      c.rotate(PI/4)
      const len=i%2?72:146
      for(const side of [-1,1]){
        c.fillStyle=side<0?gilt:'#a57444'
        c.beginPath();c.moveTo(side*16,-20);c.lineTo(0,-len);c.lineTo(0,-6);c.fill()
      }
    }
    c.restore()
    star(224,304,19)
    for(const line of [
      [[44,368],[98,403],[81,467],[176,494],[194,432]],
      [[41,176],[80,89],[154,145],[117,201],[77,183]],
      [[283,141],[315,68],[388,95],[335,185],[396,258]],
      [[289,416],[382,361],[364,434],[393,495],[321,462],[364,434]]
    ]){
      c.lineWidth=1.4
      c.beginPath()
      for(const [x,y] of line)c.lineTo(x,y)
      c.stroke()
      line.forEach(([x,y],i)=>star(x,y,i%2?6:10))
    }
    c.fillStyle='#ffeac5'
    for(let i=0;i<98;i++)c.fillRect(37+i*83%372,18+i*199%498,2,2)

    c.globalCompositeOperation='destination-out'
    for(let i=0;i<37;i++){
      const x=i*157%449,depth=i%7===0?53+i%17:11+i*23%32
      c.beginPath();c.moveTo(x-9,592);c.lineTo(x+3,584-depth*.41)
      c.lineTo(x+3,592-depth*.29);c.lineTo(x+12,592-depth)
      c.lineTo(x+6,592);c.fill()
    }
    // A few split threads just above the lower seam.
    for(let i=0;i<56;i++)c.fillRect(i*173%447,522+i*91%65,1+i%3,3+i%7)
  }))
  return maps.get(tone)!
}
