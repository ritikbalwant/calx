import { useEffect, useRef } from 'react'
import type { PointerEvent } from 'react'
import { GripVertical } from 'lucide-react'

type Drag = {
  pointerId: number
  startX: number
  startY: number
  x: number
  y: number
  list: HTMLElement
  source: HTMLElement
  target: HTMLElement | null
  active: boolean
  frame: number
}

export function ReorderHandle({ id, name, disabled, onReorder }: {
  id: string
  name: string
  disabled: boolean
  onReorder: (id: string, targetId: string) => void
}) {
  const drag = useRef<Drag | null>(null)

  function clearDrag() {
    const current = drag.current
    if (!current) return
    cancelAnimationFrame(current.frame)
    delete current.source.dataset.reorderDragging
    if (current.target) delete current.target.dataset.reorderTarget
    drag.current = null
  }

  useEffect(() => () => clearDrag(), [])

  function updateTarget(current: Drag) {
    const element = document.elementFromPoint(current.x, current.y)?.closest<HTMLElement>('[data-reorder-id]')
    const target = element && current.list.contains(element) && element !== current.source ? element : null
    if (current.target !== target) {
      if (current.target) delete current.target.dataset.reorderTarget
      if (target) target.dataset.reorderTarget = 'true'
      current.target = target
    }
  }

  function updateDrag() {
    const current = drag.current
    if (!current || !current.active) return
    updateTarget(current)
    const rect = current.list.getBoundingClientRect()
    const scrollable = current.list.scrollHeight > current.list.clientHeight
      && ['auto', 'scroll'].includes(getComputedStyle(current.list).overflowY)
    const top = scrollable ? Math.max(70, rect.top) : 70
    const bottom = scrollable ? Math.min(window.innerHeight - 70, rect.bottom) : window.innerHeight - 70
    const direction = current.y < top + 36 ? -1 : current.y > bottom - 36 ? 1 : 0
    if (direction) {
      if (scrollable && ((direction < 0 && current.list.scrollTop > 0) || (direction > 0 && current.list.scrollTop + current.list.clientHeight < current.list.scrollHeight))) {
        current.list.scrollBy(0, direction * 10)
      } else {
        window.scrollBy(0, direction * 10)
      }
    }
    current.frame = requestAnimationFrame(updateDrag)
  }

  function start(event: PointerEvent<HTMLButtonElement>) {
    if (disabled || event.button !== 0 || drag.current) return
    const list = event.currentTarget.closest<HTMLElement>('[data-reorder-list]')
    const source = event.currentTarget.closest<HTMLElement>('[data-reorder-id]')
    if (!list || !source) return
    event.currentTarget.setPointerCapture(event.pointerId)
    drag.current = { pointerId: event.pointerId, startX: event.clientX, startY: event.clientY, x: event.clientX, y: event.clientY, list, source, target: null, active: false, frame: 0 }
  }

  function move(event: PointerEvent<HTMLButtonElement>) {
    const current = drag.current
    if (!current || current.pointerId !== event.pointerId) return
    current.x = event.clientX
    current.y = event.clientY
    if (!current.active && Math.hypot(current.x - current.startX, current.y - current.startY) >= 6) {
      current.active = true
      current.source.dataset.reorderDragging = 'true'
      updateDrag()
    }
  }

  function finish(event: PointerEvent<HTMLButtonElement>) {
    const current = drag.current
    if (!current || current.pointerId !== event.pointerId) return
    current.x = event.clientX
    current.y = event.clientY
    if (current.active) updateTarget(current)
    const targetId = current.active ? current.target?.dataset.reorderId : undefined
    clearDrag()
    if (targetId) onReorder(id, targetId)
  }

  return <button className="reorder-handle" type="button" aria-disabled={disabled} aria-label={`Reorder ${name}. Drag, or use up and down arrow keys.`} title="Drag to reorder, or use arrow keys"
    onPointerDown={start} onPointerMove={move} onPointerUp={finish} onPointerCancel={clearDrag} onLostPointerCapture={clearDrag}
    onKeyDown={(event) => {
      if (disabled || (event.key !== 'ArrowUp' && event.key !== 'ArrowDown')) return
      event.preventDefault()
      const list = event.currentTarget.closest<HTMLElement>('[data-reorder-list]')
      const ids = list ? [...list.querySelectorAll<HTMLElement>('[data-reorder-id]')].map((item) => item.dataset.reorderId) : []
      const target = ids[ids.indexOf(id) + (event.key === 'ArrowUp' ? -1 : 1)]
      if (target) onReorder(id, target)
    }}><GripVertical size={18} aria-hidden="true" /></button>
}
