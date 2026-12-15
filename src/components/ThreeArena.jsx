import React, {useEffect, useRef} from 'react'

export default function ThreeArena(props) {
  const root = useRef(null)
  const current = useRef(props)
  current.current = props
  const engine = props.engine
  useEffect(() => {
    let release, cancelled = false
    const fail = error => {
      if (cancelled) return
      console.error('3D scene unavailable', error)
      current.current.onFallback()
    }
    import('../three/stage.ts').then(({mount}) => {
      if (!cancelled) release = mount(root.current, engine, {
        paused: () => current.current.menuOpen,
        sync: () => current.current.onSyncHud(),
        panel: id => current.current.onOpenPanel(id),
        fail
      })
    }).catch(fail)
    return () => {
      cancelled = true
      release?.()
    }
  }, [engine])
  return <div className="world3d" ref={root} aria-label="立體場景，點擊移動或使用設施，滾輪調整遠近" />
}
