import React from 'react'
import { ArrowRight, Calculator, Plus, RefreshCw, X } from 'lucide-react'
import { useCurrentUser, useStore } from '@/lib/store'
import { MANUAL_SEMESTER, useFinalExamData } from '@/hooks/use-final-exam-data'
import { gradeAndColor } from '@/components/custom/grades-item'
import { GradePillInput } from '@/components/custom/grade-pill-input'
import { Skeleton } from '@/components/ui/skeleton'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Switch } from '@/components/ui/switch'
import { Toggle } from '@/components/ui/toggle'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip'
import { Label } from '@/components/ui/label'
import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from '@/components/ui/resizable'
import { cn } from '@/lib/utils'
import { finalExamColors } from '@/lib/final-exam-colors'
import { LETTER_TARGETS, fmt, parseGrade, solve, termLabel } from '@/lib/final-exam-math'

export default function FinalExamModern() {
  const user = useCurrentUser()
  const changeUserData = useStore((s) => s.changeUserData)
  const hideColors = user?.hideColors ?? false
  const roundHac = !!user?.roundLikeHac

  // ── Grade data ────────────────────────────────────────────────────────────
  const {
    classes,
    byTerm,
    currentPath,
    loadingTerms,
    initialLoading,
    semesters,
    semester,
    setSemesterId,
    fetchTerm,
  } = useFinalExamData()

  // ── Calculator inputs ─────────────────────────────────────────────────────
  const [pickedCourse, setCourse] = React.useState('')
  // Edits and left-out terms are kept per class + semester, so switching class
  // shows that class's real grades and switching back restores your edits.
  const [excludedBy, setExcludedBy] = React.useState({}) // { ctx: [term] }
  const [overridesBy, setOverridesBy] = React.useState({}) // { ctx: { term: typed value } }
  const [finalInput, setFinalInput] = React.useState('')
  const [targetInput, setTargetInput] = React.useState('')
  const [lastTouched, setLastTouched] = React.useState('final') // 'final' | 'target'
  const [exempt, setExempt] = React.useState(false)
  const [focused, setFocused] = React.useState(null)
  const [weightInput, setWeightInput] = React.useState(String(user?.finalExamWeight ?? 15))

  // The picked class, or the first one until the user picks (or if it vanished).
  const course = classes.some((c) => c.course === pickedCourse) ? pickedCourse : (classes[0]?.course ?? '')

  const ctxKey = `${course}|${semester.id}`
  const overrides = overridesBy[ctxKey] ?? {}
  const excluded = new Set(excludedBy[ctxKey] ?? [])
  const setOverrides = (fn) => setOverridesBy((all) => ({ ...all, [ctxKey]: fn(all[ctxKey] ?? {}) }))

  // ── Derived values ────────────────────────────────────────────────────────
  const weight = parseFloat(weightInput)
  const fetchedRaw = (t) => {
    const n = parseGrade(byTerm[t]?.[course])
    return n === null ? '' : fmt(n, roundHac)
  }
  const rawTerm = (t) => (overrides[t] !== undefined ? overrides[t] : fetchedRaw(t))
  const isLoading = (t) => !!loadingTerms[t] || (initialLoading && !fetchedRaw(t) && overrides[t] === undefined)

  const activeTerms = semester.terms.filter((t) => !excluded.has(t))
  const termNums = activeTerms.map((t) => parseGrade(rawTerm(t)))
  const emptyIdx = activeTerms.map((t, i) => (termNums[i] === null ? i : -1)).filter((i) => i >= 0)
  const waitingOn = activeTerms.filter((t, i) => termNums[i] === null && isLoading(t))

  let auto
  if (emptyIdx.length) auto = emptyIdx[0]
  else if (exempt) auto = 'target'
  else auto = lastTouched === 'target' ? 'final' : 'target'

  const finalNum = parseGrade(finalInput)
  const targetNum = parseGrade(targetInput)
  const solveFor = (unknown, target = targetNum) =>
    emptyIdx.length > 1 || waitingOn.length
      ? null
      : solve({
          terms: termNums,
          final: unknown === 'final' ? null : finalNum,
          target: unknown === 'target' ? null : target,
          weight,
          exempt,
          unknown,
          round: roundHac,
        })
  const result = solveFor(auto)

  const weightValid = Number.isFinite(weight) && weight >= 0 && weight < 100

  const { neededColor, termColor, roundedColor, pillColor } = finalExamColors(hideColors)

  // ── Field handlers ────────────────────────────────────────────────────────
  const focusAuto = (field) => {
    setFocused(field)
    // Typing over a calculated value starts from blank, with the answer left
    // behind as the placeholder.
    if (field === 'final' && auto === 'final') setFinalInput('')
    if (field === 'target' && auto === 'target') setTargetInput('')
  }

  const setWeight = (v) => {
    if (v !== '' && !/^\d{0,2}(\.\d{0,2})?$/.test(v)) return
    setWeightInput(v)
    const n = parseFloat(v)
    if (Number.isFinite(n) && n >= 0 && n < 100) changeUserData('finalExamWeight', n)
  }

  // "Calculate This": make `field` ('final' | 'target' | a term) the one being
  // solved. Every value on screen is locked in first (including the current
  // answer), so exactly one field ends up blank.
  const calculateThis = (field) => {
    const autoTermKey = typeof auto === 'number' ? activeTerms[auto] : null
    const answer = fmt(result, roundHac)
    const shownFinal = auto === 'final' ? answer : finalInput
    const shownTarget = auto === 'target' ? answer : targetInput
    setOverrides((p) => {
      const next = { ...p }
      if (autoTermKey && autoTermKey !== field) {
        if (answer) next[autoTermKey] = answer
        else delete next[autoTermKey]
      }
      if (field !== 'final' && field !== 'target') next[field] = ''
      return next
    })
    setFinalInput(field === 'final' ? '' : shownFinal)
    setTargetInput(field === 'target' ? '' : shownTarget)
    if (field === 'final') setLastTouched('target')
    if (field === 'target') setLastTouched('final')
  }

  const iconButton = (label, onClick, icon, disabled = false) => (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          aria-label={label}
          disabled={disabled}
          onClick={onClick}
          className="flex size-4 items-center justify-center rounded-sm text-muted-foreground transition-colors hover:text-foreground disabled:opacity-50"
        >
          {icon}
        </button>
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  )

  // Refetch: drop any edit so the fresh grade shows, then reload the term.
  const refetchTerm = (t) => {
    setOverrides((p) => {
      const rest = { ...p }
      delete rest[t]
      return rest
    })
    fetchTerm(t, true)
  }

  // Turning a field's calculator off hands the job back to the semester
  // average (or, if that was the one, to the final).
  const stopCalculating = (field) => {
    if (field !== 'target') calculateThis('target')
    else if (!exempt) calculateThis('final')
  }

  const calcButton = (field, active) => (
    <Tooltip>
      <TooltipTrigger asChild>
        <Toggle
          variant="outline"
          size="sm"
          aria-label="Calculate This"
          pressed={active}
          onPressedChange={(on) => (on ? calculateThis(field) : stopCalculating(field))}
          className={cn(
            'absolute inset-y-0 left-full my-auto ml-1.5 size-7 min-w-7 p-0',
            active ? 'text-primary' : 'text-muted-foreground'
          )}
        >
          <Calculator className="size-3.5" />
        </Toggle>
      </TooltipTrigger>
      <TooltipContent>Calculate This</TooltipContent>
    </Tooltip>
  )

  // Picking a goal makes the final the answer (or, when exempting, the last
  // term), so the goal always lands in the semester average.
  const pickTarget = (target) => {
    calculateThis(exempt ? activeTerms[activeTerms.length - 1] : 'final')
    setTargetInput(String(target))
  }

  const toggleTerm = (t) =>
    setExcludedBy((all) => {
      const next = new Set(all[ctxKey] ?? [])
      if (next.has(t)) next.delete(t)
      else if (semester.terms.length - next.size > 1) next.add(t)
      return { ...all, [ctxKey]: [...next] }
    })

  // ── Rendering helpers ─────────────────────────────────────────────────────
  const displayFinal = auto === 'final' && focused !== 'final' ? fmt(result, roundHac) : finalInput
  const displayTarget = auto === 'target' && focused !== 'target' ? fmt(result, roundHac) : targetInput


  const classesLoading = initialLoading && !classes.length

  // Mean of the terms shown, for the "→ average" pill after them.
  const shownTermNums = activeTerms.map((t, i) => (i === auto ? parseGrade(fmt(result, roundHac)) : termNums[i]))
  const termsMean = shownTermNums.every((v) => v !== null) && shownTermNums.length
    ? shownTermNums.reduce((a, b) => a + (roundHac ? Math.round(b) : b), 0) / shownTermNums.length
    : null

  const panelHeader = (title) => (
    <div className="flex items-center justify-between border-b px-4 py-2">
      <div className="flex-1 py-1 text-center text-sm font-medium text-muted-foreground">{title}</div>
    </div>
  )

  return (
    <TooltipProvider>
    <ResizablePanelGroup direction="horizontal" className="space-x-2">
      {/* Left: the class and its term grades */}
      <ResizablePanel className="flex min-w-[360px] flex-col rounded-xl border bg-card">
        {panelHeader('Grades')}

        <div className="flex flex-1 flex-col gap-6 overflow-y-auto p-6">
          {/* Class picker: each chip carries its current average */}
          {(classesLoading || classes.length > 0) && (
            <div className="flex flex-wrap gap-2">
              {classesLoading
                ? Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-10 w-36 rounded-lg" />)
                : classes.map((c) => {
                    const avg = byTerm[currentPath.at(-1)]?.[c.course] ?? c.average
                    const { grade, bgColor } = gradeAndColor(avg, null, hideColors)
                    const selected = c.course === course
                    return (
                      <button
                        key={c.course}
                        type="button"
                        onClick={() => setCourse(c.course)}
                        className={cn(
                          'flex items-center gap-2 rounded-lg border py-1.5 pl-3 pr-1.5 text-sm font-medium transition-colors hover:bg-accent',
                          selected ? 'border-primary' : 'border-border'
                        )}
                      >
                        <span className="max-w-[180px] truncate">{c.name || c.course}</span>
                        <span
                          className="rounded-sm px-1.5 py-0.5 text-xs font-semibold tabular-nums text-white"
                          style={{ backgroundColor: bgColor }}
                        >
                          {grade}
                        </span>
                      </button>
                    )
                  })}
            </div>
          )}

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

          {/* Term pills, then their average */}
          <div className="flex flex-wrap items-end justify-center gap-x-12 gap-y-4">
            {semester.terms.map((t) => {
              const off = excluded.has(t)
              const idx = activeTerms.indexOf(t)
              const isAuto = !off && idx === auto
              const value = isAuto && focused !== t ? fmt(result, roundHac) : rawTerm(t)
              return (
                <div key={t} className="flex flex-col items-center gap-1.5">
                  <div className="flex h-5 items-center gap-1.5 text-xs font-medium">
                    {iconButton(
                      off ? 'Include this term' : 'Leave this term out',
                      () => toggleTerm(t),
                      off ? <Plus className="size-3.5" /> : <X className="size-3.5" />,
                      !off && activeTerms.length <= 1
                    )}
                    <span
                      className={cn(
                        isAuto ? 'text-primary' : 'text-muted-foreground',
                        off && 'line-through opacity-40'
                      )}
                    >
                      {termLabel(t)}
                    </span>
                    {semester.id !== MANUAL_SEMESTER.id &&
                      iconButton(
                        'Refetch this term',
                        () => refetchTerm(t),
                        <RefreshCw className={cn('size-3', loadingTerms[t] && 'animate-spin')} />,
                        off || !!loadingTerms[t]
                      )}
                  </div>
                  <div className={cn('relative', off && 'opacity-40')}>
                    <GradePillInput
                      aria-label={termLabel(t)}
                      value={value}
                      disabled={off}
                      loading={isLoading(t)}
                      computed={isAuto}
                      placeholder={isAuto && focused === t ? fmt(result, roundHac) || '···' : '···'}
                      color={termColor(value || (isAuto ? fmt(result, roundHac) : ''), isAuto)}
                      onFocus={() => setFocused(t)}
                      onBlur={() => setFocused(null)}
                      onChange={(v) => setOverrides((p) => ({ ...p, [t]: v }))}
                    />
                    {!off && calcButton(t, isAuto)}
                  </div>
                </div>
              )
            })}

            <div
              className={cn(
                'flex h-11 items-center',
                !excluded.has(semester.terms[semester.terms.length - 1]) && 'ml-[34px]'
              )}
            >
              <ArrowRight className="size-5 text-muted-foreground" />
            </div>

            <div className="flex flex-col items-center gap-1.5">
              <div className="flex h-5 items-center text-xs font-medium text-muted-foreground">Average</div>
              <span
                className="flex h-11 w-[96px] items-center justify-center rounded-sm border-2 border-transparent text-[1.4rem] font-semibold tracking-wide text-white tabular-nums transition-[background-color] duration-300"
                style={{ backgroundColor: gradeAndColor(fmt(termsMean, roundHac), null, hideColors).bgColor }}
              >
                {fmt(termsMean, roundHac) || '···'}
              </span>
            </div>
          </div>
        </div>
      </ResizablePanel>

      <ResizableHandle className="bg-border hover:bg-accent/50" />

      {/* Right: exempt, the final, the semester average */}
      <ResizablePanel className="flex min-w-[360px] flex-col rounded-xl border bg-card">
        {panelHeader('Calculate')}

        <div className="flex flex-1 flex-col items-center gap-8 overflow-y-auto p-6">
          <div className="flex items-center gap-2 self-start">
            <Switch id="exempting" checked={exempt} onCheckedChange={setExempt} />
            <Label htmlFor="exempting" className="cursor-pointer font-medium">
              Exempting
            </Label>
          </div>

          {!exempt && (
            <div className="flex flex-col items-center gap-1.5">
              <div className="flex h-5 items-center gap-1 text-xs font-medium text-muted-foreground">
                <span className={cn(auto === 'final' && 'text-primary')}>Final</span>
                <input
                  aria-label="Final exam weight"
                  inputMode="decimal"
                  value={weightInput}
                  onChange={(e) => setWeight(e.target.value.trim())}
                  className={cn(
                    'w-8 rounded border bg-transparent text-center tabular-nums outline-none focus-visible:ring-2 focus-visible:ring-ring/50',
                    !weightValid && 'border-destructive text-destructive'
                  )}
                />
                <span>% weight</span>
              </div>
              <div className="relative">
                <GradePillInput
                  aria-label="Final exam grade"
                  value={displayFinal}
                  computed={auto === 'final'}
                  placeholder={auto === 'final' && focused === 'final' ? fmt(result, roundHac) || '···' : '···'}
                  color={
                    auto === 'final'
                      ? neededColor(displayFinal || fmt(result, roundHac))
                      : pillColor(displayFinal, false)
                  }
                  onFocus={() => focusAuto('final')}
                  onBlur={() => setFocused(null)}
                  onChange={(v) => {
                    setFinalInput(v)
                    setLastTouched('final')
                  }}
                />
                {calcButton('final', auto === 'final')}
              </div>
            </div>
          )}

          {/* Semester average, with A/B/C goal shortcuts */}
          <div className="flex flex-col items-center gap-2">
            <div className="flex h-7 items-center gap-2">
              <span className={cn('text-sm font-medium', auto === 'target' ? 'text-primary' : 'text-muted-foreground')}>
                Semester Average
              </span>
              {LETTER_TARGETS.map((l) => {
                const color = gradeAndColor(l.color, null, hideColors).bgColor
                return (
                  <button
                    key={l.letter}
                    type="button"
                    onClick={() => pickTarget(l.target)}
                    title={`Goal: ${l.target}`}
                    className="flex size-7 items-center justify-center rounded-sm border-2 text-sm font-bold text-white transition-colors hover:brightness-95"
                    style={{
                      backgroundColor: color,
                      borderColor:
                        auto !== 'target' && targetNum === l.target
                          ? `color-mix(in srgb, ${color} 55%, black)`
                          : 'transparent',
                    }}
                  >
                    {l.letter}
                  </button>
                )
              })}
            </div>
            <div className="relative">
              <GradePillInput
                size="lg"
                aria-label="Semester average"
                value={displayTarget}
                computed={auto === 'target'}
                placeholder={auto === 'target' && focused === 'target' ? fmt(result, roundHac) || '···' : '···'}
                color={roundedColor(displayTarget || (auto === 'target' ? fmt(result, roundHac) : ''))}
                onFocus={() => focusAuto('target')}
                onBlur={() => setFocused(null)}
                onChange={(v) => {
                  setTargetInput(v)
                  setLastTouched('target')
                }}
              />
              {calcButton('target', auto === 'target')}
            </div>
          </div>
        </div>
      </ResizablePanel>
    </ResizablePanelGroup>
    </TooltipProvider>
  )
}
