import { describe, expect, it } from 'vitest'
import { moveItem, orderEntries, orderFoods } from './ordering'
import type { Entry, Food } from './types'

describe('saved order', () => {
  it('keeps unsorted legacy foods alphabetical after saved positions, independently of favorites', () => {
    const food = (id: string, name: string, sort_order: number | null, is_favorite = false): Food =>
      ({ id, name, sort_order, is_favorite, serving: '100 g', calories: 100, protein: 5 })
    const foods = [food('1', 'Rice', null, true), food('2', 'Oats', null), food('3', 'Yogurt', 1)]
    expect(orderFoods(foods).map((item) => item.name)).toEqual(['Yogurt', 'Oats', 'Rice'])
    expect(foods[0].name).toBe('Rice')
  })

  it('orders diary entries deterministically and puts new entries last', () => {
    const entry = (id: string, sort_order: number | null): Entry =>
      ({ id, sort_order, date: '2026-12-20', kind: 'eaten', name: 'Rice', serving: '100 g', calories: 100, protein: 5, servings: 1 })
    expect(orderEntries([entry('b', null), entry('c', 1), entry('a', null)]).map((item) => item.id)).toEqual(['c', 'a', 'b'])
  })

  it('moves an item to either side without losing hidden items', () => {
    const foods = ['a', 'hidden', 'b', 'c'].map((id) => ({ id }))
    expect(moveItem(foods, 'c', 'a')?.map((item) => item.id)).toEqual(['c', 'a', 'hidden', 'b'])
    expect(moveItem(foods, 'a', 'b')?.map((item) => item.id)).toEqual(['hidden', 'b', 'a', 'c'])
    expect(moveItem(foods, 'a', 'a')).toBeNull()
    expect(moveItem(foods, 'missing', 'a')).toBeNull()
  })
})
