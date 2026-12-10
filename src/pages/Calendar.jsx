import { useMemo, useState } from 'react'
import { CalendarArrowDown, Plus } from 'lucide-react'
import { useCurrentUser } from '@/lib/store'
import { getCurrentClasses } from '@/lib/insights'
import { downloadIcs } from '@/lib/calendar-export'
import { categoryColor } from '@/components/custom/grades-stats'
import Calendar from '@/components/custom/calendar'
import AddTodoDialog from '@/components/custom/add-todo-dialog'
import { Button } from '@/components/ui/button'

const TODO_COLOR = '#8b5cf6'
const COUNTDOWN_COLOR = '#f59e0b'

/** "09/05/2026" or "9/5/26" → Date (local), else null. */
function parseUsDate(s) {
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/.exec(String(s || '').trim())
  if (!m) return null
  let y = parseInt(m[3])
  if (y < 100) y += 2000
  const d = new Date(y, parseInt(m[1]) - 1, parseInt(m[2]))
  return isNaN(d) ? null : d
}

const keyOf = (d) => `${d.getMonth() + 1}/${d.getDate()}/${d.getFullYear()}`

/**
 * Everything with a date in one place: assignment due dates from stored grades,
 * to-dos, and countdowns. Exports to .ics for Google Calendar / Apple / Outlook.
 */
export default function CalendarPage() {
  const user = useCurrentUser()
  const [addOpen, setAddOpen] = useState(false)

  const items = useMemo(() => {
    const out = []
    const { classes } = getCurrentClasses(user)
    for (const c of classes) {
      for (const s of c.scores || []) {
        const d = parseUsDate(s.dateDue)
        if (!d) continue
        out.push({
          id: `a|${c.key}|${s.name}|${s.dateDue}`,
          date: d,
          allDay: true,
          title: `${s.name} (${c.name})`,
          short: s.name,
          color: categoryColor(s.category || ''),
          details: [c.name, s.category].filter(Boolean).join(' · '),
        })
      }
    }
    for (const t of user?.todos || []) {
      if (!t.dueDate || t.completed) continue
      const d = new Date(t.dueDate)
      if (isNaN(d)) continue
      out.push({ id: `t|${t.id}`, date: d, allDay: false, title: t.title, short: t.title, color: TODO_COLOR })
    }
    for (const c of user?.countdowns || []) {
      const [y, m, day] = String(c.date).split('-').map(Number)
      if (!y) continue
      out.push({ id: `c|${c.id}`, date: new Date(y, m - 1, day), allDay: true, title: c.name, short: c.name, color: COUNTDOWN_COLOR })
    }
    return out
  }, [user])

  const events = useMemo(() => {
    const map = {}
    for (const it of items) {
      const k = keyOf(it.date)
      ;(map[k] ||= []).push({ event: it.short, color: it.color, periods: it.details ? [it.details] : [] })
    }
    return map
  }, [items])

  const exportIcs = () => {
    downloadIcs(
      items.map((it) => ({ id: it.id, title: it.title, start: it.date, allDay: it.allDay, details: it.details })),
      'gradexis-calendar.ics'
    )
  }

  return (
    <div className="space-y-6 flex flex-col" style={{ height: 'calc(calc((100vh - var(--spacing)*20)) - 2px)' }}>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h1 className="text-4xl font-bold">Calendar</h1>
        <div className="flex items-center gap-2">
          <Button
            variant="ghost"
            size="sm"
            onClick={exportIcs}
            disabled={!items.length}
            title="Download an .ics file — import it in Google Calendar under Settings → Import & export"
          >
            <CalendarArrowDown /> Export
          </Button>
          <Button size="sm" variant="outline" onClick={() => setAddOpen(true)}>
            <Plus /> Task
          </Button>
        </div>
      </div>
      <div className="flex-1 min-h-[480px]">
        <Calendar events={events} />
      </div>
      <AddTodoDialog open={addOpen} onOpenChange={setAddOpen} />
    </div>
  )
}
