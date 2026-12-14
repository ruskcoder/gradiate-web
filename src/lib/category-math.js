// How category grades combine into a class average, shared by What-If, Impacts,
// goals and the missing-work tracker so they can't disagree with each other.

const graded = (cat) => parseFloat(cat?.maximumPoints) > 0

/**
 * A category's weight among its siblings. A category the portal gives no weight
 * counts as 1. A weight of exactly 0 next to weighted categories is deliberate
 * (an ungraded "Practice" group), so it counts for nothing.
 */
export function weightOf(cat, categories) {
  const weight = parseFloat(cat?.categoryWeight)
  if (weight > 0) return weight
  const othersWeighted = Object.values(categories || {}).some((c) => parseFloat(c?.categoryWeight) > 0)
  return weight === 0 && othersWeighted ? 0 : 1
}

/**
 * The class average from its categories, or null when nothing is graded.
 * `pointwise` classes (Canvas courses without group weights) have no weights to
 * apply: the average is all points earned over all points possible.
 */
export function combineCategories(categories, averageType) {
  const cats = Object.values(categories || {}).filter(graded)
  let sum = 0
  let total = 0
  for (const cat of cats) {
    if (averageType === 'pointwise') {
      sum += (parseFloat(cat.studentsPoints) || 0) * 100
      total += parseFloat(cat.maximumPoints)
    } else {
      const weight = weightOf(cat, categories)
      sum += (parseFloat(cat.percent) || 0) * weight
      total += weight
    }
  }
  return total > 0 ? sum / total : null
}

/**
 * The percentage needed on one new assignment (100 points × `weight`) in
 * `category` for the class to reach `target`, or null when it can't be reached
 * that way. Only categories that feed the average count toward it; the target
 * category always does, since the new assignment is what gives it points.
 */
export function scoreNeeded(categories, category, target, weight = 1, averageType) {
  const cat = categories?.[category]
  if (!cat) return null
  const added = 100 * weight
  const points = parseFloat(cat.studentsPoints) || 0
  const possible = parseFloat(cat.maximumPoints) || 0

  let needed
  if (averageType === 'pointwise') {
    const cats = Object.values(categories)
    const allPoints = cats.reduce((sum, c) => sum + (parseFloat(c.studentsPoints) || 0), 0)
    const allPossible = cats.reduce((sum, c) => sum + (parseFloat(c.maximumPoints) || 0), 0)
    needed = ((target / 100) * (allPossible + added) - allPoints) / weight
  } else {
    const own = weightOf(cat, categories)
    let total = own
    let others = 0
    for (const [name, c] of Object.entries(categories)) {
      if (name === category || !graded(c)) continue
      const w = weightOf(c, categories)
      total += w
      others += (parseFloat(c.percent) || 0) * w
    }
    if (!(own > 0)) return null
    const categoryPercent = (target * total - others) / own
    needed = ((categoryPercent / 100) * (possible + added) - points) / weight
  }
  return Number.isFinite(needed) ? needed : null
}
