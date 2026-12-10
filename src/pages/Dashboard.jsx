import { useEffect, useMemo, useState } from 'react'
import { useCurrentUser, useStore } from '@/lib/store'
import TodoList from '@/components/custom/todo-list'
import { ShortcutSection } from '@/components/custom/shortcut-section'
import { GpaWidget, ClassesWidget, BellWidget, MissingWidget } from '@/components/custom/dashboard-widgets'
import { CountdownWidget, TrendWidget, AdvisoryWidget } from '@/components/custom/dashboard-more-widgets'
import { NewGradesStrip } from '@/components/custom/new-grades-strip'
import { ShareCardDialog } from '@/components/custom/share-card-dialog'
import { getCurrentClasses } from '@/lib/insights'
import { getClasses } from '@/lib/grades-api'
import { CLASSES_ENDPOINT } from '@/lib/constants'
import { Button } from '@/components/ui/button'
import { Switch } from '@/components/ui/switch'
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { ChevronDown, ChevronUp, LayoutGrid, RefreshCw, Share2 } from 'lucide-react'

// Fetch fresh grades the first time the dashboard opens each session so the
// New Grades strip has something to diff against; later visits reuse it.
let checkedThisSession = false

/**
 * Every dashboard widget, in default order. `side` widgets go in the narrow
 * right column on wide screens. `hidden` ones start off until turned on.
 */
const WIDGETS = [
  { id: 'newGrades', label: 'New grades', render: (p) => <NewGradesStrip classes={p.classes} loading={p.refreshing} /> },
  { id: 'gpa', label: 'GPA', render: (p) => <GpaWidget classes={p.classes} /> },
  { id: 'classes', label: 'Classes & goals', render: (p) => <ClassesWidget classes={p.classes} /> },
  { id: 'trend', label: 'Grade trend', render: (p) => <TrendWidget classes={p.classes} /> },
  { id: 'shortcuts', label: 'Shortcuts', hidden: true, render: () => <ShortcutSection /> },
  { id: 'countdown', label: 'Countdown', side: true, render: () => <CountdownWidget /> },
  { id: 'advisory', label: 'Advisory', side: true, hidden: true, render: () => <AdvisoryWidget /> },
  { id: 'bell', label: 'Bell schedule', side: true, render: () => <BellWidget /> },
  { id: 'missing', label: 'Missing work', side: true, render: (p) => <MissingWidget classes={p.classes} /> },
  {
    id: 'todo',
    label: 'To-do list',
    side: true,
    render: () => (
      <div className="bg-card rounded-lg shadow p-4 border space-y-3">
        <TodoList />
      </div>
    ),
  },
]
const BY_ID = Object.fromEntries(WIDGETS.map((w) => [w.id, w]))
const DEFAULT_HIDDEN = WIDGETS.filter((w) => w.hidden).map((w) => w.id)

/** The saved order, with widgets added since it was saved appended in place. */
function resolveLayout(saved) {
  const known = (saved?.order || []).filter((id) => BY_ID[id])
  const order = [...known, ...WIDGETS.map((w) => w.id).filter((id) => !known.includes(id))]
  // A widget the user has never seen in a saved layout gets its default visibility.
  const hidden = saved?.order?.length
    ? [...(saved.hidden || []), ...DEFAULT_HIDDEN.filter((id) => !known.includes(id))]
    : DEFAULT_HIDDEN
  return { order, hidden: new Set(hidden) }
}

