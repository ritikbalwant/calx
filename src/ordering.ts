import type { Entry, Food } from './types'

function compareOrder(a: { sort_order: number | null }, b: { sort_order: number | null }): number {
  if (a.sort_order === null) return b.sort_order === null ? 0 : 1
  if (b.sort_order === null) return -1
  return a.sort_order - b.sort_order
}

export function orderFoods(foods: Food[]): Food[] {
  return [...foods].sort((a, b) => compareOrder(a, b) || a.name.localeCompare(b.name) || a.id.localeCompare(b.id))
}

export function orderEntries(entries: Entry[]): Entry[] {
  return [...entries].sort((a, b) => compareOrder(a, b) || a.id.localeCompare(b.id))
}

export function moveItem<T extends { id: string }>(items: T[], id: string, targetId: string): T[] | null {
  const from = items.findIndex((item) => item.id === id)
  const to = items.findIndex((item) => item.id === targetId)
  if (from < 0 || to < 0 || from === to) return null
  const next = [...items]
  const [item] = next.splice(from, 1)
  next.splice(to, 0, item)
  return next
}
