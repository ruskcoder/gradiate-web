import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { LineChart, Line, XAxis, YAxis } from 'recharts'
import { CalendarClock, Plus, TrendingUp, Users, X } from 'lucide-react'
import { useCurrentUser, useStore } from '@/lib/store'
import { getSchedule } from '@/lib/grades-api'
import { parseNum } from '@/lib/insights'
import { formatGrade, numberDisplayFor } from '@/lib/grade-display'
import { Widget } from '@/components/custom/dashboard-widgets'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { ChartContainer, ChartTooltip, ChartTooltipContent } from '@/components/ui/chart'

// ---- Countdown -------------------------------------------------------------

const DAY = 86400000
const startOfDay = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate())
const daysBetween = (a, b) => Math.round((startOfDay(b) - startOfDay(a)) / DAY)

/** The nth `weekday` (0 = Sunday) of a month. */
function nthWeekday(year, month, weekday, n) {
  const first = new Date(year, month, 1)
  const offset = (weekday - first.getDay() + 7) % 7
  return new Date(year, month, 1 + offset + (n - 1) * 7)
}

/** Holidays with fixed or computable dates, for this year and next. */
function builtInDates(today) {
  const out = []
  for (const y of [today.getFullYear(), today.getFullYear() + 1]) {
    out.push({ id: `thanks-${y}`, name: 'Thanksgiving', date: nthWeekday(y, 10, 4, 4) })
    out.push({ id: `xmas-${y}`, name: 'Christmas', date: new Date(y, 11, 25) })
    out.push({ id: `ny-${y}`, name: "New Year's Day", date: new Date(y, 0, 1) })
  }
  return out
}

function weekendLine(today) {
  const dow = today.getDay()
  if (dow === 0 || dow === 6) return "It's the weekend"
  if (dow === 5) return 'Weekend starts after school'
  const n = 6 - dow
  return `${n} days until the weekend`
}

const parseLocalDate = (s) => {
  const [y, m, d] = String(s).split('-').map(Number)
  return y && m && d ? new Date(y, m - 1, d) : null
}

export function CountdownWidget() {
  const user = useCurrentUser()
  const changeUserData = useStore((s) => s.changeUserData)
  const [name, setName] = useState('')
  const [date, setDate] = useState('')
  const [open, setOpen] = useState(false)
  const today = new Date()
  const custom = user?.countdowns || []

  const upcoming = useMemo(() => {
    const mine = custom
      .map((c) => ({ ...c, date: parseLocalDate(c.date), custom: true }))
      .filter((c) => c.date)
    return [...mine, ...builtInDates(today)]
      .map((e) => ({ ...e, days: daysBetween(today, e.date) }))
      .filter((e) => e.days >= 0)
      .sort((a, b) => a.days - b.days)
      .slice(0, 3)
    // `today` changes every render; the date is what matters.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [custom, today.toDateString()])

  const add = () => {
    if (!name.trim() || !parseLocalDate(date)) return
    changeUserData('countdowns', [...custom, { id: Math.random().toString(36).slice(2, 10), name: name.trim(), date }])
    setName('')
    setDate('')
    setOpen(false)
  }
  const remove = (id) => changeUserData('countdowns', custom.filter((c) => c.id !== id))

  const addButton = (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button size="icon" variant="ghost" className="size-7" title="Add a countdown">
          <Plus className="size-4" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-64 grid gap-2">
        <Input placeholder="Winter break" value={name} onChange={(e) => setName(e.target.value)} className="h-8" />
        <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="h-8" />
        <Button size="sm" onClick={add} disabled={!name.trim() || !date}>Add</Button>
      </PopoverContent>
    </Popover>
  )

  return (
    <Widget title="Countdown" icon={CalendarClock} action={addButton}>
      <p className="text-2xl font-bold">{weekendLine(today)}</p>
      {upcoming.length > 0 && (
        <div className="flex flex-col gap-1">
          {upcoming.map((e) => (
            <div key={e.id} className="group flex items-center justify-between gap-2 text-sm">
              <span className="truncate">{e.name}</span>
              <span className="flex items-center gap-1 text-muted-foreground tabular-nums shrink-0">
                {e.days === 0 ? 'Today' : e.days === 1 ? 'Tomorrow' : `${e.days} days`}
                {e.custom && (
                  <button
                    type="button"
                    onClick={() => remove(e.id)}
                    className="opacity-0 group-hover:opacity-100 hover:text-foreground"
                    title="Remove"
                  >
                    <X className="size-3.5" />
                  </button>
                )}
              </span>
            </div>
          ))}
        </div>
      )}
    </Widget>
  )
}

// ---- Grade trend -----------------------------------------------------------

/**
 * One point per day: the mean of every class's latest average as of that day.
 * A class with no grade yet doesn't drag the mean down.
 */
function overallSeries(user, classKey) {
  const store = user?.gradesStore
  const termHistory = store?.history?.[store?.initialTerm]
  if (!termHistory) return []
  const keys = classKey ? [classKey] : Object.keys(termHistory)
  const events = []
  for (const k of keys) {
    for (const e of termHistory[k] || []) {
      const v = parseNum(e.average)
      if (v !== null && e.loadedAt) events.push({ t: e.loadedAt, k, v })
    }
  }
  events.sort((a, b) => a.t - b.t)
  const latest = {}
  const byDay = new Map()
  for (const ev of events) {
    latest[ev.k] = ev.v
    const vals = Object.values(latest)
    const day = startOfDay(new Date(ev.t)).getTime()
    byDay.set(day, vals.reduce((a, b) => a + b, 0) / vals.length)
  }
  return [...byDay.entries()].map(([day, avg]) => ({
    day,
    label: new Date(day).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }),
    Average: Math.round(avg * 100) / 100,
  }))
}

