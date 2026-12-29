// The order is also the order of the loadout buttons. Save the id, never its index.
export const weaponIds=['sword','twins','greatsword','spear','staff'] as const
export type WeaponId=typeof weaponIds[number]
export function isWeapon(x:unknown):x is WeaponId{
  return weaponIds.some(id=>id===x)
}

// Times are zero-based ticks at 60 Hz, lengths in metres. Arc is the full
// cone in radians. Combat halves it once when testing a target's bearing.
export type Strike={
  damage:number;reach:number;arc:number;ticks:number;hit:number;lunge:number
}
export type WeaponSpec={
  name:string;skill:string;detail:string;color:number;cd:number;reach:number
  combo:readonly [Strike,Strike,Strike]
  // Damage is per hit. Each hit tick is relative to the start of the skill.
  // cd is measured in seconds, not ticks.
  skillDamage:number;skillReach:number;skillRadius:number;skillTicks:number
  skillHits:readonly number[]
}

export const weapons:Record<WeaponId,WeaponSpec>={
  sword:{
    name:'長劍',skill:'裂空斬',detail:'向前揮出劍氣，斬穿直線上的敵人。',
    color:0xffcb62,cd:8,reach:2.1,
    combo:[
      {damage:17,reach:2.1,arc:2.88,ticks:18,hit:5,lunge:.48},
      {damage:21,reach:2.1,arc:2.88,ticks:21,hit:7,lunge:.53},
      {damage:31,reach:2.1,arc:2.88,ticks:31,hit:11,lunge:.74},
    ],
    skillDamage:100,skillReach:6,skillRadius:1.25,skillTicks:30,skillHits:[12],
  },
  twins:{
    name:'雙刀',skill:'幻影亂舞',detail:'雙刃交錯，連續六次斬擊身邊的敵人。',
    color:0xff6eac,cd:9,reach:1.7,
    combo:[
      {damage:12,reach:1.65,arc:2.45,ticks:11,hit:3,lunge:.36},
      {damage:14,reach:1.7,arc:2.65,ticks:13,hit:4,lunge:.42},
      {damage:20,reach:1.85,arc:3.2,ticks:18,hit:6,lunge:.52},
    ],
    skillDamage:22,skillReach:0,skillRadius:2.75,skillTicks:42,skillHits:[5,10,15,20,25,30],
  },
  greatsword:{
    name:'巨劍',skill:'大地崩裂',detail:'高舉重刃轟擊地面，震傷周圍敵人並擊飛可失衡的對手。',
    color:0xff7840,cd:12,reach:2.65,
    combo:[
      {damage:27,reach:2.55,arc:3.2,ticks:28,hit:11,lunge:.4},
      {damage:32,reach:2.65,arc:3.5,ticks:32,hit:14,lunge:.48},
      {damage:48,reach:2.9,arc:2.1,ticks:42,hit:20,lunge:.8},
    ],
    skillDamage:156,skillReach:0,skillRadius:4.25,skillTicks:48,skillHits:[24],
  },
  spear:{
    name:'長槍',skill:'龍牙突刺',detail:'沿槍尖方向突進，貫穿沿途的敵人。',
    color:0x4feed5,cd:8,reach:3.5,
    combo:[
      {damage:16,reach:3.3,arc:1.02,ticks:18,hit:6,lunge:.5},
      {damage:22,reach:3.5,arc:1.12,ticks:22,hit:8,lunge:.6},
      {damage:32,reach:3.85,arc:.92,ticks:31,hit:11,lunge:.92},
    ],
    skillDamage:105,skillReach:5.5,skillRadius:.9,skillTicks:29,skillHits:[10],
  },
  staff:{
    name:'法杖',skill:'隕石風暴',detail:'鎖定目標所在位置，召來三顆隕石轟擊附近敵人。',
    color:0xb695ff,cd:12,reach:6,
    combo:[
      {damage:16,reach:5.8,arc:.8,ticks:22,hit:8,lunge:0},
      {damage:21,reach:6,arc:.9,ticks:25,hit:10,lunge:0},
      {damage:31,reach:6.4,arc:1.2,ticks:32,hit:14,lunge:0},
    ],
    skillDamage:45,skillReach:8,skillRadius:2.55,skillTicks:55,skillHits:[15,29,43],
  },
}
