// Keep all v10 routes outside the v9 save and tab-lock lifecycle.
const route = new URLSearchParams(location.search)
if (route.get('v') === '10' && route.get('view') === 'models') {
  import('./three/echo/studio').then(({studio}) => studio())
} else if (route.get('v') === '10') {
  import('./three/echo/play').then(({play}) => play())
} else {
  import('./classic.jsx')
}
