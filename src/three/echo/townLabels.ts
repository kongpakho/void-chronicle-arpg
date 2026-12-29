import * as T from 'three'
import type {Point} from './combat'

type Landmark=Point & {id:string;h:number}

export function townLabels(root:HTMLElement,sites:readonly Landmark[],camera:T.Camera,hero:Point){
  const labels=Array.from(root.querySelectorAll<HTMLElement>('#places button'),(node,i)=>({
    node,site:sites[i],width:0,height:0,left:0,right:0,top:0,bottom:0,visible:false,
    x:Infinity,y:Infinity,lift:-1
  }))
  const p=new T.Vector3()
  const brand=root.querySelector<HTMLElement>('.town-brand')!
  const funds=root.querySelector<HTMLElement>('.town-funds')!
  let previousWidth=0,previousHeight=0,previousX=Infinity,previousZ=Infinity
  let leftEdge=0,rightEdge=0,brandHeight=0,fundsHeight=0
  function invalidate(){previousWidth=0}
  function draw(w:number,h:number,near:Landmark|undefined,unlocked:boolean){
    if(w!==previousWidth||h!==previousHeight){
      // Measure after a resize or a change to the coin counter, never as
      // part of normal camera movement. The two header blocks may wrap.
      previousWidth=w;previousHeight=h
      for(const {node} of labels)node.hidden=false
      for(const item of labels){
        item.width=item.node.offsetWidth;item.height=item.node.offsetHeight
      }
      const a=brand.getBoundingClientRect(),b=funds.getBoundingClientRect()
      leftEdge=a.right+12;rightEdge=b.left-12
      brandHeight=a.bottom+12;fundsHeight=b.bottom+12
    }else if(previousX===camera.position.x&&previousZ===camera.position.z)return
    previousX=camera.position.x;previousZ=camera.position.z
    p.set(hero.x,.02,hero.z).project(camera)
    const foot=(1-p.y)*h*.5
    p.set(hero.x,2.38,hero.z).project(camera)
    const crown=(1-p.y)*h*.5-8,center=(p.x+1)*w*.5
    const radius=(foot-crown)*.42
    const floor=h-(h<=540?66:w<=660?182:w<=1030?152:104)
    const compact=w<670||h<365
    for(let i=0;i<labels.length;i++)labels[i].visible=false
    // Resolve the nearby marker first, then stack neighbours above their
    // anchors. Their stems still point at the right person or prop.
    for(let pass=0;pass<2;pass++)for(let i=0;i<labels.length;i++){
      const item=labels[i],{site,node}=item,selected=site===near
      if(selected!==(pass===0))continue
      if(site.id==='ember'&&!unlocked||compact&&!selected&&site.id!=='ember')continue
      const gate=site.id==='gate'
      // A short viewport projects the gate jewel only a few pixels above
      // its sign. Place the sign closer to the threshold in landscape.
      p.set(site.x,gate&&h<=540?.83:site.h,site.z).project(camera)
      const x=Math.round((p.x+1)*w*.5),anchor=Math.round((1-p.y)*h*.5)
      const gap=h<=605?4:7
      const left=x-item.width*.5-gap,right=x+item.width*.5+(site.id==='quests'?9:gap)
      if(left<5||right>w-5)continue
      let y=Math.min(anchor,floor)
      if(left<center+radius&&right>center-radius&&y>crown&&y-item.height<foot+6)y=Math.floor(crown-10)
      // Once raised over a neighbour a marker may meet another higher one.
      for(let n=0;n<i+2;n++){
        const start=y
        for(let j=0;j<labels.length;j++){
          const b=labels[j]
          if(b.visible&&left<b.right&&right>b.left&&y+9>b.top&&y-item.height<b.bottom){
            y=b.top-10
          }
        }
        if(y===start)break
      }
      const top=y-item.height-8
      if(anchor-y>Math.min(74,h*.14)||top<10||left<leftEdge&&top<brandHeight||right>rightEdge&&top<fundsHeight)continue
      if(gate&&anchor>y){
        p.set(site.x,2.7,site.z).project(camera)
        const jewel=(1-p.y)*h*.5
        if(top<jewel+(anchor-jewel)*.26&&y>jewel-(anchor-jewel)*.26)continue
      }
      item.visible=true;item.left=left;item.right=right;item.top=top;item.bottom=y+9
      if(item.x!==x||item.y!==y){
        node.style.transform='translate(-50%,-100%) translate('+x+'px,'+y+'px)'
        item.x=x;item.y=y
      }
      if(item.lift!==anchor-y){
        item.lift=anchor-y
        node.style.setProperty('--lift',item.lift+'px')
      }
      node.classList.toggle('near',selected)
    }
    for(let i=0;i<labels.length;i++){
      const {node,visible}=labels[i]
      if(node.hidden===visible)node.hidden=!visible
    }
  }
  return {draw,invalidate}
}
