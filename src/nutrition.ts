import type { Entry, Food, Goals } from './types'

export function localDate(date = new Date()): string {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export function shiftDate(value: string, days: number): string {
  const [year, month, day] = value.split('-').map(Number)
  return localDate(new Date(year, month - 1, day + days))
}

export function totals(entries: Entry[]): Goals {
  return entries.reduce(
    (sum, entry) => ({
      calories: sum.calories + entry.calories * entry.servings,
      protein: sum.protein + entry.protein * entry.servings,
    }),
    { calories: 0, protein: 0 },
  )
}

export interface GoalDay {
  date: string
  totals: Goals
  logged: boolean
  caloriesMet: boolean
  proteinMet: boolean
}

export function dailyGoalProgress(entries: Entry[], goals: Goals): Map<string, GoalDay> {
  const dailyTotals = new Map<string, Goals>()
  for (const entry of entries) {
    if (entry.kind !== 'eaten') continue
    const previous = dailyTotals.get(entry.date) ?? { calories: 0, protein: 0 }
    dailyTotals.set(entry.date, {
      calories: previous.calories + entry.calories * entry.servings,
      protein: previous.protein + entry.protein * entry.servings,
    })
  }
  return new Map([...dailyTotals].map(([date, sum]) => [date, {
    date, totals: sum, logged: true,
    caloriesMet: sum.calories >= goals.calories,
    proteinMet: sum.protein >= goals.protein,
  }]))
}

export function goalCalendarDays(progress: ReadonlyMap<string, GoalDay>, today = localDate()): GoalDay[] {
  const year = Math.max(2027, Number(today.slice(0, 4)))
  const start = `${year}-01-01`
  const length = new Date(year, 1, 29).getMonth() === 1 ? 366 : 365
  return Array.from({ length }, (_, index) => {
    const date = shiftDate(start, index)
    return (date <= today ? progress.get(date) : undefined) ?? { date, totals: { calories: 0, protein: 0 }, logged: false, caloriesMet: false, proteinMet: false }
  })
}

export function goalStreak(progress: ReadonlyMap<string, GoalDay>, today = localDate()): number {
  const metBoth = (date: string) => {
    const day = progress.get(date)
    return !!day && day.caloriesMet && day.proteinMet
  }
  let date = metBoth(today) ? today : shiftDate(today, -1)
  let count = 0
  while (metBoth(date)) {
    count += 1
    date = shiftDate(date, -1)
  }
  return count
}

export function recommendations(foods: Food[], remaining: Goals): Food[] {
  if (remaining.calories <= 0 && remaining.protein <= 0) return []
  return foods
    .map((food) => {
      const calorieNeed = Math.max(0, remaining.calories)
      const proteinNeed = Math.max(0, remaining.protein)
      const benefit =
        (calorieNeed > 0 ? Math.min(food.calories / calorieNeed, 1) : 0) +
        (proteinNeed > 0 ? Math.min(food.protein / proteinNeed, 1) : 0)
      const excess =
        Math.max(0, food.calories - calorieNeed) / Math.max(calorieNeed, 250) +
        Math.max(0, food.protein - proteinNeed) / Math.max(proteinNeed, 25)
      return { food, score: benefit - excess * 0.35 }
    })
    .filter(({ score }) => score > 0)
    .sort((a, b) => b.score - a.score || a.food.name.localeCompare(b.food.name))
    .slice(0, 3)
    .map(({ food }) => food)
}

export function formatNumber(value: number): string {
  return Number(value.toFixed(1)).toLocaleString()
}

export function formatServingQuantity(serving: string, servings: number): string {
  const match = serving.trim().match(/^(\d+(?:\.\d+)?|\.\d+)(?:(\s*)(\p{L}+))?$/u)
  const amount = match ? Number(match[1]) * servings : NaN
  const format = (value: number) => value.toLocaleString(undefined, { maximumSignificantDigits: 12 })
  return match && Number.isFinite(amount)
    ? `${format(amount)}${match[2] ?? ''}${match[3] ?? ''}`
    : `${format(servings)} × ${serving}`
}
