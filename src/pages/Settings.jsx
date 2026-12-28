import React from 'react'
import { useState, useEffect, useRef } from 'react'
import { toast } from 'sonner'
import {
  ArrowUpRight, Archive, Bell, Check, ChevronDown, Database, Heart, ImagePlus, LayoutGrid,
  Lock, Moon, Palette, SlidersHorizontal, Sparkles, Sun,
} from 'lucide-react'
import { APP_NAME } from '@/lib/constants'
import { exportBackup, importBackup } from '@/lib/backup'
import { PrivacyPinSettings } from '@/components/custom/pin-gate'
import { accountKey, useCurrentUser, useStore } from '@/lib/store'
import { getColorThemes } from '@/lib/color-themes'
import { clearGradesStore } from '@/lib/grades-store'
import { saveWallpaper, loadWallpaper, deleteWallpaper, deleteAllWallpapers, prepareWallpaper } from '@/lib/wallpaper'
import { seedFromImage } from '@/lib/wallpaper-theme'
import { WALLPAPER_PRESETS, DEFAULT_WALLPAPER } from '@/lib/wallpaper-presets'
import { Slider } from '@/components/ui/slider'
import { Switch } from '@/components/ui/switch'
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
  SelectGroup,
  SelectLabel,
} from '@/components/ui/select'
import { Label } from '@/components/ui/label'
import { Button } from '@/components/ui/button'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { useTheme } from '@/components/theme-provider'
import { GradesItem } from '@/components/custom/grades-item'
import { SlidingIndicator } from '@/components/custom/sliding-indicator'

const OPEN_SECTIONS_KEY = 'gradiate-settings-open'

const ColorIcons = ({ colors, darkColors, isDark }) => {
  const displayColors = isDark && darkColors ? darkColors : colors
  return (
    <div className='flex gap-1'>
      {displayColors.map((color, index) => (
        <div
          key={index}
          className={`border h-4 w-4 rounded-md m-0 p-0`}
          style={{ backgroundColor: color }}
        />
      ))}
    </div>
  )
}

/** A coloured icon, like the section icons in Wave's settings. */
const IconTile = ({ icon: Icon, className, size = 'md' }) => (
  <span className={`flex shrink-0 items-center justify-center ${size === 'lg' ? 'size-8' : 'size-6'} ${className}`}>
    <Icon className={size === 'lg' ? 'size-6' : 'size-5'} />
  </span>
)

/** A collapsible card of settings. Which cards are open is remembered between visits. */
function SettingsCard({ id, icon, iconClass, title, open, onOpenChange, children }) {
  return (
    <Collapsible open={open} onOpenChange={(o) => onOpenChange(id, o)} className="rounded-3xl border bg-card">
      <CollapsibleTrigger className="flex w-full items-center gap-3 rounded-3xl px-5 py-4 text-left transition-colors hover:bg-accent/40">
        <IconTile icon={icon} className={iconClass} />
        <span className="flex-1 text-lg font-semibold">{title}</span>
        <ChevronDown className={`size-5 text-muted-foreground transition-transform duration-300 ${open ? 'rotate-180' : ''}`} />
      </CollapsibleTrigger>
      <CollapsibleContent>
        <div className="flex flex-col gap-5 px-5 pb-5 pt-1">{children}</div>
      </CollapsibleContent>
    </Collapsible>
  )
}

/** A label on the left and its control on the right. */
const SettingRow = ({ label, htmlFor, children }) => (
  <div className="flex min-h-9 items-center justify-between gap-4">
    <Label htmlFor={htmlFor} className="cursor-pointer text-sm font-medium">{label}</Label>
    {children}
  </div>
)

/**
 * Big choice buttons with a pill that slides to the chosen one (Classic / Blur,
 * Light / Dark).
 */
function ChoiceTabs({ value, onChange, options }) {
  return (
    <div className="relative grid gap-1 rounded-2xl bg-muted p-1.5" style={{ gridTemplateColumns: `repeat(${options.length}, 1fr)` }}>
      <SlidingIndicator selector='[data-chosen="true"]' className="rounded-xl bg-background" />
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          data-chosen={value === o.value}
          disabled={o.disabled}
          title={o.title}
          onClick={() => onChange(o.value)}
          className={`relative z-1 flex items-center gap-3 rounded-xl px-3 py-3 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
            value === o.value ? 'text-foreground' : 'text-muted-foreground hover:text-foreground'
          }`}
        >
          <IconTile icon={o.icon} className={o.iconClass} size="lg" />
          <span className="font-semibold">{o.label}</span>
        </button>
      ))}
    </div>
  )
}

