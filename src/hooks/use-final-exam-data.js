import React from 'react'
import { CLASSES_ENDPOINT } from '@/lib/constants'
import { getClasses } from '@/lib/grades-api'
import { getLatestGradesLoad, getInitialTerm, getTermList, getTermTree } from '@/lib/grades-store'
import { flatForest, pathToLabel } from '@/lib/term-tree'
import { useStore } from '@/lib/store'
import { buildSemesters, isAllInOne, mergeClassAverages, semesterFor } from '@/lib/final-exam-math'

// Shown before any grade data exists, so the calculator still works by hand.
export const MANUAL_SEMESTER = { id: 'MANUAL', label: 'Semester', terms: ['1', '2'] }

/** Every label in a term forest, roots included. */
function allLabels(forest) {
  const out = []
  const walk = (nodes) => nodes.forEach((n) => { out.push(n.label); walk(n.children || []) })
  walk(forest || [])
  return out
}

/** Saved grades, so the calculator fills in instantly before the live load. */
function readStored() {
  const initial = getInitialTerm()
  const storedList = getTermList()
  if (!initial || !storedList.length) return null
  const tree = getTermTree()
  const forest = tree?.length ? tree : flatForest(storedList)
  const path = pathToLabel(forest, initial)
  let byTerm = {}
  new Set([...storedList, ...allLabels(tree)]).forEach((label) => {
    const load = getLatestGradesLoad(label)
    if (load) byTerm = mergeClassAverages(byTerm, label, load.classes)
  })
  return {
    forest,
    termList: storedList,
    path: path.length ? path : [initial],
    byTerm,
    classes: getLatestGradesLoad(initial)?.classes || [],
  }
}

/**
 * Grade data shared by both Final Exam calculator layouts: the classes, every
 * term's averages per class, the semesters, and the picked semester. Saved
 * grades fill in first, then the live load and a quiet background fetch of the
 * picked semester's other terms refresh them.
 */
export function useFinalExamData() {
  const [stored] = React.useState(readStored)
  const [forest, setForest] = React.useState(stored?.forest ?? [])
  const [termList, setTermList] = React.useState(stored?.termList ?? [])
  const [currentPath, setCurrentPath] = React.useState(stored?.path ?? [])
  const [classes, setClasses] = React.useState(stored?.classes ?? [])
  const [byTerm, setByTerm] = React.useState(stored?.byTerm ?? {}) // { term: { course: average } }
  const [liveTerms, setLiveTerms] = React.useState(() => new Set())
  const [loadingTerms, setLoadingTerms] = React.useState({})
  const [initialLoading, setInitialLoading] = React.useState(true)
  const [allInOne, setAllInOne] = React.useState(false)
  const [semesterId, setSemesterId] = React.useState(null)
  const attemptedRef = React.useRef(new Set())
  const mountedRef = React.useRef(true)
  React.useEffect(() => {
    mountedRef.current = true
    return () => { mountedRef.current = false }
  }, [])

  const applyMeta = React.useCallback((tree, list, term) => {
    const f = tree?.length ? tree : flatForest(list)
    setForest(f)
    setTermList(list || [])
    const path = pathToLabel(f, term)
    setCurrentPath(path.length ? path : [term])
  }, [])

  // The live load refreshes whatever the saved grades filled in.
  React.useEffect(() => {
    let cancelled = false
    ;(async () => {
      try {
        for await (const chunk of getClasses()) {
          if (cancelled) return
          if (chunk.success !== true) continue
          applyMeta(chunk.termTree, chunk.termList, chunk.term)
          setClasses(chunk.classes || [])
          setByTerm((prev) => mergeClassAverages(prev, chunk.term, chunk.classes))
          const whole = !!chunk.hasSubterms || isAllInOne(chunk.classes)
          setAllInOne(whole)
          setLiveTerms((prev) => {
            const next = new Set(prev)
            next.add(chunk.term)
            if (whole) Object.keys(chunk.classes?.[0]?.averages || {}).forEach((t) => next.add(t))
            return next
          })
        }
      } catch (err) {
        console.error('Final exam calculator: initial load failed', err)
      } finally {
        if (!cancelled) setInitialLoading(false)
      }
    })()

    return () => { cancelled = true }
  }, [applyMeta])

  const semesters = React.useMemo(() => buildSemesters(forest, termList), [forest, termList])
  const semester = React.useMemo(() => {
    if (!semesters.length) return MANUAL_SEMESTER
    return semesters.find((s) => s.id === semesterId) ?? semesterFor(semesters, currentPath)
  }, [semesters, semesterId, currentPath])

  // Load one term's grades. All-in-one portals return every term from a single
  // request, so for them this reloads everything. `fresh` skips the cache.
  const fetchTerm = React.useCallback(async (term, fresh = false) => {
    if (fresh) useStore.getState().invalidateCache(CLASSES_ENDPOINT)
    setLoadingTerms((p) => ({ ...p, [term]: true }))
    try {
      for await (const chunk of getClasses(allInOne ? undefined : term)) {
        if (!mountedRef.current) return
        if (chunk.success !== true) continue
        setByTerm((prev) => mergeClassAverages(prev, allInOne ? chunk.term : term, chunk.classes))
        setLiveTerms((prev) => new Set(prev).add(term))
      }
    } catch (err) {
      console.error(`Final exam calculator: failed to load term ${term}`, err)
    } finally {
      if (mountedRef.current) setLoadingTerms((p) => ({ ...p, [term]: false }))
    }
  }, [allInOne])

  // Quietly fetch the semester's other terms in the background. All-in-one
  // portals already sent every term, so there's nothing to fetch for them.
  React.useEffect(() => {
    if (initialLoading || allInOne || semester.id === MANUAL_SEMESTER.id) return
    const todo = semester.terms.filter((t) => !liveTerms.has(t) && !attemptedRef.current.has(t))
    if (!todo.length) return
    todo.forEach((t) => attemptedRef.current.add(t))
    // Not cancelled when deps change: each finished term updates `liveTerms`,
    // which re-runs this effect, and that must not abandon the rest of the queue.
    ;(async () => {
      for (const term of todo) await fetchTerm(term)
    })()
  }, [initialLoading, allInOne, semester, liveTerms, fetchTerm])

  return {
    classes,
    byTerm,
    currentPath,
    loadingTerms,
    initialLoading,
    semesters,
    semester,
    setSemesterId,
    fetchTerm,
  }
}
