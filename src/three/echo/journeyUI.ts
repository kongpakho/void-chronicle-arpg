import './journeyUI.css'

export type JourneyView={
  location?:string
  names?:Partial<Record<Place,string>>
  kind:'fork'|'event'|'won'|'lost'|'retreat'
  deep:boolean
  route:string[]
  title:string
  description:string
  choices:{title:string;detail:string;disabled?:boolean}[]
  gold:number
  shards:number
  hp:number
  stats:[string,number|string][]
}

const escapeText=(value:string|number)=>String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
const places={
  chapel:['淹水禮拜堂','M4 27H28 M6 27V14L10 10V27 M22 27V10L26 14V27 M10 14L16 4L22 14 M16 4V1 M13 7H19 M13 27V21Q16 13 19 21V27 M16 11V14'],
  skirmish:['沉沒迴廊','M5 20V11Q16 -2 27 11V20 M10 21V12Q16 4 22 12V20 M5 16H10 M22 16H27 M2 23Q5 20 9 23T16 23T23 23T30 23 M5 27Q9 25 12 27T20 27T27 27'],
  event:['神秘事件','M2 16Q16 -1 30 16Q16 33 2 16Z M12 16L16 10L20 16L16 22Z M16 2V6 M16 26V30 M5 6L8 9 M24 9L27 6 M5 26L8 23 M24 23L27 26'],
  tower:['失落鐘樓','M5 25Q9 22 9 15V13A7 7 0 0 1 23 13V15Q23 22 27 25Z M9 20H23 M16 2V6 M13 26Q16 32 19 26 M3 16Q2 10 6 7 M29 16Q30 10 26 7'],
  elite:['精英討伐','M4 4L10 6L23 20L20 23L6 10Z M17 26L26 17 M22 22L28 28 M17 11L22 6L28 4L26 10L21 15 M10 16L6 20 M14 20L11 23 M6 17L15 26 M10 22L4 28'],
  puzzle:['雙星機關','M11 2L13 10L21 12L13 14L11 22L9 14L1 12L9 10Z M22 13L24 20L31 22L24 24L22 31L20 24L13 22L20 20Z M17 3A13 13 0 0 1 29 15 M3 18A13 13 0 0 0 15 29'],
  forge:['深淵鑄爐','M16 2Q29 14 26 23Q24 29 16 29Q1 28 6 12L10 17Q10 9 16 2Z M16 29Q8 26 16 16Q24 26 16 29Z']
} as const
type Place=keyof typeof places
const symbols={
  heart:'M16 28L5 17C-3 7 10 1 16 10C22 1 35 7 27 17Z M7 16H12L14 13L17 20L20 15H25',
  coin:'M16 3A13 13 0 1 1 15.99 3Z M16 6A10 10 0 1 1 15.99 6Z M16 9L20 16L16 23L12 16Z',
  sand:'M16 2L24 12L16 30L8 12Z M8 12H24 M16 2V30 M7 20V26 M4 23H10 M26 4V10 M23 7H29',
  arrow:'M3 16H29 M21 8L29 16L21 24'
}
const icon=(path:string)=>`<svg aria-hidden="true" viewBox="0 0 32 32"><path d="${path}"/></svg>`

function currency(g:JourneyView){
  return `<div class="jr-purse">
    <span>${icon(symbols.coin)}金幣 <b>${g.gold.toLocaleString('zh-TW')}</b></span>
    <span>${icon(symbols.sand)}星砂 <b>${g.shards.toLocaleString('zh-TW')}</b></span>
  </div>`
}

