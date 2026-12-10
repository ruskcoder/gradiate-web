import React from 'react'
import { Table2 } from 'lucide-react'
import { useCurrentUser, useStore } from '@/lib/store'
import { Toggle } from '@/components/ui/toggle'
import FinalExamModern from './FinalExamModern'
import FinalExamTable from './FinalExamTable'

/**
 * Final Exam Calculator. The Table mode button beside the title swaps the
 * one-class calculator for a table of every class in the semester; the choice
 * is saved on the user's account.
 */
export default function FinalExamCalculator() {
  const user = useCurrentUser()
  const changeUserData = useStore((s) => s.changeUserData)
  const tableMode = user?.finalExamTableMode ?? false

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-wrap items-center justify-between gap-4 pr-2">
        <h1 className="text-4xl font-bold">Final Exam Calculator</h1>
        <Toggle
          variant="outline"
          pressed={tableMode}
          onPressedChange={(on) => changeUserData('finalExamTableMode', on)}
          aria-label="Table/All mode"
        >
          <Table2 />
          Table/All mode
        </Toggle>
      </div>

      {tableMode ? <FinalExamTable /> : <FinalExamModern />}
    </div>
  )
}