/** One wallpaper choice: a thumbnail with its name under it. */
const WallpaperSwatch = ({ label, selected, onClick, style, children }) => (
  <button type="button" onClick={onClick} className="group flex flex-col gap-1.5 text-left">
    <span
      className={`relative block aspect-[16/10] w-full overflow-hidden rounded-xl border-2 transition-colors ${
        selected ? 'border-primary' : 'border-transparent group-hover:border-muted-foreground/40'
      }`}
      style={style}
    >
      {children}
      {selected && (
        <span className="absolute right-1.5 top-1.5 flex size-5 items-center justify-center rounded-full bg-primary text-primary-foreground">
          <Check className="size-3" />
        </span>
      )}
    </span>
    <span className={`text-xs ${selected ? 'font-medium text-foreground' : 'text-muted-foreground'}`}>{label}</span>
  </button>
)

/** Thumbnail of the account's saved wallpaper; empty when there is none. */
const WallpaperPreview = ({ user }) => {
  // Tagged with the version it was loaded for, so a removed wallpaper disappears at once.
  const [loaded, setLoaded] = useState({ version: 0, url: null })
  const key = accountKey(user)
  const version = user.wallpaperVersion || 0

  useEffect(() => {
    if (!version) return
    let made = null
    let alive = true
    loadWallpaper(key)
      .then((blob) => {
        if (!alive || !blob) return
        made = URL.createObjectURL(blob)
        setLoaded({ version, url: made })
      })
      .catch(() => {})
    return () => {
      alive = false
      if (made) URL.revokeObjectURL(made)
    }
  }, [key, version])

  const url = version && loaded.version === version ? loaded.url : null
  return url ? <img src={url} alt="" className="h-full w-full object-cover" /> : null
}

