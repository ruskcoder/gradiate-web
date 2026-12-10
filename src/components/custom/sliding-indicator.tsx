import { useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import { cn } from '@/lib/utils'

type Box = { left: number; top: number; width: number; height: number }

/** Position of [el] within [container], summed through offsetParents (unaffected by CSS zoom or scroll). */
function boxWithin(el: HTMLElement, container: HTMLElement): Box | null {
  let left = 0
  let top = 0
  let node: HTMLElement | null = el
  while (node && node !== container) {
    left += node.offsetLeft
    top += node.offsetTop
    node = node.offsetParent as HTMLElement | null
  }
  if (node !== container) return null
  return { left, top, width: el.offsetWidth, height: el.offsetHeight }
}

/**
 * A pill that slides to whichever element inside its parent matches [selector]:
 * the active tab, or the row under the pointer. It follows attribute changes
 * (Radix's data-state, a data-hovered flag) and size changes on its own, so the
 * owner only has to mark the target.
 *
 * The parent must be positioned (relative). Siblings that should draw over the
 * pill need their own position and z-index.
 */
export function SlidingIndicator({ selector, className, style }: { selector: string; className?: string; style?: CSSProperties }) {
  const ref = useRef<HTMLDivElement>(null)
  const [box, setBox] = useState<Box | null>(null)
  // No slide for the first placement, or when reappearing after being hidden.
  const [animate, setAnimate] = useState(false)
  const shownRef = useRef(false)

  useLayoutEffect(() => {
    const container = ref.current?.parentElement
    if (!container) return
    let frame = 0
    const measure = () => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        const target = container.querySelector<HTMLElement>(selector)
        const next = target ? boxWithin(target, container) : null
        setAnimate(shownRef.current && !!next)
        shownRef.current = !!next
        setBox(next)
      })
    }
    measure()
    // Ignore the pill's own style updates, which would otherwise loop.
    const mutations = new MutationObserver((records) => {
      if (records.some((r) => r.target !== ref.current)) measure()
    })
    mutations.observe(container, { attributes: true, subtree: true, childList: true })
    const resize = new ResizeObserver(measure)
    resize.observe(container)
    return () => {
      cancelAnimationFrame(frame)
      mutations.disconnect()
      resize.disconnect()
    }
  }, [selector])

  return (
    <div
      ref={ref}
      aria-hidden
      className={cn('sliding-indicator pointer-events-none absolute z-0', animate && 'sliding-indicator--animate', className)}
      style={{
        opacity: box ? 1 : 0,
        left: box?.left ?? 0,
        top: box?.top ?? 0,
        width: box?.width ?? 0,
        height: box?.height ?? 0,
        ...style,
      }}
    />
  )
}
