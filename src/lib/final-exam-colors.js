import { gradeAndColor } from '@/components/custom/grades-item'
import { parseGrade } from '@/lib/final-exam-math'

const RED = '#ef4444'
const GREEN = '#22c55e'
const BLUE = '#3b82f6'
const YELLOW = '#eab308'

/** Pill colors for the Final Exam calculator, shared by both layouts. */
export function finalExamColors(hideColors) {
  const pillColor = (value, isAuto) => {
    const n = parseGrade(value)
    if (isAuto && n !== null && !hideColors) {
      if (n > 100) return RED
      if (n < 0) return GREEN
    }
    return gradeAndColor(value, null, hideColors).bgColor
  }

  // A final exam grade you NEED reads the other way round: needing a 95 is
  // bad news (red), needing a 60 is easy (green).
  const neededColor = (value) => {
    const n = parseGrade(value)
    if (n === null || hideColors) return gradeAndColor(value, null, hideColors).bgColor
    if (n >= 90) return RED
    if (n >= 80) return YELLOW
    if (n >= 70) return BLUE
    return GREEN
  }

  // Terms allow a little extra credit: anything above 102 is out of reach (red).
  const termColor = (value, isAuto) => {
    const n = parseGrade(value)
    if (n !== null && n > 102 && !hideColors) return RED
    if (n !== null && n <= 102) return pillColor(String(Math.min(n, 100)), isAuto)
    return pillColor(value, isAuto)
  }

  // The semester average is colored by its rounded value: an 89.5 rounds up to
  // an A, so it shows green.
  const roundedColor = (value) => {
    const n = parseGrade(value)
    return pillColor(n === null ? value : String(Math.round(n)), false)
  }

  return { pillColor, neededColor, termColor, roundedColor }
}
