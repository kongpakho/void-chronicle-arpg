import {HUB_STATIONS} from '../game/constants.js'
import type {Effect,Simulation} from './state'
import {tau} from './batch'

export class Overlay {
  private ctx:CanvasRenderingContext2D
  private sx=1
  private sy=1
  private ox=0
  private oy=0
  private lift=1
  private width=0
  private height=0
  private plates=new Map<string, {x:number;y:number;pad:number}>()
  constructor(canvas:HTMLCanvasElement) {this.ctx=canvas.getContext('2d')!}
  projection(w:number,h:number,cx:number,cz:number,scale:number,angle:number){
    this.width=w
    this.height=h
    this.sx=scale
    this.sy=scale*Math.sin(angle)
    this.lift=scale*Math.cos(angle)
    this.ox=w/2-cx*scale
    this.oy=h/2-cz*this.sy
  }
  pointer(px:number,py:number,hub:boolean){
    if(hub) for(const s of HUB_STATIONS) {
      const rect=this.plates.get(s.id)
      if(rect && Math.abs(px-rect.x)<rect.pad && Math.abs(py-rect.y)<16) return {x:s.x,y:s.y,station:s.id}
      const dx=px-this.x(s.x),dy=py-this.y(s.y)
      if(Math.abs(dx)<Math.max(50,this.sx*(s.radius-.8))&&dy>-(s.id==='portal'?16:11)*this.lift&&dy<34)
        return {x:s.x,y:s.y,station:s.id}
    }
    return {x:(px-this.ox)/this.sx,y:(py-this.oy)/this.sy,station:''}
  }
  private x(x:number){return this.ox+x*this.sx}
  private y(z:number,h=0){return this.oy+z*this.sy-h*this.lift}
  private zone(c:CanvasRenderingContext2D,v:Effect,mode:'hazard'|'telegraph'|'zone') {
    const r=v.radius||5, shape=v.shape, progress=v.elapsed/v.duration||0
    const danger=mode==='telegraph'
    c.save()
    c.translate(v.x,v.y)
    c.lineWidth=Math.max(.24,2/this.sx)
    c.lineCap='round'
    const color=v.kind==='vent'?'#ff884d':v.kind==='pod'?'#ffd36b':'#aa79f6'
    c.strokeStyle=c.fillStyle=danger?'#ff523b':v.color||color
    c.beginPath()
    if(shape==='line'){
      const dx=v.x2-v.x,dy=v.y2-v.y,rad=(v.width||6)*.5
      c.rotate(Math.atan2(dy,dx))
      c.roundRect(-rad,-rad,Math.hypot(dx,dy)+2*rad,2*rad,rad)
    }else if(shape==='cone'){
      c.moveTo(0,0)
      c.arc(0,0,r,v.angle-v.arc/2,v.angle+v.arc/2)
      c.closePath()
    }else{
      if(shape==='safezone') c.rect(-v.x,-v.y,100,100)
      c.moveTo(r,0)
      c.arc(0,0,r,0,tau)
      if(shape==='ring'){
        const inner=v.innerRadius??r*.5
        c.moveTo(inner,0)
        c.arc(0,0,inner,0,tau)
      }
    }
    c.globalAlpha=danger?.14+.34*progress:.19
    c.fill('evenodd')
    c.globalAlpha=.96
    if(danger && progress>.77) c.strokeStyle='#ffedb5'
    c.stroke()
    if(danger){
      c.clip('evenodd')
      c.globalAlpha=.37
      c.strokeStyle='#ffcc99'
      c.lineWidth=.2
      c.beginPath()
      for(let i=-180;i<180;i+=2.4){
        c.moveTo(i-110,-110)
        c.lineTo(i+110,110)
      }
      c.stroke()
    }
    c.restore()
  }
  paintGround(c:CanvasRenderingContext2D,e:Simulation) {
    c.setTransform(8,0,0,8,0,0)
    c.clearRect(0,0,100,100)
    for(const z of e.zones) this.zone(c,z,'zone')
    for(const v of e.hazards) this.zone(c,v,'hazard')
    for(const v of e.telegraphs) this.zone(c,v,'telegraph')
  }
  draw(e:Simulation,hover:string) {
    const c=this.ctx,w=this.width,h=this.height
    c.clearRect(0,0,w,h)
    c.textAlign='center'
    c.textBaseline='middle'
    if(e.scene==='hub'){
      const nearby=e.nearbyStation()
      for(const s of HUB_STATIONS){
        const near=nearby?.id===s.id
        const title=near && w>=800?'[ E ] '+s.name:s.name
        const height=near && e.hero.y>s.y?Math.max(48,this.sy*13):Math.max(17,2.36*this.sy)
        const x=this.x(s.x),y=Math.min(this.height-112,this.y(s.y)+height), big=w>=800
        c.save()
        c.translate(x,y)
        c.scale(big?1:.77,big?1:.77)
        c.font='bold 15px "Microsoft JhengHei", sans-serif'
        const active=hover===s.id||near,pad=Math.ceil(c.measureText(title).width/2)+25
        this.plates.set(s.id,{x,y,pad:(pad+8)*(big?1:.77)})
        c.shadowColor='#030311'
        c.shadowBlur=7
        c.beginPath()
        c.moveTo(-pad-8,0)
        c.lineTo(-pad,-15)
        c.lineTo(pad,-15)
        c.lineTo(pad+8,0)
        c.lineTo(pad,15)
        c.lineTo(-pad,15)
        c.closePath()
        c.fillStyle=active?'#312c4c':'rgba(10,11,31,.90)'
        c.fill()
        c.strokeStyle=active?'#fff4cf':'#ad8759'
        c.lineWidth=1.15
        c.stroke()
        c.shadowColor=s.color
        c.shadowBlur=9
        c.fillStyle=s.color
        c.fillText('✦',-pad+11,1)
        c.fillText('✦',pad-11,1)
        c.shadowBlur=0
        c.fillStyle=active?'#ffdf85':'#fff4db'
        c.fillText(title,0,1)
        c.restore()
      }
    } else {
      for(const m of e.mobs){
        if(!m.alive) continue
        const x=this.x(m.x),y=this.y(m.y,m.radius*2.26)-8,bar=m.kind==='boss'?98:Math.min(63,Math.max(33,this.sx*4))
        c.fillStyle='#100d24'
        c.fillRect(x-bar/2-1,y-1,bar+2,8)
        c.fillStyle=m.frozenTimer>0?'#74e7ff':m.affixColor||'#ff5766'
        c.fillRect(x-bar/2,y,bar*m.hp/m.maxHp,4)
        c.fillStyle='#ffcd72'
        if(m.maxStagger) c.fillRect(x-bar/2,y+5,bar*m.stagger/m.maxStagger,1.5)
        c.font='bold 13px "Microsoft JhengHei"'
        const tag=m.brokenTimer>0?'破防':m.guardActive?'防禦':m.markTimer>0?'印記':m.affixLabel
        if(tag) this.words(tag,x,y-10,'#fff3bd')
      }
      for(const s of e.shrines){
        c.font='bold 12px "Microsoft JhengHei"'
        this.words(s.kind==='heal'?'回復':s.kind==='fury'?'狂暴':'爆晶',this.x(s.x),this.y(s.y,6),s.color||'#80ffee')
      }
      const hero=e.hero
      const label=e.duel.riposte>0?'反擊！':e.duel.guard>0?'格擋':e._isHeroInsideTelegraph()&&!e._autoActive()&&!e.cooldowns.dash?'閃避！':''
      if(label){
        c.font='bold 17px "Microsoft JhengHei"'
        this.words(label,this.x(hero.x),this.y(hero.y,10)-10,'#ffdc82')
      }
    }
    for(const f of e.floatingTexts) {
      c.globalAlpha=Math.min(1,3*f.life/f.maxLife)
      c.font='bold '+Math.max(12,Math.min(23,f.size))+'px "Microsoft JhengHei", sans-serif'
      this.words(f.text,this.x(f.x),this.y(f.y,5),f.color)
    }
    c.globalAlpha=1
  }
  private words(s:string,x:number,y:number,hue:string){
    const c=this.ctx
    c.strokeStyle='#09051d'
    c.lineWidth=3.4
    c.lineJoin='round'
    c.strokeText(s,x,y)
    c.fillStyle=hue
    c.fillText(s,x,y)
  }
}
