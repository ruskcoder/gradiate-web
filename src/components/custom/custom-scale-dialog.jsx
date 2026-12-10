import { useState } from 'react'
import { Plus, X } from 'lucide-react'
import { useCurrentUser, useStore } from '@/lib/store'
import { DEFAULT_CUSTOM_SCALE } from '@/lib/GPAConfigs'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Sheet, SheetContent, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet'

const LETTERS = Object.keys(DEFAULT_CUSTOM_SCALE.labels)

const toRows = (scale) =>
  Object.entries(scale.classes).map(([name, points]) => ({
    name,
    points: Object.fromEntries(LETTERS.map((l) => [l, String(points[l] ?? 0)])),
  }))

/**
 * Edit the "Custom" GPA scale: one row per course type, the points each letter
 * earns. For districts the app doesn't ship a scale for.
 */
export function CustomScaleDialog({ open, onOpenChange }) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="w-full sm:w-[440px] px-6 py-6">
        {/* Unmounted while closed, so each open starts from the saved scale. */}
        <ScaleForm onDone={() => onOpenChange(false)} />
      </SheetContent>
    </Sheet>
  )
}

function ScaleForm({ onDone }) {
  const onOpenChange = () => onDone()
  const user = useCurrentUser()
  const [rows, setRows] = useState(() => toRows(user?.customGpaScale?.classes ? user.customGpaScale : DEFAULT_CUSTOM_SCALE))

  const setName = (i, name) => setRows((r) => r.map((row, j) => (j === i ? { ...row, name } : row)))
  const setPoint = (i, letter, v) => {
    if (v !== '' && !/^\d{0,2}(\.\d{0,2})?$/.test(v)) return
    setRows((r) => r.map((row, j) => (j === i ? { ...row, points: { ...row.points, [letter]: v } } : row)))
  }

  const save = () => {
    const classes = {}
    for (const row of rows) {
      const name = row.name.trim()
      if (!name) continue
      classes[name] = Object.fromEntries(LETTERS.map((l) => [l, parseFloat(row.points[l]) || 0]))
    }
    if (!Object.keys(classes).length) return
    useStore.getState().changeUserData('customGpaScale', { labels: DEFAULT_CUSTOM_SCALE.labels, classes })
    onOpenChange(false)
  }

  return (
      <>
        <SheetHeader>
          <SheetTitle>Custom GPA scale</SheetTitle>
          <p className="text-sm text-muted-foreground">
            Points each letter grade earns, per course type. A = 90–100, B = 80–89, and so on.
          </p>
        </SheetHeader>

        <div className="space-y-2 py-2 overflow-y-auto">
          <div className="grid grid-cols-[1fr_repeat(5,44px)_28px] gap-1 text-xs text-muted-foreground px-1">
            <span>Type</span>
            {LETTERS.map((l) => <span key={l} className="text-center">{l}</span>)}
            <span />
          </div>
          {rows.map((row, i) => (
            <div key={i} className="grid grid-cols-[1fr_repeat(5,44px)_28px] gap-1 items-center">
              <Input value={row.name} onChange={(e) => setName(i, e.target.value)} className="h-8" placeholder="AP" />
              {LETTERS.map((l) => (
                <Input
                  key={l}
                  value={row.points[l]}
                  onChange={(e) => setPoint(i, l, e.target.value)}
                  inputMode="decimal"
                  className="h-8 px-1 text-center tabular-nums"
                />
              ))}
              <Button
                size="icon"
                variant="ghost"
                className="size-7"
                onClick={() => setRows((r) => r.filter((_, j) => j !== i))}
                disabled={rows.length === 1}
                title="Remove type"
              >
                <X className="size-4" />
              </Button>
            </div>
          ))}
          <Button
            variant="ghost"
            size="sm"
            className="text-muted-foreground"
            onClick={() => setRows((r) => [...r, { name: '', points: Object.fromEntries(LETTERS.map((l) => [l, '0'])) }])}
          >
            <Plus className="size-4" /> Add type
          </Button>
        </div>

        <SheetFooter className="flex-row justify-between sm:justify-between">
          <Button variant="ghost" onClick={() => setRows(toRows(DEFAULT_CUSTOM_SCALE))}>Reset</Button>
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button onClick={save}>Save</Button>
          </div>
        </SheetFooter>
      </>
  )
}
