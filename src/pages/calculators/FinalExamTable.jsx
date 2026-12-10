import React from 'react'
import { motion } from 'motion/react'
import { ArrowDown, ArrowUp, ArrowUpDown, Lock, LockOpen, RotateCcw } from 'lucide-react'
import { useCurrentUser, useStore } from '@/lib/store'
import { useFinalExamData } from '@/hooks/use-final-exam-data'
import { gradeAndColor } from '@/components/custom/grades-item'
import { GradePillInput } from '@/components/custom/grade-pill-input'
import { Skeleton } from '@/components/ui/skeleton'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { cn } from '@/lib/utils'
import { finalExamColors } from '@/lib/final-exam-colors'
import { LETTER_TARGETS, fmt, parseGrade, solve, termLabel } from '@/lib/final-exam-math'

/**
 * A row's inputs: edited term grades, the final (blank + exempt by default),
 * and the goal semester average. A goal is never overwritten; what gets solved
 * to meet it is, in order: a term with no grade yet, a blank final you're not
 * exempting, else the last term. With no goal the average is calculated.
 */
const EMPTY_ROW = { overrides: {}, final: '', target: '', exempt: true }

/** Cleans saved rows: a term is never saved blank (see `blurTerm`). */
function migrateRows(rows) {
  const out = {}
  for (const [key, r] of Object.entries(rows || {})) {
    const overrides = Object.fromEntries(Object.entries(r.overrides || {}).filter(([, v]) => v !== ''))
    out[key] = { overrides, final: r.final ?? '', target: r.target ?? '', exempt: r.exempt ?? true }
  }
  return out
}

// Rows slide to their new places when the table re-sorts.
const MotionRow = motion.create(TableRow)

// Sorting on a numeric column starts highest-first; the class column starts
// in schedule order.
const FIRST_DIR = { name: 'asc', final: 'desc', avg: 'desc' }

function SortHeader({ label, sortKey, sort, onSort, children, className }) {
  const active = sort.key === sortKey
  const Icon = !active ? ArrowUpDown : sort.dir === 'asc' ? ArrowUp : ArrowDown
  return (
    <div className={cn('flex items-center gap-1.5', className)}>
      <button
        type="button"
        onClick={() => onSort(sortKey)}
        className={cn(
          'flex items-center gap-1 rounded-sm text-xs font-medium transition-colors hover:text-foreground',
          active ? 'text-foreground' : 'text-muted-foreground'
        )}
      >
        {label}
        <Icon className="size-3.5" />
      </button>
      {children}
    </div>
  )
}

/** A cell with a reset icon inside its top-right corner once it's been edited. */
function Resettable({ modified, onReset, label, children, className }) {
  return (
    <div className={cn('relative w-fit', className)}>
      {children}
      {modified && (
        <button
          type="button"
          aria-label={`Reset ${label}`}
          title="Reset"
          tabIndex={-1}
          onClick={onReset}
          className="absolute right-1 top-1 flex size-4 cursor-pointer items-center justify-center rounded-sm text-white/85 transition-colors hover:text-white"
        >
          <RotateCcw className="size-3" strokeWidth={2.5} />
        </button>
      )}
    </div>
  )
}