const ALL = '__all__'

export function TrendWidget({ classes }) {
  const user = useCurrentUser()
  const [classKey, setClassKey] = useState(ALL)
  const data = useMemo(() => overallSeries(user, classKey === ALL ? null : classKey), [user, classKey])
  const display = numberDisplayFor(user)
  const first = data[0]?.Average
  const last = data[data.length - 1]?.Average
  const delta = data.length > 1 ? last - first : null

  const picker = classes.length > 0 && (
    <Select value={classKey} onValueChange={setClassKey}>
      <SelectTrigger size="sm" className="h-7 w-36 text-xs"><SelectValue /></SelectTrigger>
      <SelectContent>
        <SelectItem value={ALL}>All classes</SelectItem>
        {classes.map((c) => <SelectItem key={c.key} value={c.key}>{c.name}</SelectItem>)}
      </SelectContent>
    </Select>
  )

  return (
    <Widget title="Trend" icon={TrendingUp} action={picker}>
      {data.length < 2 ? (
        <p className="text-sm text-muted-foreground">Your trend fills in as grades are refreshed over time.</p>
      ) : (
        <>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl font-bold tabular-nums">{formatGrade(last, display)}</span>
            <span className={`text-sm tabular-nums ${delta >= 0 ? 'text-green-600' : 'text-red-600'}`}>
              {delta >= 0 ? '+' : ''}{delta.toFixed(2)} since {data[0].label}
            </span>
          </div>
          <ChartContainer config={{ Average: { label: 'Average', color: 'var(--primary)' } }} className="h-28 w-full aspect-auto">
            <LineChart data={data} margin={{ left: 0, right: 4, top: 4, bottom: 0 }}>
              <XAxis dataKey="label" hide />
              <YAxis domain={['dataMin - 1', 'dataMax + 1']} hide />
              <ChartTooltip content={<ChartTooltipContent />} />
              <Line dataKey="Average" stroke="var(--color-Average)" strokeWidth={2} dot={false} isAnimationActive={false} />
            </LineChart>
          </ChartContainer>
        </>
      )}
    </Widget>
  )
}

// ---- Advisory / enrichment ------------------------------------------------

// Course names districts use for advisory, enrichment and intervention blocks.
const ADVISORY_RE = /advis|enrich|\brti\b|intervention|flex|homeroom|tutorial|seminar|\bwin\b|what i need|power hour|academic lab|study hall/i

const pick = (row, ...names) => {
  for (const n of names) {
    const hit = Object.keys(row).find((k) => k.toLowerCase() === n)
    if (hit && row[hit]) return row[hit]
  }
  return ''
}

const toAdvisory = (row) => ({
  description: pick(row, 'description', 'course name', 'course'),
  teacher: pick(row, 'teacher'),
  room: pick(row, 'room'),
  periods: pick(row, 'periods', 'period'),
  days: pick(row, 'days'),
})

/**
 * The advisory / enrichment class from the schedule. It's looked up once (one
 * schedule request) and remembered, so the dashboard doesn't hit the portal for
 * it on every visit.
 */
export function AdvisoryWidget() {
  const user = useCurrentUser()
  const changeUserData = useStore((s) => s.changeUserData)
  const [rows, setRows] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const saved = user?.advisory

  const find = async () => {
    setLoading(true)
    setError('')
    try {
      const data = await getSchedule()
      const list = (data?.schedule || []).filter((r) => r && typeof r === 'object')
      const matches = list.filter((r) => ADVISORY_RE.test(Object.values(r).join(' ')))
      if (matches.length === 1) {
        changeUserData('advisory', toAdvisory(matches[0]))
      } else {
        // None or several: let the student pick, matches first.
        setRows([...matches, ...list.filter((r) => !matches.includes(r))])
      }
    } catch (e) {
      console.error(e)
      setError("Couldn't load your schedule.")
    } finally {
      setLoading(false)
    }
  }

  const choose = (i) => {
    changeUserData('advisory', toAdvisory(rows[Number(i)]))
    setRows(null)
  }

  return (
    <Widget
      title="Advisory"
      icon={Users}
      action={saved && (
        <button type="button" onClick={find} className="text-xs text-muted-foreground hover:text-foreground">
          {loading ? 'Checking…' : 'Change'}
        </button>
      )}
    >
      {rows ? (
        <Select onValueChange={choose}>
          <SelectTrigger className="h-8 w-full"><SelectValue placeholder="Which class is your advisory?" /></SelectTrigger>
          <SelectContent>
            {rows.map((r, i) => {
              const a = toAdvisory(r)
              return <SelectItem key={i} value={String(i)}>{a.description}{a.teacher ? ` · ${a.teacher}` : ''}</SelectItem>
            })}
          </SelectContent>
        </Select>
      ) : saved ? (
        <div>
          <p className="text-lg font-semibold">{saved.description}</p>
          <p className="text-sm text-muted-foreground">
            {[saved.teacher, saved.room && `Room ${saved.room}`, saved.periods && `Period ${saved.periods}`].filter(Boolean).join(' · ')}
          </p>
        </div>
      ) : (
        <div className="flex items-center justify-between gap-2">
          <p className="text-sm text-muted-foreground">{error || 'Find your advisory or enrichment class.'}</p>
          <Button size="sm" variant="outline" onClick={find} disabled={loading}>
            {loading ? 'Looking…' : 'Find'}
          </Button>
        </div>
      )}
      {saved && (
        <Link to="/academics/schedules" className="text-xs text-muted-foreground hover:underline">Full schedule</Link>
      )}
    </Widget>
  )
}