// Lines use percentages so the chart scales independently of the HTML labels.
const columns:Place[][]=[['chapel'],['skirmish','event'],['tower'],['elite','puzzle'],['forge']]
const xAt=(column:number)=>10+column*20
const yAt=(row:number,count:number)=>count===1?44:17+54*row
function routeMap(g:JourneyView){
  const edges:string[]=[],nodes:string[]=[]
  columns.forEach((column,index)=>column.forEach((id,row)=>{
    const x=xAt(index),y=yAt(row,column.length)
    const taken=g.route[index]===id
    const current=taken&&index===g.route.length-1
    const open=index===g.route.length&&!!g.choices[row]
    const branch=open?`data-branch="${row}"`:''
    const state=current?'current':taken?'visited':open?'open':index<g.route.length?'skipped':'ahead'
    const status={current:'目前位置',visited:'已走過',open:g.choices[row]?.disabled?'無法前往':'可前往',skipped:'未選',ahead:'尚未抵達'}[state]
    columns[index-1]?.forEach((before,prevRow)=>{
      const from=xAt(index-1),start=yAt(prevRow,columns[index-1].length)
      const path=`M${from} ${start}C${from+9} ${start} ${x-9} ${y} ${x} ${y}`
      const connected=taken&&g.route[index-1]===before
      const line=connected?'visited':open?'open':index<g.route.length?'skipped':'ahead'
      edges.push(`<path d="${path}" class="jr-${line}" ${branch}/>`)
    })
    const label=escapeText(g.names?.[id]??places[id][0])
    const mark=`<span class="jr-medal">${icon(places[id][1])}</span><span class="jr-name">${label}</span>`
    const attr=`class="jr-stop jr-${state}" style="left:${x}%;top:${y}%" aria-label="${label}，${status}"`
    nodes.push(open?
      `<button type="button" ${attr} ${branch} data-journey="${row}" tabindex="-1" ${g.choices[row].disabled?'disabled':''}>${mark}</button>`:
      `<div ${attr} role="img" ${current?'aria-current="location"':''}>${mark}</div>`)
  }))
  return `<div class="jr-chart" role="group" aria-label="地城路線">
    <svg class="jr-edges" aria-hidden="true" viewBox="0 0 100 100" preserveAspectRatio="none">${edges.join('')}</svg>
    ${nodes.join('')}
  </div>`
}

