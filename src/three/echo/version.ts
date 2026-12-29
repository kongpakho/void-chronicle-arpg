export const v11=typeof location!=='undefined'&&new URLSearchParams(location.search).get('v')==='11'
export const edition=v11?'11.18':'10.9'
export const baseURL=v11?'?v=11':'?v=10'