function CustomizeSheet({ open, onOpenChange, layout, onChange }) {
  const columns = [
    { title: 'Main', ids: layout.order.filter((id) => !BY_ID[id].side) },
    { title: 'Side', ids: layout.order.filter((id) => BY_ID[id].side) },
  ]

  const move = (id, dir) => {
    const col = BY_ID[id].side ? columns[1].ids : columns[0].ids
    const i = col.indexOf(id)
    const j = i + dir
    if (j < 0 || j >= col.length) return
    const order = [...layout.order]
    const a = order.indexOf(id)
    const b = order.indexOf(col[j])
    ;[order[a], order[b]] = [order[b], order[a]]
    onChange({ order, hidden: [...layout.hidden] })
  }

  const toggle = (id, on) => {
    const hidden = new Set(layout.hidden)
    if (on) hidden.delete(id)
    else hidden.add(id)
    onChange({ order: layout.order, hidden: [...hidden] })
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="w-full sm:w-80 px-6 py-6">
        <SheetHeader className="px-0">
          <SheetTitle>Customize dashboard</SheetTitle>
        </SheetHeader>
        <div className="space-y-6">
          {columns.map((col) => (
            <div key={col.title} className="space-y-1">
              <p className="text-xs font-medium uppercase text-muted-foreground">{col.title}</p>
              {col.ids.map((id, i) => (
                <div key={id} className="flex items-center gap-2 py-1">
                  <Switch checked={!layout.hidden.has(id)} onCheckedChange={(v) => toggle(id, v)} />
                  <span className={`flex-1 text-sm ${layout.hidden.has(id) ? 'text-muted-foreground' : ''}`}>{BY_ID[id].label}</span>
                  <Button size="icon" variant="ghost" className="size-7" disabled={i === 0} onClick={() => move(id, -1)} title="Move up">
                    <ChevronUp className="size-4" />
                  </Button>
                  <Button size="icon" variant="ghost" className="size-7" disabled={i === col.ids.length - 1} onClick={() => move(id, 1)} title="Move down">
                    <ChevronDown className="size-4" />
                  </Button>
                </div>
              ))}
            </div>
          ))}
          <Button variant="ghost" size="sm" className="text-muted-foreground" onClick={() => onChange({ order: [], hidden: [] })}>
            Reset to default
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  )
}

export default function Dashboard() {
  const user = useCurrentUser()
  const changeUserData = useStore((s) => s.changeUserData)
  const [refreshing, setRefreshing] = useState(false)
  const [shareOpen, setShareOpen] = useState(false)
  const [customizeOpen, setCustomizeOpen] = useState(false)
  const formattedDate = new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })

  const { classes, loadedAt } = useMemo(() => getCurrentClasses(user), [user])
  const layout = useMemo(() => resolveLayout(user?.dashboardLayout), [user?.dashboardLayout])

  const refresh = async () => {
    setRefreshing(true)
    try {
      useStore.getState().invalidateCache(CLASSES_ENDPOINT)
      const stream = getClasses()
      while (!(await stream.next()).done) { /* drain */ }
    } catch (e) {
      console.error(e)
    } finally {
      setRefreshing(false)
    }
  }

  useEffect(() => {
    if (checkedThisSession || !user) return
    checkedThisSession = true
    refresh()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const props = { classes, refreshing }
  const visible = layout.order.filter((id) => !layout.hidden.has(id))
  const main = visible.filter((id) => !BY_ID[id].side)
  const side = visible.filter((id) => BY_ID[id].side)

  return (
    <div className="space-y-6 h-full flex flex-col">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-4xl font-bold">Dashboard</h1>
          <p className="mt-1 text-muted-foreground">{formattedDate}</p>
        </div>
        <div className="flex items-center gap-2">
          {loadedAt && (
            <span className="text-xs text-muted-foreground">
              Updated {new Date(loadedAt).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}
            </span>
          )}
          <Button variant="ghost" size="icon" onClick={() => setCustomizeOpen(true)} title="Customize dashboard">
            <LayoutGrid />
          </Button>
          <Button variant="ghost" size="icon" onClick={() => setShareOpen(true)} disabled={!classes.length} title="Share">
            <Share2 />
          </Button>
          <Button size="sm" onClick={refresh} disabled={refreshing}>
            <RefreshCw className={refreshing ? 'animate-spin' : ''} /> {refreshing ? 'Refreshing' : 'Refresh'}
          </Button>
        </div>
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,2fr)_minmax(360px,1fr)] flex-grow items-start">
        <div className="flex flex-col gap-4 min-w-0">
          {main.map((id) => <div key={id} className="min-w-0">{BY_ID[id].render(props)}</div>)}
        </div>
        <div className="flex flex-col gap-4 min-w-0">
          {side.map((id) => <div key={id} className="min-w-0">{BY_ID[id].render(props)}</div>)}
          <p className="text-xs text-muted-foreground">
            Made by <a className="hover:underline" href="https://github.com/ruskcoder" target="_blank" rel="noopener noreferrer">@ruskcoder</a>
            {' · '}
            <a className="hover:underline" href="https://forms.gle/GmXtne4w9yGxVcDH8" target="_blank" rel="noopener noreferrer">Request a feature</a>
          </p>
        </div>
      </div>

      <CustomizeSheet
        open={customizeOpen}
        onOpenChange={setCustomizeOpen}
        layout={layout}
        onChange={(next) => changeUserData('dashboardLayout', next)}
      />
      <ShareCardDialog open={shareOpen} onOpenChange={setShareOpen} classes={classes} />
    </div>
  )
}