export default function Settings() {
  const user = useCurrentUser()
  const changeUserData = useStore((s) => s.changeUserData)
  const { setTheme } = useTheme()
  const [colorThemes, setColorThemes] = useState([])
  const [themesLoading, setThemesLoading] = useState(true)
  const [isDarkMode, setIsDarkMode] = useState(false)
  const [showClearHistoryDialog, setShowClearHistoryDialog] = useState(false)
  const [showWipeDialog, setShowWipeDialog] = useState(false)
  const [showGlassDialog, setShowGlassDialog] = useState(false)
  const importInputRef = useRef(null)
  const wallpaperInputRef = useRef(null)
  const [savingWallpaper, setSavingWallpaper] = useState(false)
  const [openSections, setOpenSections] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem(OPEN_SECTIONS_KEY)) || { appearance: true }
    } catch {
      return { appearance: true }
    }
  })

  const setSectionOpen = (id, open) => {
    setOpenSections((prev) => {
      const next = { ...prev, [id]: open }
      localStorage.setItem(OPEN_SECTIONS_KEY, JSON.stringify(next))
      return next
    })
  }

  useEffect(() => {
    const loadThemes = async () => {
      try {
        const themes = await getColorThemes()
        setColorThemes(themes)
      } catch (error) {
        console.error('Failed to load color themes:', error)
      } finally {
        setThemesLoading(false)
      }
    }

    loadThemes()

    // Detect dark mode
    const isDark = document.documentElement.classList.contains('dark')
    setIsDarkMode(isDark)

    // Listen for dark mode changes
    const observer = new MutationObserver(() => {
      const isDark = document.documentElement.classList.contains('dark')
      setIsDarkMode(isDark)
    })

    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] })

    return () => observer.disconnect()
  }, [])

  if (!user) {
    return (
      <div className="p-4">
        <h1 className="text-4xl font-bold">Settings</h1>
        <p className="mt-2 text-muted-foreground">No user selected.</p>
      </div>
    )
  }

  const alertSettings = {
    browserNotifications: false,
    autoRefreshMinutes: 0,
    ...(user.alertSettings || {}),
  }
  const setAlertSetting = (key, value) =>
    changeUserData('alertSettings', { ...alertSettings, [key]: value })

  const isGlass = user.uiStyle === 'glass'
  const hasWallpaper = !!user.wallpaperVersion
  const wallpaperChoice = user.wallpaperPreset ?? DEFAULT_WALLPAPER
  // In glass the colours come from either a wallpaper or a colour theme, never both.
  const colorsFromWallpaper = isGlass && wallpaperChoice !== 'theme'

  const setMode = (mode) => {
    changeUserData('theme', mode)
    setTheme(mode)
  }

  const chooseInterface = (style) => {
    if (style === 'glass' && user.theme !== 'dark') {
      setShowGlassDialog(true)
      return
    }
    changeUserData('uiStyle', style)
  }

  const pickWallpaper = async (file) => {
    setSavingWallpaper(true)
    try {
      const blob = await prepareWallpaper(file)
      await saveWallpaper(accountKey(user), blob)
      changeUserData('wallpaperSeed', await seedFromImage(blob).catch(() => ''))
      changeUserData('wallpaperVersion', Date.now())
      changeUserData('wallpaperPreset', 'custom')
    } catch (err) {
      toast(err.message || 'Could not save wallpaper')
    } finally {
      setSavingWallpaper(false)
    }
  }

  const removeWallpaper = async () => {
    // A failed delete leaves an unused image behind; clearing the version still hides it.
    await deleteWallpaper(accountKey(user)).catch(() => {})
    changeUserData('wallpaperVersion', 0)
    changeUserData('wallpaperSeed', '')
    if (wallpaperChoice === 'custom') changeUserData('wallpaperPreset', DEFAULT_WALLPAPER)
  }

  const colorThemeSelect = (
    <Select
      value={colorsFromWallpaper ? '' : user.colorTheme}
      onValueChange={(val) => {
        changeUserData('colorTheme', val)
        if (isGlass) changeUserData('wallpaperPreset', 'theme')
      }}
    >
      <SelectTrigger className="w-full">
        <SelectValue placeholder="From wallpaper" />
      </SelectTrigger>
      <SelectContent>
        <SelectGroup>
          <SelectLabel>Color Theme</SelectLabel>
          {themesLoading ? (
            <SelectItem value="loading" disabled>
              Loading themes...
            </SelectItem>
          ) : (
            colorThemes.map((theme) => (
              <SelectItem key={theme.filename} value={theme.filename}>
                <div className="flex items-center gap-2">
                  {theme.colors && theme.colors.length > 0 && (
                    <ColorIcons colors={theme.colors} darkColors={theme.darkColors} isDark={isDarkMode} />
                  )}
                  <span>{theme.name}</span>
                </div>
              </SelectItem>
            ))
          )}
        </SelectGroup>
      </SelectContent>
    </Select>
  )

  return (
    <div className="p-6">
      <h1 className="text-4xl font-bold">Settings</h1>

      <div className="mt-6 flex flex-col gap-4">
        <SettingsCard
          id="appearance"
          title="Appearance"
          icon={Palette}
          iconClass="text-violet-500"
          open={!!openSections.appearance}
          onOpenChange={setSectionOpen}
        >
          <div className="grid gap-4 lg:grid-cols-2">
            <ChoiceTabs
              value={isGlass ? 'glass' : 'classic'}
              onChange={chooseInterface}
              options={[
                { value: 'classic', label: 'Classic', icon: LayoutGrid, iconClass: 'text-blue-500' },
                { value: 'glass', label: 'Blur', icon: Sparkles, iconClass: 'text-fuchsia-500' },
              ]}
            />
            <ChoiceTabs
              value={user.theme === 'dark' ? 'dark' : 'light'}
              onChange={setMode}
              options={[
                {
                  value: 'light', label: 'Light', icon: Sun, iconClass: 'text-orange-500',
                  disabled: isGlass, title: isGlass ? 'Blur is dark only' : undefined,
                },
                { value: 'dark', label: 'Dark', icon: Moon, iconClass: 'text-indigo-500' },
              ]}
            />
          </div>

          {isGlass ? (
            <div className="grid gap-6 lg:grid-cols-[3fr_2fr]">
              <div className={`flex flex-col gap-2 transition-opacity duration-300 ${colorsFromWallpaper ? '' : 'opacity-60 hover:opacity-100'}`}>
                <Label>Wallpaper</Label>
                <div className="grid grid-cols-[repeat(auto-fill,minmax(104px,1fr))] gap-3">
                  {WALLPAPER_PRESETS.map((preset) => (
                    <WallpaperSwatch
                      key={preset.id}
                      label={preset.name}
                      selected={wallpaperChoice === preset.id}
                      onClick={() => changeUserData('wallpaperPreset', preset.id)}
                      style={{ background: preset.background }}
                    />
                  ))}
                  <WallpaperSwatch
                    label={savingWallpaper ? 'Saving…' : hasWallpaper ? 'Your image' : 'Upload'}
                    selected={wallpaperChoice === 'custom' && hasWallpaper}
                    onClick={() => {
                      if (hasWallpaper && wallpaperChoice !== 'custom') changeUserData('wallpaperPreset', 'custom')
                      else wallpaperInputRef.current?.click()
                    }}
                  >
                    {hasWallpaper ? <WallpaperPreview user={user} /> : (
                      <span className="flex h-full items-center justify-center bg-muted text-muted-foreground">
                        <ImagePlus className="size-6" />
                      </span>
                    )}
                  </WallpaperSwatch>
                </div>
                {hasWallpaper && (
                  <div className="flex gap-2">
                    <Button variant="outline" size="sm" disabled={savingWallpaper} onClick={() => wallpaperInputRef.current?.click()}>
                      Change image
                    </Button>
                    <Button variant="outline" size="sm" onClick={removeWallpaper}>Remove image</Button>
                  </div>
                )}
                <input
                  ref={wallpaperInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0]
                    e.target.value = ''
                    if (file) pickWallpaper(file)
                  }}
                />
              </div>

              <div className="flex flex-col gap-5">
                <div className={`flex flex-col gap-2 transition-opacity duration-300 ${colorsFromWallpaper ? 'opacity-60 hover:opacity-100' : ''}`}>
                  <Label>Color theme</Label>
                  {colorThemeSelect}
                </div>
                <div className="grid gap-2">
                  <div className="flex justify-between text-sm">
                    <Label>Background dim</Label>
                    <span className="text-muted-foreground tabular-nums">{user.wallpaperDim ?? 20}%</span>
                  </div>
                  <Slider
                    min={0}
                    max={90}
                    step={1}
                    value={[user.wallpaperDim ?? 20]}
                    onValueChange={([v]) => changeUserData('wallpaperDim', v)}
                  />
                </div>
              </div>
            </div>
          ) : (
            <div className="flex flex-col gap-2">
              <Label>Color theme</Label>
              {colorThemeSelect}
            </div>
          )}

          <div className="grid gap-x-10 gap-y-3 lg:grid-cols-2">
            <SettingRow label="Grades view">
              <Select value={user.gradesView} onValueChange={(val) => changeUserData('gradesView', val)}>
                <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="list">List</SelectItem>
                  <SelectItem value="card">Cards</SelectItem>
                </SelectContent>
              </Select>
            </SettingRow>
            <SettingRow label="Number display">
              <Select value={user.numberDisplay || 'decimal'} onValueChange={(val) => changeUserData('numberDisplay', val)}>
                <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="decimal">Decimal (96.6)</SelectItem>
                  <SelectItem value="rounded">Rounded (97)</SelectItem>
                  <SelectItem value="letter">Letter (A)</SelectItem>
                  <SelectItem value="letter+">Letter+ (A+)</SelectItem>
                </SelectContent>
              </Select>
            </SettingRow>
            <SettingRow label="Round everything like HAC" htmlFor="round-like-hac">
              <Switch id="round-like-hac" checked={!!user.roundLikeHac} onCheckedChange={(c) => changeUserData('roundLikeHac', !!c)} />
            </SettingRow>
            <SettingRow label="Hide grade colors" htmlFor="hide-colors">
              <Switch id="hide-colors" checked={!!user.hideColors} onCheckedChange={(c) => changeUserData('hideColors', !!c)} />
            </SettingRow>
            {!colorsFromWallpaper && (
              <SettingRow label="Match logo with theme" htmlFor="match-theme-logo">
                <Switch
                  id="match-theme-logo"
                  checked={!!user.matchThemeWithLogo}
                  disabled={user.colorTheme == 'default'}
                  onCheckedChange={(c) => changeUserData('matchThemeWithLogo', !!c)}
                />
              </SettingRow>
            )}
          </div>

          <div className="max-w-sm">
            <GradesItem courseName="Preview Course" id="MATH101" grade={92} variant={user.gradesView} />
          </div>
        </SettingsCard>

        <SettingsCard
          id="general"
          title="General"
          icon={SlidersHorizontal}
          iconClass="text-slate-500"
          open={!!openSections.general}
          onOpenChange={setSectionOpen}
        >
          <div className="grid gap-x-10 gap-y-3 lg:grid-cols-2">
            <SettingRow label="Default page">
              <Select value={user.defaultPage || 'dashboard'} onValueChange={(val) => changeUserData('defaultPage', val)}>
                <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="dashboard">Dashboard</SelectItem>
                  <SelectItem value="grades">Grades</SelectItem>
                </SelectContent>
              </Select>
            </SettingRow>
            <SettingRow label="Animations" htmlFor="animations">
              <Switch
                id="animations"
                checked={user.animationsEnabled !== false}
                onCheckedChange={(c) => changeUserData('animationsEnabled', !!c)}
              />
            </SettingRow>
          </div>
        </SettingsCard>

        <SettingsCard
          id="alerts"
          title="Alerts & Refresh"
          icon={Bell}
          iconClass="text-amber-500"
          open={!!openSections.alerts}
          onOpenChange={setSectionOpen}
        >
          <div className="grid gap-x-10 gap-y-3 lg:grid-cols-2">
            <SettingRow label="Grade change alerts" htmlFor="change-alerts">
              <Switch id="change-alerts" checked={user.changeAlerts !== false} onCheckedChange={(c) => changeUserData('changeAlerts', !!c)} />
            </SettingRow>
            <SettingRow label="Browser notifications" htmlFor="browser-notifications">
              <Switch
                id="browser-notifications"
                checked={alertSettings.browserNotifications}
                disabled={typeof Notification === 'undefined'}
                onCheckedChange={async (checked) => {
                  if (checked && typeof Notification !== 'undefined' && Notification.permission !== 'granted') {
                    const result = await Notification.requestPermission()
                    if (result !== 'granted') return
                  }
                  setAlertSetting('browserNotifications', !!checked)
                }}
              />
            </SettingRow>
            <SettingRow label="Auto refresh">
              <Select
                value={String(alertSettings.autoRefreshMinutes)}
                onValueChange={(val) => setAlertSetting('autoRefreshMinutes', parseInt(val))}
              >
                <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="0">Off</SelectItem>
                  <SelectItem value="15">Every 15 minutes</SelectItem>
                  <SelectItem value="30">Every 30 minutes</SelectItem>
                  <SelectItem value="60">Every hour</SelectItem>
                </SelectContent>
              </Select>
            </SettingRow>
            <SettingRow label="Add missing work to todos" htmlFor="auto-todo">
              <Switch id="auto-todo" checked={!!user.autoTodoFromMissing} onCheckedChange={(c) => changeUserData('autoTodoFromMissing', !!c)} />
            </SettingRow>
          </div>
        </SettingsCard>

        <SettingsCard
          id="privacy"
          title="Privacy PIN"
          icon={Lock}
          iconClass="text-emerald-500"
          open={!!openSections.privacy}
          onOpenChange={setSectionOpen}
        >
          <PrivacyPinSettings />
        </SettingsCard>

        <SettingsCard
          id="backup"
          title="Backup & Restore"
          icon={Archive}
          iconClass="text-sky-500"
          open={!!openSections.backup}
          onOpenChange={setSectionOpen}
        >
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => exportBackup(user)}>Export backup</Button>
            <Button variant="outline" onClick={() => importInputRef.current?.click()}>Import backup</Button>
            <input
              ref={importInputRef}
              type="file"
              accept="application/json,.json"
              className="hidden"
              onChange={async (e) => {
                const file = e.target.files?.[0]
                e.target.value = ''
                if (!file) return
                try {
                  toast(await importBackup(file))
                } catch (err) {
                  toast(err.message || 'Could not import backup')
                }
              }}
            />
          </div>
        </SettingsCard>

        <SettingsCard
          id="data"
          title="Data Management"
          icon={Database}
          iconClass="text-red-500"
          open={!!openSections.data}
          onOpenChange={setSectionOpen}
        >
          <div className="flex flex-wrap gap-2">
            <Button variant="destructive" onClick={() => setShowClearHistoryDialog(true)}>
              Clear Grades History
            </Button>
            <Button variant="destructive" onClick={() => setShowWipeDialog(true)}>
              Remove all data from this device
            </Button>
          </div>
        </SettingsCard>

        <SettingsCard
          id="credits"
          title="Credits"
          icon={Heart}
          iconClass="text-pink-500"
          open={!!openSections.credits}
          onOpenChange={setSectionOpen}
        >
          <p className="text-sm text-muted-foreground">
            {APP_NAME} is built by <a href="https://github.com/ruskcoder" target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">@ruskcoder</a>, with support from our partners.
          </p>
          <div className="flex flex-col gap-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-[#5b6472] dark:text-[#c3cad4]">Platinum Sponsor</span>
            <div className="flex w-full max-w-xl flex-col gap-4 rounded-2xl border p-4">
              <div className="rounded-xl bg-white px-6 py-5">
                <img src="/sponsors/remedy-roofing.png" alt="Remedy Roofing logo" className="w-full" />
              </div>
              <div>
                <div className="text-lg font-semibold">Remedy Roofing</div>
                <div className="text-sm text-muted-foreground">Residential and commercial roofing and Jellyfish Lighting across Texas since 2005.</div>
                <a
                  href="https://remedyroofing.com/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex w-fit items-center gap-1 text-sm text-primary underline underline-offset-2 hover:opacity-80"
                >
                  remedyroofing.com <ArrowUpRight className="size-3.5" />
                </a>
              </div>
            </div>
          </div>
          <div className="flex flex-col gap-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-[#8a5a2b] dark:text-[#e8b98a]">Bronze Sponsor</span>
            <div className="flex w-fit items-center gap-3 rounded-2xl border px-4 py-3">
              <img src="/sponsors/aspen-tennis-academy.png" alt="Aspen Tennis Academy logo" className="h-14 w-16 shrink-0 rounded-md bg-white object-contain p-1" />
              <div>
                <div className="font-medium">Aspen Tennis Academy</div>
                <div className="text-sm text-muted-foreground">Tennis classes in Fulshear, Texas!</div>
                <a
                  href="https://www.aspentennisacademy.com/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex w-fit items-center gap-1 text-sm text-primary underline underline-offset-2 hover:opacity-80"
                >
                  aspentennisacademy.com <ArrowUpRight className="size-3.5" />
                </a>
              </div>
            </div>
          </div>
        </SettingsCard>
      </div>

      <AlertDialog open={showGlassDialog} onOpenChange={setShowGlassDialog}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Blur needs dark mode</AlertDialogTitle>
            <AlertDialogDescription>
              The blur interface only works in dark mode. Switch to dark mode to use it?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                setMode('dark')
                changeUserData('uiStyle', 'glass')
                setShowGlassDialog(false)
              }}
            >
              Use dark mode
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={showClearHistoryDialog} onOpenChange={setShowClearHistoryDialog}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Clear Grades History?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently delete all stored grades history. This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                clearGradesStore();
                setShowClearHistoryDialog(false);
              }}
            >
              Clear
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={showWipeDialog} onOpenChange={setShowWipeDialog}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove all data from this device?</AlertDialogTitle>
            <AlertDialogDescription>
              Signs out every account and deletes saved passwords, grade history, todos and settings stored in this browser. Export a backup first if you want to keep them.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={async () => {
                // Empty the store too: a load finishing now would write the accounts back.
                useStore.setState({ users: [], currentUserIndex: -1, session: {}, cache: {} })
                localStorage.clear()
                sessionStorage.clear()
                await deleteAllWallpapers()
                window.location.href = '/login'
              }}
            >
              Remove everything
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