// Heraldry in a shared 240 × 220 astrolabe. All artwork is local vector geometry.
const motifs={
  spring:`<path fill="#09243a" d="M33 107H62L69 116H171L178 107H207L190 133H50Z M100 126H140L132 145V158L157 173H83L108 158V145Z"/>
    <path d="M65 123H175 M102 152H138 M39 180Q120 173 201 180 M68 187H172 M99 194H141"/>
    <path class="jr-radiance" d="M52 113Q82 93 73 68Q115 80 104 109Q112 95 120 41Q128 95 136 109Q125 80 167 68Q158 93 188 113Q149 95 120 111Q91 95 52 113Z"/>
    <path class="jr-sparks" d="M89 50L85 61L93 61Z M150 40L145 55L155 55Z M62 78L59 88L65 88Z M181 68L178 78L184 78Z"/>
    <path d="M80 131Q70 145 74 158 M159 132Q170 151 165 167 M120 118V133"/>`,
  casket:`<g transform="rotate(-12 120 110)">
    <path fill="#1b1837" d="M80 61L100 34H142L162 61L150 175L142 185H98L90 175Z"/>
    <path class="jr-radiance" d="M80 61L100 34H142L162 61L150 175H90Z"/>
    <path fill="#110f25" d="M88 62L103 42H138L154 62L143 167H97Z"/>
    <path d="M120 49V70 M110 57H130 M120 116V158 M100 145L120 162L141 145 M86 119L151 137 M88 138L154 116" />
    <path class="jr-sparks" d="M89 94Q120 66 152 94Q120 122 89 94Z"/><path fill="#100e24" d="M120 80L127 94L120 108L113 94Z"/>
    </g><path d="M73 142C41 135 39 112 63 98C76 87 42 84 52 68 M172 137C207 127 166 115 192 94Q213 79 189 64"/>`,
  caravan:`<path fill="#0b1422" d="M11 160L52 76L75 133L102 103L165 145L190 86L226 160Z" opacity=".6"/>
    <path fill="#191b2c" d="M49 90Q44 60 86 56H149Q174 56 184 90L180 137H51Z M39 137H190L187 146H45Z"/>
    <path class="jr-radiance" d="M42 92Q48 51 86 54H149Q181 56 188 92L166 99L154 89L134 95L116 88L99 100L76 91L57 101Z"/>
    <path d="M95 55L75 91 M116 55V88 M134 55L154 89 M57 119H149 M57 128H149 M76 95V137 M139 94V137 M190 141L219 135"/>
    <path fill="#080e19" d="M173 97V110L181 116L178 131H168L165 116L173 110 M165 116H181"/>
    ${[80,150].map(cx=>`<g transform="translate(${cx} 151)"><circle r="23" fill="#101420"/><circle r="18"/><path d="M0 -18V18 M-18 0H18 M-13 -13L13 13 M-13 13L13 -13"/><circle r="4" class="jr-sparks"/></g>`).join('')}
    <path d="M28 178H209 M72 184H144 M134 45L150 34L138 33L155 23"/>`,
  clock:`<g transform="rotate(15 120 110)">
    <path fill="#14203a" d="M100 37A76 76 0 0 0 117 186L104 144L116 126L88 89L103 65L93 55Z M134 35A76 76 0 0 1 144 182L131 145L146 123L116 88L132 68L121 54Z"/>
    <path d="M88 52A66 66 0 0 0 103 174 M136 46A66 66 0 0 1 146 171 M62 110H75 M165 110H178 M77 69L87 78 M154 144L163 153 M78 151L87 142 M153 77L163 68"/>
    <path class="jr-radiance" d="M57 139L109 101L154 74L118 117Z M116 118L120 127L157 145L131 120Z"/>
    <circle class="jr-sparks" cx="113" cy="110" r="5"/>
    <path class="jr-sparks" d="M106 20L117 28L112 44Z M91 82L106 79L104 93Z M128 150L119 167L116 141Z M133 192L128 173L142 184Z"/>
    </g>`,
  won:`<path class="jr-radiance" d="M115 146L120 26L125 146L120 178Z M80 63L113 69H127L160 63L144 77L120 81L96 77Z"/>
    <path d="M120 31V68 M113 39L120 35L127 39L120 45Z M104 50L94 40 M136 50L146 40 M73 34L87 57 M167 34L153 57"/>
    <path fill="#251728" d="M34 78L70 96L86 80L108 102L96 117L109 127L99 168L67 147L61 114L43 105Z M206 78L170 96L154 80L132 102L144 117L131 127L141 168L173 147L179 114L197 105Z"/>
    <path d="M61 114L90 108L96 117 M179 114L150 108L144 117 M78 141L95 150 M162 141L145 150"/>
    <path fill="#ff8468" d="M71 119L95 128L84 131Z M169 119L145 128L156 131Z"/>
    <path class="jr-sparks" d="M52 133L61 152L51 145Z M188 133L179 152L189 145Z M86 167L96 183L80 174Z M154 167L144 183L160 174Z"/>`,
  lost:`<path fill="#271b2c" d="M62 105L42 53L81 85L120 54L159 85L198 53L178 105L165 146L120 173L75 146Z"/>
    <path d="M61 104L120 122L179 104 M120 122V173 M80 85L120 101L160 85 M91 138L108 147 M149 138L132 147"/>
    <path class="jr-sparks" d="M77 111L106 124L86 126Z M163 111L134 124L154 126Z M120 70L128 84L120 97L112 84Z"/>`,
  retreat:`<path d="M50 177H190 M65 169H175 M75 162V95Q75 57 120 34Q165 57 165 95V162Z M86 162V95Q86 65 120 47Q154 65 154 95V162"/>
    <path class="jr-radiance" d="M95 161V95Q95 70 120 59Q145 70 145 95V161Z"/>
    <path class="jr-sparks" d="M120 78L125 101L143 108L125 113L120 136L115 113L97 108L115 101Z"/>
    <path d="M49 128V89L37 105H61L49 89 M191 128V89L179 105H203L191 89"/>`
}
const eventArt:Record<string,keyof typeof motifs>={
  '倒流泉':'spring','星棺的呢喃':'casket','無燈商隊':'caravan','折斷的時針':'clock'
}