export default function FinalExamTable() {
  const user = useCurrentUser()
  const changeUserData = useStore((s) => s.changeUserData)
  const hideColors = user?.hideColors ?? false
  const roundHac = !!user?.roundLikeHac
  const animate = user?.animationsEnabled !== false
  const { neededColor, termColor, roundedColor, pillColor } = finalExamColors(hideColors)

  const { classes, byTerm, loadingTerms, initialLoading, semesters, semester, setSemesterId } = useFinalExamData()

  // { `${course}|${semester}`: row }, saved on the account so a reload keeps every edit.
  const [rowsBy, setRowsBy] = React.useState(() => migrateRows(user?.finalExamTableRows))
  React.useEffect(() => {
    changeUserData('finalExamTableRows', rowsBy)
  }, [rowsBy, changeUserData])
  const [focused, setFocused] = React.useState(null) // `${course}|${field}`
  // Focusing a calculated box shows its answer, selected, without locking it
  // in: only typing turns it into your own value.
  const [draft, setDraft] = React.useState(null) // { cell, value }
  const [weightInput, setWeightInput] = React.useState(String(user?.finalExamWeight ?? 15))
  const [sort, setSort] = React.useState({ key: 'name', dir: 'asc' })
  // While you're working in the table the row order holds still, so a row
  // doesn't jump away mid-edit. It re-sorts once focus leaves the table.
  const [frozenOrder, setFrozenOrder] = React.useState(null)

  const weight = parseFloat(weightInput)
  const weightValid = Number.isFinite(weight) && weight >= 0 && weight < 100
  const setWeight = (v) => {
    if (v !== '' && !/^\d{0,2}(\.\d{0,2})?$/.test(v)) return
    setWeightInput(v)
    const n = parseFloat(v)
    if (Number.isFinite(n) && n >= 0 && n < 100) changeUserData('finalExamWeight', n)
  }

  const keyOf = (course) => `${course}|${semester.id}`
  const rowOf = (course) => rowsBy[keyOf(course)] ?? EMPTY_ROW
  const updateRow = (course, fn) =>
    setRowsBy((all) => ({ ...all, [keyOf(course)]: fn(all[keyOf(course)] ?? EMPTY_ROW) }))

  // ── Per-row math ──────────────────────────────────────────────────────────
  const compute = (course) => {
    const row = rowOf(course)
    const terms = semester.terms
    const fetched = (t) => {
      const n = parseGrade(byTerm[t]?.[course])
      return n === null ? '' : fmt(n, roundHac)
    }
    const rawTerm = (t) => (row.overrides[t] !== undefined ? row.overrides[t] : fetched(t))
    const isLoading = (t) =>
      !!loadingTerms[t] || (initialLoading && !fetched(t) && row.overrides[t] === undefined)
    const termNums = terms.map((t) => parseGrade(rawTerm(t)))
    const emptyIdx = terms.map((_, i) => (termNums[i] === null ? i : -1)).filter((i) => i >= 0)
    const waiting = terms.some((t, i) => termNums[i] === null && isLoading(t))

    const goal = parseGrade(row.target)
    const finalBlank = !row.exempt && parseGrade(row.final) === null
    let auto
    if (emptyIdx.length) auto = emptyIdx[0]
    else if (goal === null) auto = 'target'
    else if (finalBlank) auto = 'final'
    else auto = terms.length - 1

    const result =
      emptyIdx.length > 1 || waiting
        ? null
        : solve({
            terms: termNums,
            final: auto === 'final' ? null : parseGrade(row.final),
            target: auto === 'target' ? null : goal,
            weight,
            exempt: row.exempt,
            unknown: auto,
            round: roundHac,
          })
    const answer = fmt(result, roundHac)
    const finalShown = row.exempt ? '' : auto === 'final' ? answer : row.final
    const avgShown = auto === 'target' ? answer : row.target
    return { row, terms, rawTerm, isLoading, auto, goal, answer, finalShown, avgShown }
  }

  // ── Field handlers ────────────────────────────────────────────────────────
  const cellId = (course, field) => `${course}|${field}`
  const focusCell = (course, field, isAuto, answer) => {
    finalEditedRef.current = false
    setFocused(cellId(course, field))
    setDraft(isAuto && answer ? { cell: cellId(course, field), value: answer } : null)
  }
  const blurCell = () => {
    setFocused(null)
    setDraft(null)
  }
  const draftFor = (course, field) => (draft?.cell === cellId(course, field) ? draft.value : null)

  // A typed final stays put. Clearing it mid-typing leaves a blank (not
  // exempting) final so you can keep typing; finishing with it cleared (blur
  // or Enter) makes the class exempt.
  const finalEditedRef = React.useRef(false)
  const changeFinal = (course, v) => {
    setDraft(null)
    finalEditedRef.current = true
    updateRow(course, (r) => ({ ...r, final: v, exempt: false }))
  }
  const blurFinal = (course) => {
    blurCell()
    if (!finalEditedRef.current) return
    finalEditedRef.current = false
    updateRow(course, (r) => (r.final === '' ? { ...r, exempt: true } : r))
  }

  // The goal average. Clearing it goes back to calculating the average.
  const changeTarget = (course, v) => {
    setDraft(null)
    updateRow(course, (r) => ({ ...r, target: v }))
  }

  // Typing over a term the goal was solving releases the goal: everything is
  // then known, so the average is calculated again.
  const changeTerm = (course, t, v, calc) => {
    setDraft(null)
    const solving = calc.goal !== null && calc.terms[calc.auto] === t
    updateRow(course, (r) => ({ ...r, overrides: { ...r.overrides, [t]: v }, target: solving ? '' : r.target }))
  }

  // ── Resets ──────────────────────────────────────────────────────────────
  const resetTerm = (course, t) =>
    updateRow(course, (r) => {
      const overrides = { ...r.overrides }
      delete overrides[t]
      return { ...r, overrides }
    })

  // A term can't be left blank: clearing one and leaving puts its real grade back.
  const blurTerm = (course, t) => {
    blurCell()
    if (rowOf(course).overrides[t] === '') resetTerm(course, t)
  }

  const resetFinal = (course) => updateRow(course, (r) => ({ ...r, final: '', exempt: true }))

  // "Not exempting": the blank final is then unknown, so a goal solves it.
  const stopExempting = (course) => updateRow(course, (r) => ({ ...r, final: '', exempt: false }))

  // ── Keyboard ──────────────────────────────────────────────────────────────
  // Enter moves down a row (Shift+Enter up) in the same column. Tab already
  // moves right: the badges and goal buttons are kept out of the tab order.
  const tbodyRef = React.useRef(null)
  const onCellKeyDown = (e) => {
    if (e.key !== 'Enter') return
    e.preventDefault()
    const { row, col } = e.currentTarget.dataset
    const step = e.shiftKey ? -1 : 1
    // Exempt finals are disabled, so skip past them to the next open box.
    for (let r = Number(row) + step; ; r += step) {
      const next = tbodyRef.current?.querySelector(`input[data-col="${col}"][data-row="${r}"]`)
      // Past the last row, Enter just finishes the edit.
      if (!next) return e.currentTarget.blur()
      if (!next.disabled) return next.focus()
    }
  }

  // ── Sorting ───────────────────────────────────────────────────────────────
  const onSort = (key) =>
    setSort((s) => (s.key === key ? { key, dir: s.dir === 'asc' ? 'desc' : 'asc' } : { key, dir: FIRST_DIR[key] }))

  const computed = Object.fromEntries(classes.map((c) => [c.course, compute(c.course)]))
  const sortedOrder = (() => {
    const order = classes.map((c, i) => ({ course: c.course, i }))
    const dir = sort.dir === 'asc' ? 1 : -1
    if (sort.key === 'name') return order.sort((a, b) => (a.i - b.i) * dir).map((o) => o.course)
    const val = (course) => parseGrade(sort.key === 'final' ? computed[course].finalShown : computed[course].avgShown)
    return order
      .sort((a, b) => {
        const va = val(a.course)
        const vb = val(b.course)
        // Blanks (exempt finals, unknown averages) always sink to the bottom.
        if (va === null || vb === null) return va === null && vb === null ? a.i - b.i : va === null ? 1 : -1
        return va === vb ? a.i - b.i : (va - vb) * dir
      })
      .map((o) => o.course)
  })()
  const known = new Set(classes.map((c) => c.course))
  const order = frozenOrder
    ? [...frozenOrder.filter((c) => known.has(c)), ...sortedOrder.filter((c) => !frozenOrder.includes(c))]
    : sortedOrder
  const byCourse = Object.fromEntries(classes.map((c) => [c.course, c]))

  const classesLoading = initialLoading && !classes.length
  const gap = <TableHead className="w-6 p-0" aria-hidden />
  const gapCell = <TableCell className="w-6 p-0" aria-hidden />

  return (
    <div className="flex flex-col gap-4 rounded-xl border bg-card p-6">
      {semesters.length > 1 && (
        <Tabs value={semester.id} onValueChange={setSemesterId} className="w-full">
          <TabsList className="w-full">
            {semesters.map((s) => (
              <TabsTrigger key={s.id} value={s.id}>
                {s.label}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
      )}

      <Table className="w-auto">
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            <TableHead className="min-w-[200px]">
              <SortHeader label="Class" sortKey="name" sort={sort} onSort={onSort} />
            </TableHead>
            {gap}
            {semester.terms.map((t) => (
              <TableHead key={t} className="px-1.5 text-center text-xs text-muted-foreground">
                {termLabel(t)}
              </TableHead>
            ))}
            {gap}
            <TableHead className="px-1.5">
              <SortHeader label="Final" sortKey="final" sort={sort} onSort={onSort} className="justify-center">
                <input
                  aria-label="Final exam weight"
                  inputMode="decimal"
                  value={weightInput}
                  onChange={(e) => setWeight(e.target.value.trim())}
                  className={cn(
                    'w-8 rounded border bg-transparent text-center text-xs tabular-nums outline-none focus-visible:ring-2 focus-visible:ring-ring/50',
                    !weightValid && 'border-destructive text-destructive'
                  )}
                />
                <span className="text-xs text-muted-foreground">%</span>
              </SortHeader>
            </TableHead>
            {gap}
            <TableHead className="px-1.5">
              <SortHeader label="Semester Avg" sortKey="avg" sort={sort} onSort={onSort} />
            </TableHead>
          </TableRow>
        </TableHeader>

        <TableBody
          ref={tbodyRef}
          onFocus={() => setFrozenOrder((f) => f ?? order)}
          onBlur={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget)) setFrozenOrder(null)
          }}
        >
          {classesLoading
            ? Array.from({ length: 6 }).map((_, i) => (
                <TableRow key={i} className="hover:bg-transparent">
                  <TableCell>
                    <Skeleton className="h-5 w-40" />
                  </TableCell>
                  {gapCell}
                  {semester.terms.map((t) => (
                    <TableCell key={t} className="px-1.5">
                      <Skeleton className="h-11 w-[96px] rounded-sm" />
                    </TableCell>
                  ))}
                  {gapCell}
                  <TableCell className="px-1.5">
                    <Skeleton className="h-11 w-[96px] rounded-sm" />
                  </TableCell>
                  {gapCell}
                  <TableCell className="px-1.5">
                    <Skeleton className="h-11 w-[96px] rounded-sm" />
                  </TableCell>
                </TableRow>
              ))
            : !order.length
              ? (
                  <TableRow className="hover:bg-transparent">
                    <TableCell colSpan={semester.terms.length + 6} className="py-8 text-center text-muted-foreground">
                      No classes to show.
                    </TableCell>
                  </TableRow>
                )
              : order.map((course, rowIdx) => {
                const c = byCourse[course]
                const calc = computed[course]
                const { row, auto, answer } = calc
                const isFocused = (field) => focused === cellId(course, field)
                const finalAuto = auto === 'final'
                const avgAuto = auto === 'target'
                const solvingTerm = typeof auto === 'number' && calc.goal !== null
                // While a box has focus it shows what you've typed (or the selected
                // answer you focused into), never a recalculated value, so you can
                // backspace it empty and keep typing.
                const shown = (field, isAuto, typed) =>
                  isFocused(field) ? (draftFor(course, field) ?? typed) : isAuto ? answer : typed
                const finalValue = shown('final', finalAuto, row.exempt ? '' : row.final)
                const avgValue = shown('target', avgAuto, row.target)
                const targetNum = parseGrade(row.target)
                // Blank finals draw their own placeholder over the box, except while
                // you're typing into one.
                const finalOverlay = !finalValue && (row.exempt || !isFocused('final'))
                const nav = (col) => ({ 'data-row': rowIdx, 'data-col': col, onKeyDown: onCellKeyDown })
                return (
                  <MotionRow
                    key={course}
                    layout={animate ? 'position' : false}
                    transition={{ type: 'spring', stiffness: 500, damping: 40 }}
                    className="hover:bg-transparent"
                  >
                    <TableCell className="max-w-[260px] truncate font-medium" title={c.name || c.course}>
                      {c.name || c.course}
                    </TableCell>
                    {gapCell}

                    {calc.terms.map((t, i) => {
                      const termAuto = auto === i
                      const value = shown(t, termAuto, calc.rawTerm(t))
                      return (
                        <TableCell key={t} className="px-1.5">
                          <Resettable
                            // A term the goal is solving carries the goal's reset.
                            modified={(termAuto && solvingTerm) || (!termAuto && row.overrides[t] !== undefined)}
                            onReset={() => (termAuto && solvingTerm ? changeTarget(course, '') : resetTerm(course, t))}
                            label={termLabel(t)}
                          >
                          <GradePillInput
                            aria-label={`${c.name || c.course} ${termLabel(t)}`}
                            {...nav(`term-${t}`)}
                            value={value}
                            loading={calc.isLoading(t)}
                            computed={termAuto}
                            placeholder="···"
                            color={termColor(value || (termAuto ? answer : ''), termAuto)}
                            onFocus={() => focusCell(course, t, termAuto, answer)}
                            onBlur={() => blurTerm(course, t)}
                            onChange={(v) => changeTerm(course, t, v, calc)}
                          />
                          </Resettable>
                        </TableCell>
                      )
                    })}
                    {gapCell}

                    <TableCell className="px-1.5">
                      <Resettable
                        modified={!row.exempt && !finalAuto && finalValue !== ''}
                        onReset={() => resetFinal(course)}
                        label="final exam"
                      >
                      <GradePillInput
                        aria-label={`${c.name || c.course} final exam`}
                        {...nav('final')}
                        value={finalValue}
                        computed={finalAuto}
                        // Exempt finals can't be typed into: "Not exempting" turns them back on.
                        disabled={row.exempt}
                        placeholder={finalOverlay ? '' : '···'}
                        className={cn(row.exempt && 'cursor-default')}
                        color={finalAuto ? neededColor(finalValue || answer) : pillColor(finalValue, false)}
                        onFocus={() => focusCell(course, 'final', finalAuto, answer)}
                        onBlur={() => blurFinal(course)}
                        onChange={(v) => changeFinal(course, v)}
                      />
                      {finalOverlay && (
                        // The placeholder and the exempt switch, stacked and centered in the box.
                        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-white/75">
                          {/* Same font and line box in both states, so the dots sit level with "Exempt". */}
                          <span className="h-5 text-base font-semibold leading-5">{row.exempt ? 'Exempt' : '···'}</span>
                          <button
                            type="button"
                            tabIndex={-1}
                            onClick={() => (row.exempt ? stopExempting(course) : resetFinal(course))}
                            className="pointer-events-auto cursor-pointer text-[10px] font-medium leading-none text-white/90 underline underline-offset-2 hover:text-white"
                          >
                            {row.exempt ? 'Not exempting' : 'Exempt'}
                          </button>
                        </div>
                      )}
                      </Resettable>
                    </TableCell>
                    {gapCell}

                    <TableCell className="px-1.5">
                      <div className="flex items-center gap-2">
                        {/* The lock replaces a reset badge here: unlocking clears the goal. */}
                        <div className="group/avg relative w-fit">
                        <GradePillInput
                          aria-label={`${c.name || c.course} semester average`}
                          {...nav('avg')}
                          value={avgValue}
                          computed={avgAuto}
                          color={roundedColor(avgValue || (avgAuto ? answer : ''))}
                          onFocus={() => focusCell(course, 'target', avgAuto, answer)}
                          onBlur={blurCell}
                          onChange={(v) => changeTarget(course, v)}
                        />
                        {/* Locked while it's a goal; click to unlock and calculate it
                            again. Unlocked, it shows on hover and locks the current value. */}
                        {(() => {
                          const locked = calc.goal !== null
                          const canLock = !locked && avgAuto && !!answer
                          if (!locked && !canLock) return null
                          const Icon = locked ? Lock : LockOpen
                          return (
                            <button
                              type="button"
                              tabIndex={-1}
                              aria-label={locked ? 'Unlock semester average' : 'Lock semester average'}
                              title={locked ? 'Unlock: calculate this instead' : 'Lock as goal'}
                              onClick={() => changeTarget(course, locked ? '' : answer)}
                              className={cn(
                                'absolute right-1 top-1 flex size-4 cursor-pointer items-center justify-center rounded-sm text-white/85 transition-opacity hover:text-white',
                                !locked && 'opacity-0 group-hover/avg:opacity-100'
                              )}
                            >
                              <Icon className="size-3" strokeWidth={2.5} />
                            </button>
                          )
                        })()}
                        </div>
                        <div className="flex gap-1">
                          {LETTER_TARGETS.map((l) => {
                            const color = gradeAndColor(l.color, null, hideColors).bgColor
                            const picked = !avgAuto && targetNum === l.target
                            return (
                              <button
                                key={l.letter}
                                type="button"
                                tabIndex={-1}
                                onClick={() => changeTarget(course, String(l.target))}
                                title={`Goal: ${l.target}`}
                                className="flex size-7 items-center justify-center rounded-sm border-2 text-sm font-bold text-white transition-colors hover:brightness-95"
                                style={{
                                  backgroundColor: color,
                                  borderColor: picked ? `color-mix(in srgb, ${color} 55%, black)` : 'transparent',
                                }}
                              >
                                {l.letter}
                              </button>
                            )
                          })}
                        </div>
                      </div>
                    </TableCell>
                  </MotionRow>
                )
              })}
        </TableBody>
      </Table>
    </div>
  )
}
