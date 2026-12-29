// Keep the Echo editions outside the v9 save and tab-lock lifecycle.
const route = new URLSearchParams(location.search)
const echo = ['10', '11'].includes(route.get('v'))
if (echo && route.get('view') === 'models') {
  import('./three/echo/studio').then(({studio}) => studio())
} else if (echo) {
  import('./three/echo/play').then(({play}) => play())
} else {
  import('./classic.jsx')
}
