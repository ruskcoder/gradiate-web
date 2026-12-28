import React from "react"
import { numberDisplayFor } from '@/lib/grade-display'
import {
  Item,
  ItemActions,
  ItemContent,
  ItemTitle,
} from "@/components/ui/item"
import { ProgressCircle } from "@/components/ui/circular-progress"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"
import { useCurrentUser } from "@/lib/store"
import { formatGrade } from "@/lib/grade-display"

// Mirrors the mobile app's grade-category-color.ts — covers both the short
// ("major"/"minor"/"other") and the "<x> grade" category names schools return.
const CATEGORY_COLORS = {
  "major": "#a855f7",
  "application grade": "#a855f7",
  "minor": "#22c55e",
  "minor grade": "#22c55e",
  "other": "#eab308",
  "major grade": "#eab308",
}

export const categoryColor = (category) => {
  return CATEGORY_COLORS[String(category ?? '').toLowerCase()] ?? "#6b7280"
}

export function RingGradeStat({ grade, whatif = false, whatifGrade = null }) {
  const currentUser = useCurrentUser()
  const numberDisplay = numberDisplayFor(currentUser)
  const numeric = parseFloat(grade)
  // Pass a missing grade through as blank; NaN would print as "NaN".
  const displayGrade = formatGrade(Number.isFinite(numeric) ? numeric : grade, numberDisplay)
  return (
    <Item className="stat-card block w-fit" variant="outline">
      <ItemContent className="w-fit">
        <ProgressCircle
          className="w-40 h-40"
          value={Number.isFinite(numeric) ? numeric : 0}
          text={displayGrade}
          label={whatif ? "From": "Overall"}
          label2={ whatif && whatifGrade !== null && whatifGrade !== undefined ? formatGrade(parseFloat(whatifGrade), numberDisplay) : null }
          key="ring"
        />
      </ItemContent>
    </Item>
  )
}

export function CategoryGradeList({ children }) {
  const childArray = React.Children.toArray(children)
  const count = childArray.length
  const cols = Math.min(3, Math.max(1, Math.ceil(count / 2)))

  const maxGridWidth = cols * 300

  return (
    <div
      className="grid gap-4 flex-1"
      style={{
        display: "grid",
        gridTemplateColumns: `repeat(${cols}, minmax(150px, 1fr))`,
        gridAutoRows: "auto",
        gridTemplateRows: `repeat(2, auto)`,
        justifyItems: "stretch",
        gap: "1rem",
        width: "100%",
        maxWidth: `${maxGridWidth}px`,
      }}
    >
      {childArray}
    </div>
  )
}

export function CategoryGradeStat({ categoryData }) {
  const currentUser = useCurrentUser()
  const numberDisplay = numberDisplayFor(currentUser)
  const categoryName = categoryData.category || Object.keys(categoryData)[0]
  const data = typeof categoryData.category === 'string' ? categoryData : categoryData[categoryName]

  // '' is a category with nothing graded yet, which is not the same as 0%.
  const ungraded = data.percent === ''
  const percent = formatGrade(ungraded ? '' : parseFloat(data.percent || data.categoryPoints || 0), numberDisplay)

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Item className="stat-card tilt-item p-3 gap-2 max-w-[300px] min-w-[150px] cursor-pointer" variant="outline" style={{ '--bar-inset': '0.75rem' }}>
          <ItemContent className="gap-0">
            <ItemTitle>{categoryName}</ItemTitle>
            <ItemTitle className="text-2xl">{percent}</ItemTitle>
          </ItemContent>
          <ItemActions className="self-stretch">
            <div className="concentric-bar w-5 min-h-10" style={{ backgroundColor: categoryColor(categoryName) }}></div>
          </ItemActions>
        </Item>
      </PopoverTrigger>
      <PopoverContent className="w-72">
        <div className="grid gap-4">
          <div className="space-y-2">
            <h4 className="font-medium leading-none">{categoryName}</h4>
            <p className="text-sm text-muted-foreground">
              Detailed breakdown
            </p>
          </div>
          <div className="grid gap-2">
            <div className="grid grid-cols-2 items-center gap-4">
              <span className="text-sm font-medium">Percent:</span>
              <span className="text-sm">{ungraded ? percent : data.percent}</span>
            </div>
            {data.studentsPoints !== undefined && (
              <>
                <div className="grid grid-cols-2 items-center gap-4">
                  <span className="text-sm font-medium">Your Points:</span>
                  <span className="text-sm">{data.studentsPoints}</span>
                </div>
                <div className="grid grid-cols-2 items-center gap-4">
                  <span className="text-sm font-medium">Max Points:</span>
                  <span className="text-sm">{data.maximumPoints}</span>
                </div>
              </>
            )}
            {data.categoryWeight !== undefined && (
              <>
                <div className="grid grid-cols-2 items-center gap-4">
                  <span className="text-sm font-medium">Weight:</span>
                  <span className="text-sm">{data.categoryWeight}</span>
                </div>
                <div className="grid grid-cols-2 items-center gap-4">
                  <span className="text-sm font-medium">Category Points:</span>
                  <span className="text-sm">{data.categoryPoints}</span>
                </div>
              </>
            )}
          </div>
        </div>
      </PopoverContent>
    </Popover>
  )
}