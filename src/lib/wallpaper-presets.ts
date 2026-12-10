/**
 * Built-in wallpapers for the glass interface. Each is a mesh of soft radial
 * gradients over a base colour, drawn by CSS, so they cost no download and stay
 * sharp at any size.
 */

export interface WallpaperPreset {
  id: string
  name: string
  background: string
  /** Key colour the glass colour theme is built from (lib/wallpaper-theme.ts). */
  seed: string
}

/** Four colour pools (corner-ish positions) over a base colour. */
const mesh = (base: string, a: string, b: string, c: string, d: string) =>
  [
    `radial-gradient(55% 60% at 15% 20%, ${a}, transparent 70%)`,
    `radial-gradient(50% 60% at 85% 15%, ${b}, transparent 70%)`,
    `radial-gradient(60% 65% at 75% 85%, ${c}, transparent 70%)`,
    `radial-gradient(50% 55% at 15% 90%, ${d}, transparent 70%)`,
    base,
  ].join(', ')

export const WALLPAPER_PRESETS: WallpaperPreset[] = [
  { id: 'ocean', name: 'Ocean', background: mesh('#0b3d6b', '#1fa2c9', '#0e6ba8', '#38d1c6', '#062645'), seed: '#1fa2c9' },
  { id: 'lagoon', name: 'Lagoon', background: mesh('#5fc3c7', '#b8f0e6', '#3aa1c4', '#7be0c3', '#2c7fa8'), seed: '#3fc1b5' },
  { id: 'sunset', name: 'Sunset', background: mesh('#f06b4f', '#ffb36b', '#e8436b', '#7b3fa0', '#ff8a5c'), seed: '#ff7a50' },
  { id: 'aurora', name: 'Aurora', background: mesh('#0a1630', '#1de9b6', '#3a7bd5', '#7c4dff', '#00a88f'), seed: '#1de9b6' },
  { id: 'forest', name: 'Forest', background: mesh('#1f3d2b', '#4c8a54', '#a3c47a', '#2e6b4f', '#0f2a1d'), seed: '#6fae5a' },
  { id: 'lavender', name: 'Lavender', background: mesh('#8a7be0', '#f2a7c3', '#b4a6f5', '#4a37a8', '#d39ae0'), seed: '#a08cf0' },
  { id: 'dune', name: 'Dune', background: mesh('#e2b98f', '#f8e3c5', '#d9976b', '#b8705a', '#f3d2b3'), seed: '#e0904f' },
  { id: 'blossom', name: 'Blossom', background: mesh('#f4b6c2', '#ffe3e9', '#f08aa5', '#c86b98', '#ffd3c4'), seed: '#f08aa5' },
  { id: 'midnight', name: 'Midnight', background: mesh('#0b0f1f', '#1e2f6e', '#3b2a6b', '#0f4c75', '#151a35'), seed: '#6a7cff' },
  { id: 'graphite', name: 'Graphite', background: mesh('#2b2f36', '#4a5260', '#7a8291', '#1c1f24', '#3a404a'), seed: '#9aa3b2' },
]

export const DEFAULT_WALLPAPER = 'ocean'

export const findPreset = (id: string | undefined) => WALLPAPER_PRESETS.find((p) => p.id === id)