function illustration(id:keyof typeof motifs){
  return `<svg class="jr-art jr-${id}" viewBox="0 0 240 220" aria-hidden="true">
    <defs><radialGradient id="jr-glow"><stop stop-color="currentColor" stop-opacity=".4"/><stop offset="1" stop-color="currentColor" stop-opacity="0"/></radialGradient></defs>
    <circle cx="120" cy="110" r="109" fill="url(#jr-glow)" stroke="none"/>
    <g class="jr-orbit" stroke-width=".8">
      <circle cx="120" cy="110" r="100" opacity=".45"/><circle cx="120" cy="110" r="93" stroke-dasharray="1 5.09"/>
      <circle cx="120" cy="110" r="85" stroke-dasharray="36 30.76" opacity=".7"/>
      ${Array.from({length:12},(_,i)=>`<path transform="rotate(${i*30} 120 110)" d="M120 4L123 10L120 16L117 10Z" fill="currentColor"/>`).join('')}
    </g>
    <path class="jr-sparks" d="M44 28L46 37L52 39L46 41L44 50L42 41L36 39L42 37Z M201 156L203 165L209 167L203 169L201 178L199 169L193 167L199 165Z"/>
    ${motifs[id]}
  </svg>`
}

function options(g:JourneyView){
  const fork=g.kind==='fork'
  const choices=g.choices.map(({title,detail,disabled},i)=>{
    const path=fork&&columns[g.route.length]?.[i]
    return `<button class="jr-choice" type="button" data-journey="${i}" aria-keyshortcuts="${i+1}" ${path?`data-branch="${i}"`:''} ${disabled?'disabled':''}>
      ${path?icon(places[path][1]):''}<span class="jr-answer">
        <span class="jr-label">${disabled?'':`<kbd>${i+1}</kbd>`}${escapeText(title)}${disabled?'<span class="jr-blocked">條件未滿</span>':''}</span>
        ${detail?`<span class="jr-detail">${escapeText(detail)}</span>`:''}
      </span>${disabled?'':icon(symbols.arrow)}
    </button>`
  })
  return `<div class="jr-options">${choices.join('')}</div>`
}

function content(g:JourneyView){
  const chapter=g.kind==='fork'?(g.route.length===1?'第一岔路':'第二岔路'):g.kind==='event'?'神秘事件':'遠征結算'
  const ending=g.kind!=='fork'&&g.kind!=='event'
  const intro=`<div class="jr-intro"><h2 id="jr-title">${escapeText(g.title)}</h2><p>${escapeText(g.description)}</p></div>`
  const bar=`<div class="jr-heading"><span>${escapeText(g.location??(g.deep?'深層':'常層'))}　/　${chapter}</span>
    <span class="jr-hp">${icon(symbols.heart)}生命 <b>${g.hp}</b></span>
    ${ending?'':currency(g)}</div>`
  if(g.kind==='fork')return bar+intro+routeMap(g)+options(g)
  if(g.kind==='event'){
    const motif=eventArt[g.title]??'clock'
    return bar+`<div class="jr-story">${illustration(motif)}<div>${intro}${options(g)}</div></div>`
  }
  const route=g.route.filter((id):id is Place=>Object.hasOwn(places,id))
  return bar+illustration(g.kind)+intro+`
    <ol class="jr-trail" aria-label="本局路線">${route.map(id=>`<li>${places[id][0]}</li>`).join('')}</ol>
    <div class="jr-loot">本局戰利品${currency(g)}</div>
    <dl class="jr-stats">${g.stats.map(([name,value])=>`<div><dt>${escapeText(name)}</dt><dd>${escapeText(value)}</dd></div>`).join('')}</dl>
    ${options(g)}`
}

export function renderJourney(host:HTMLElement,data:JourneyView,pick:(index:number)=>void,leave:()=>void):void{
  const panel=document.createElement('section')
  panel.className='journey journey-'+data.kind
  panel.setAttribute('aria-labelledby','jr-title')
  panel.innerHTML=content(data)
  if(data.kind==='event'||data.kind==='fork'){
    const button=document.createElement('button')
    button.className='jr-back'
    button.textContent='返回聖所'
    button.onclick=leave
    panel.querySelector('.jr-heading')!.append(button)
  }
  // Keep the event on this panel even when pick replaces it synchronously.
  panel.onclick=event=>{
    event.stopPropagation()
    const button=(event.target as Element).closest<HTMLButtonElement>('button[data-journey]')
    if(button&&!button.disabled&&host.contains(panel))pick(Number(button.dataset.journey))
  }
  host.replaceChildren(panel)
  panel.querySelector<HTMLButtonElement>('.jr-choice:enabled')?.focus({preventScroll:true})
}
