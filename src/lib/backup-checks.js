// What each section of a backup file has to look like. A backup is untrusted
// input (hand-edited, truncated, from someone else), and every value here goes
// straight into the persisted account: one wrong shape, such as `todos` that
// isn't a list, would crash the app on every start until its data was cleared.

import { safeHttpUrl } from './safe-url'

/** True for a plain object — `typeof null` is also 'object', and an array isn't one. */
export function isPlainObject(v) {
  return !!v && typeof v === 'object' && !Array.isArray(v)
}

const str = (v) => typeof v === 'string'
const num = (v) => typeof v === 'number' && Number.isFinite(v)
const bool = (v) => typeof v === 'boolean'
const scalar = (v) => str(v) || num(v)
const maybe = (check) => (v) => v === null || v === undefined || check(v)
const oneOf = (...values) => (v) => values.includes(v)
const listOf = (check) => (v) => Array.isArray(v) && v.every(check)
const recordOf = (check) => (v) => isPlainObject(v) && Object.values(v).every(check)
const shape = (fields) => (v) => isPlainObject(v) && Object.entries(fields).every(([k, check]) => check(v[k]))

const CHECKS = {
  colorTheme: str,
  theme: oneOf('light', 'dark'),
  gradesView: oneOf('card', 'list'),
  uiStyle: oneOf('classic', 'glass'),
  wallpaperPreset: str,
  wallpaperDim: num,
  numberDisplay: oneOf('decimal', 'rounded', 'letter', 'letter+'),
  defaultPage: str,
  matchThemeWithLogo: bool,
  showPageTitles: bool,
  hideColors: bool,
  roundLikeHac: bool,
  animationsEnabled: bool,
  autoTodoFromMissing: bool,
  changeAlerts: bool,
  finalExamTableMode: bool,
  finalExamWeight: num,
  finalExamTableRows: recordOf(shape({ overrides: maybe(recordOf(scalar)), final: maybe(scalar), target: maybe(scalar) })),
  gpaScale: str,
  customGpaScale: maybe(shape({ labels: recordOf(str), classes: recordOf(recordOf(num)) })),
  gpaExcludedClasses: listOf(str),
  dashboardLayout: shape({ order: listOf(str), hidden: listOf(str) }),
  countdowns: listOf(shape({ id: str, name: str, date: str })),
  advisory: maybe(recordOf(maybe(scalar))),
  bellSchedules: listOf(shape({
    name: str,
    periods: listOf(shape({ name: maybe(scalar), startTime: maybe(str), endTime: maybe(str) })),
  })),
  activeBellSchedule: str,
  courseTypesByCourseName: recordOf(str),
  deletedTranscriptCourses: listOf(str),
  customCourses: listOf(shape({ courseName: str, grade: maybe(scalar), type: maybe(str) })),
  rankDataPoints: listOf(shape({ gpa: maybe(num), rank: maybe(num) })),
  todos: listOf(shape({
    id: str, title: str, dueDate: maybe(str), notes: maybe(str), source: maybe(str), classKey: maybe(str),
  })),
  shortcuts: listOf(shape({ id: str, title: str, url: (v) => !!safeHttpUrl(v), image: maybe(str) })),
  goals: recordOf(num),
  classNotes: recordOf(str),
  alertSettings: shape({ browserNotifications: bool, autoRefreshMinutes: num }),
}

/** Whether `value` can safely be stored as the account's `key`. */
export const isValidSection = (key, value) => !!CHECKS[key]?.(value)

const isTermNode = (n) => isPlainObject(n) && str(n.label) && (n.children === undefined || listOf(isTermNode)(n.children))

/** A stored grade snapshot the grade, history and timeline pages can render. */
export const isSnapshot = (e) =>
  isPlainObject(e) &&
  num(e.loadedAt) &&
  maybe(scalar)(e.average) &&
  maybe(recordOf(isPlainObject))(e.categories) &&
  maybe(listOf(shape({ name: maybe(scalar), category: maybe(str), badges: maybe(listOf(str)) })))(e.scores) &&
  maybe(isPlainObject)(e.groups)

/**
 * The term list a restored grades store should use. The four fields describe one
 * another, so they come together: the account's own if it has any, else the backup's.
 */
export function pickTerms(cur, incoming) {
  if (cur?.termList?.length) {
    return {
      initialTerm: cur.initialTerm || '',
      termList: cur.termList,
      termTree: cur.termTree || [],
      currentTerms: cur.currentTerms || [],
      hasSubterms: !!cur.hasSubterms,
    }
  }
  return {
    initialTerm: str(incoming.initialTerm) ? incoming.initialTerm : '',
    termList: listOf(str)(incoming.termList) ? incoming.termList : [],
    termTree: listOf(isTermNode)(incoming.termTree) ? incoming.termTree : [],
    currentTerms: listOf(str)(incoming.currentTerms) ? incoming.currentTerms : [],
    hasSubterms: incoming.hasSubterms === true,
  }
}
