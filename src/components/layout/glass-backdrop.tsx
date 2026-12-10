import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { accountKey, useCurrentUser, useStore } from '@/lib/store'
import { useTheme } from '@/components/theme-provider'
import { loadWallpaper } from '@/lib/wallpaper'
import { DEFAULT_WALLPAPER, findPreset } from '@/lib/wallpaper-presets'

/**
 * Turns on the glass interface for the signed-in user who chose it: marks <html>
 * so assets/css/glass.css applies, and draws the backdrop behind the app — a
 * preset, their own image, or a wash of the theme colours.
 */
export function GlassBackdrop() {
  const user = useCurrentUser()
  const glass = user?.uiStyle === 'glass'
  const choice = user?.wallpaperPreset ?? DEFAULT_WALLPAPER
  const key = user ? accountKey(user) : ''
  const version = user?.wallpaperVersion ?? 0
  const wantsCustom = glass && choice === 'custom' && version > 0
  const [url, setUrl] = useState<string | null>(null)
  // The URL on screen, revoked only once its replacement is showing.
  const shown = useRef<string | null>(null)

  // Glass is dark-only (Settings asks before switching); this also catches a
  // glass setting restored from a backup made in light mode.
  const { setTheme } = useTheme()
  const changeUserData = useStore((s) => s.changeUserData)
  const lightGlass = glass && user?.theme !== 'dark'
  useEffect(() => {
    if (!lightGlass) return
    changeUserData('theme', 'dark')
    setTheme('dark')
  }, [lightGlass, changeUserData, setTheme])

  useEffect(() => {
    if (!glass) return
    const root = document.documentElement
    root.dataset.ui = 'glass'
    return () => {
      delete root.dataset.ui
    }
  }, [glass])

  useEffect(() => {
    let alive = true
    const show = (next: string | null) => {
      if (shown.current && shown.current !== next) URL.revokeObjectURL(shown.current)
      shown.current = next
      setUrl(next)
    }
    if (!wantsCustom) {
      show(null)
    } else {
      loadWallpaper(key)
        .then((blob) => {
          if (alive) show(blob ? URL.createObjectURL(blob) : null)
        })
        .catch(() => alive && show(null))
    }
    return () => {
      alive = false
    }
  }, [wantsCustom, key, version])

  useEffect(() => () => {
    if (shown.current) URL.revokeObjectURL(shown.current)
  }, [])

  if (!glass) return null

  const style = {
    '--wallpaper-dim': (user?.wallpaperDim ?? 20) / 100,
  } as CSSProperties

  const preset = findPreset(choice)
  // Keyed so a change of wallpaper fades the new one in.
  let art = <div key="theme" className="glass-backdrop__ambient" />
  if (wantsCustom && url) {
    art = <div key={url} className="glass-backdrop__art" style={{ backgroundImage: `url(${url})` }} />
  } else if (preset) {
    art = <div key={preset.id} className="glass-backdrop__art" style={{ background: preset.background }} />
  }

  return (
    <div className="glass-backdrop" aria-hidden style={style}>
      {art}
      <div className="glass-backdrop__grain" />
      <div className="glass-backdrop__scrim" />
    </div>
  )
}
