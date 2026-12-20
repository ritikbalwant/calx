import { describe, expect, it } from 'vitest'
import { dailyGoalProgress, formatServingQuantity, goalCalendarDays, goalStreak, recommendations, shiftDate, totals } from './nutrition'
import type { Entry, Food } from './types'

function entry(date: string, kind: Entry['kind'] = 'eaten', servings = 1): Entry {
  return { id: date + kind, date, kind, name: 'Yogurt', serving: 'cup', calories: 100, protein: 10, servings, sort_order: null }
}

describe('nutrition calculations', () => {
  it('scales calories and protein by servings', () => {
    expect(totals([entry('2026-01-01', 'eaten', 1.5), entry('2026-01-01', 'eaten', 0.5)]))
      .toEqual({ calories: 200, protein: 20 })
  })

  it('scales simple serving quantities and keeps ambiguous descriptions explicit', () => {
    expect(formatServingQuantity('100', 1.2)).toBe('120')
    expect(formatServingQuantity(' .5 ', 2)).toBe('1')
    expect(formatServingQuantity('100gm', 1.2)).toBe('120gm')
    expect(formatServingQuantity('0.1 kg', 0.2)).toBe('0.02 kg')
    expect(formatServingQuantity('2 eggs', 1.5)).toBe('3 eggs')
    expect(formatServingQuantity('1/2 cup', 1.2)).toBe('1.2 × 1/2 cup')
    expect(formatServingQuantity('100-150 g', 2)).toBe('2 × 100-150 g')
    expect(formatServingQuantity('cup', 2)).toBe('2 × cup')
  })

  it('counts a streak only when both goals are met, allowing today to be incomplete', () => {
    const goals = { calories: 100, protein: 10 }
    const entries = [entry('2026-01-01'), entry('2026-01-02'), entry('2026-01-03', 'planned'), entry('2026-01-03', 'eaten', 0.5)]
    expect(goalStreak(dailyGoalProgress(entries, goals), '2026-01-03')).toBe(2)
    expect(goalStreak(dailyGoalProgress(entries, goals), '2026-01-04')).toBe(0)
    expect(goalStreak(dailyGoalProgress([...entries, entry('2026-01-03', 'eaten', 0.5)], goals), '2026-01-03')).toBe(3)
    expect(goalStreak(dailyGoalProgress(entries, { calories: 100, protein: 11 }), '2026-01-03')).toBe(0)
  })

  it('starts on December 20, 2026 and keeps future days blank', () => {
    const entries = [entry('2026-12-19'), entry('2026-12-20', 'eaten', 1.5), entry('2026-12-21', 'planned', 10), entry('2026-12-22')]
    const progress = dailyGoalProgress(entries, { calories: 100, protein: 20 })
    const days = goalCalendarDays(progress, '2026-12-21')
    expect(days).toHaveLength(365)
    expect(days[0]).toMatchObject({ date: '2026-12-20', logged: true, caloriesMet: true, proteinMet: false, totals: { calories: 150, protein: 15 } })
    expect(days[1]).toMatchObject({ date: '2026-12-21', logged: false })
    expect(days[2]).toMatchObject({ date: '2026-12-22', logged: false, caloriesMet: false, proteinMet: false })
    expect(days[364].date).toBe('2027-12-19')
    expect(goalCalendarDays(progress, '2026-12-19')[0]).toMatchObject({ date: '2026-12-20', logged: false })
  })

  it('rolls forward only after the first 365 days, including across leap day', () => {
    const progress = new Map()
    expect(goalCalendarDays(progress, '2027-12-19')[0].date).toBe('2026-12-20')
    const rolling = goalCalendarDays(progress, '2027-12-20')
    expect(rolling[0].date).toBe('2026-12-21')
    expect(rolling[364].date).toBe('2027-12-20')
    const leap = goalCalendarDays(progress, '2028-03-01')
    expect(leap).toHaveLength(365)
    expect(leap[0].date).toBe('2027-03-03')
    expect(leap[364].date).toBe('2028-03-01')
    expect(leap.some((day) => day.date === '2028-02-29')).toBe(true)
  })

  it('does not cap an ongoing streak at the 365 displayed days', () => {
    const today = '2026-01-03'
    const entries = Array.from({ length: 400 }, (_, index) => entry(shiftDate(today, -index)))
    expect(goalStreak(dailyGoalProgress(entries, { calories: 100, protein: 10 }), today)).toBe(400)
  })

  it('moves dates across month and leap-year boundaries', () => {
    expect(shiftDate('2024-03-01', -1)).toBe('2024-02-29')
    expect(shiftDate('2026-01-01', -1)).toBe('2025-12-31')
  })

  it('suggests saved foods that fit remaining goals and stops when both are met', () => {
    const foods: Food[] = [
      { id: '1', name: 'Yogurt', serving: 'cup', calories: 120, protein: 20, is_favorite: false, sort_order: null },
      { id: '2', name: 'Oil', serving: 'tbsp', calories: 120, protein: 0, is_favorite: false, sort_order: null },
      { id: '3', name: 'Large meal', serving: 'plate', calories: 2000, protein: 10, is_favorite: false, sort_order: null },
    ]
    expect(recommendations(foods, { calories: 150, protein: 20 })[0]?.name).toBe('Yogurt')
    expect(recommendations(foods, { calories: 0, protein: 0 })).toEqual([])
  })
})
