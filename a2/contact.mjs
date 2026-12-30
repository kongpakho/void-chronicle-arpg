export function paired(e){
  return e.kind==='pincer'||e.kind==='sync'||e.kind==='execute'
}

// Combat can publish echoSkill, pincer and hit for one blade on the same tick.
export function contacts(events){
  return events.filter(e=>{
    if(e.kind==='hit')return !events.some(a=>paired(a)&&!!a.ghost===!!e.ghost&&a.x===e.x&&a.z===e.z)
    if(e.kind==='echoSkill')return !events.some(a=>paired(a)&&a.ghost)
    return !['cast','stomp'].includes(e.kind)||!events.some(a=>a.kind==='damage')
  })
}
