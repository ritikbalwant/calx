import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { GoalTracker, ProgressSummary } from './App'
import { dailyGoalProgress, goalStreak, localDate, shiftDate } from './nutrition'

function renderCard(value: number) {
  return renderToStaticMarkup(<ProgressSummary totals={{ calories: 1620, protein: value }} goals={{ calories: 2000, protein: 100 }} isToday />)
}

describe('goal progress', () => {
  afterEach(() => vi.useRealTimers())

  it('does not show success or round up to 100% before the goal', () => {
    const html = renderCard(99.9)
    expect(html).not.toContain('goals-complete')
    expect(html).not.toContain('goal reached')
    expect(html).toContain('99% of daily goal')
    expect(html).toContain('aria-valuenow="99"')
  })

  it('shows both metrics in the selected-day summary', () => {
    const html = renderToStaticMarkup(<ProgressSummary totals={{ calories: 1620, protein: 95 }} goals={{ calories: 2000, protein: 120 }} isToday={false} />)
    expect(html).toContain('Daily progress')
    expect(html).toContain('aria-label="Calories progress"')
    expect(html).toContain('aria-valuetext="1,620 of 2,000 kcal"')
    expect(html).toContain('380 kcal left')
    expect(html).toContain('aria-label="Protein progress"')
    expect(html).toContain('aria-valuetext="95 of 120 g"')
    expect(html).toContain('25 g left')
  })

  it('shows the full current streak alongside the 365-day tracker', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date(2028, 2, 1, 12))
    const goals = { calories: 100, protein: 10 }
    const today = localDate()
    const entries = Array.from({ length: 400 }, (_, index) => ({
      id: String(index), date: shiftDate(today, -index), kind: 'eaten' as const,
      name: 'Yogurt', serving: 'cup', calories: 100, protein: 10, servings: 1, sort_order: null,
    }))
    const progress = dailyGoalProgress(entries, goals)
    const html = renderToStaticMarkup(<GoalTracker progress={progress} goals={goals} currentStreak={goalStreak(progress, today)} onOpenDay={() => {}} />)
    expect(html).toContain('Current streak')
    expect(html).toContain('400 days')
    expect(html).toContain('<strong>365<small> / 365</small></strong>')
  })

  it('marks only days meeting both goals and keeps upcoming days distinct', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date(2027, 0, 10, 12))
    const goals = { calories: 100, protein: 10 }
    const today = localDate()
    const entries = [
      { calories: 100, protein: 5 },
      { calories: 50, protein: 10 },
      { calories: 100, protein: 10 },
    ].map((values, index) => ({
      id: String(index), date: shiftDate(today, -index - 1), kind: 'eaten' as const,
      name: 'Food', serving: 'portion', servings: 1, sort_order: null, ...values,
    }))
    const html = renderToStaticMarkup(<GoalTracker progress={dailyGoalProgress(entries, goals)} goals={goals} currentStreak={1} onOpenDay={() => {}} />)
    const buttons = [...html.matchAll(/<button\b[^>]*class="calendar-day[^"]*"[^>]*>[\s\S]*?<\/button>/g)].map(([button]) => button)
    const dayButton = (date: string) => buttons.find((button) => button.includes(`aria-label="${date}:`))

    expect(buttons).toHaveLength(365)
    expect(dayButton(shiftDate(today, -1))).toMatch(/class="calendar-day".*goal not met[^>]*><\/button>/)
    expect(dayButton(shiftDate(today, -2))).toMatch(/class="calendar-day".*goal not met[^>]*><\/button>/)
    expect(dayButton(shiftDate(today, -3))).toMatch(/calendar-day both-met.*goal met[^>]*><\/button>/)
    expect(dayButton(today)).toMatch(/calendar-day selected.*goal not met, no food logged[^>]*><\/button>/)
    expect(dayButton(shiftDate(today, 1))).toMatch(/calendar-day upcoming.*upcoming[^>]*><\/button>/)
    expect(html).toContain('<strong>1<small> / 365</small></strong>')
    expect(html).not.toContain('calorie goal days')
    expect(html).not.toContain('protein goal days')
    expect(html).toContain('Purple marks days you met both goals.')
    expect(html).toContain('>Dec</span>')
    expect(html).toContain('>Jan</span>')
  })

  it('starts with an upcoming selected day before the calendar begins', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date(2026, 11, 19, 12))
    const html = renderToStaticMarkup(<GoalTracker progress={new Map()} goals={{ calories: 100, protein: 10 }} currentStreak={0} onOpenDay={() => {}} />)
    expect(html).toContain('class="calendar-day upcoming selected" tabindex="0" aria-label="2026-12-20: upcoming"')
    expect(html).toContain('This day is still ahead.')
  })

  it.each([100, 120])('reports a reached goal accessibly without visible success text (%s)', (value) => {
    const html = renderCard(value)
    expect(html).toContain(`aria-valuetext="${value} of 100 g, goal reached"`)
    expect(html).toContain('aria-valuenow="100"')
    expect(html).not.toContain('>Goal reached<')
    expect(html).not.toContain('Goal complete')
    expect(html).toContain('width:100%')
    expect(html).not.toContain('goals-complete')
  })

  it.each([
    [{ calories: 2000, protein: 99.9 }, false],
    [{ calories: 1999.9, protein: 100 }, false],
    [{ calories: 2000, protein: 100 }, true],
    [{ calories: 2220, protein: 120 }, true],
  ])('shows the gradient only when both goals are met (%o)', (totals, complete) => {
    const html = renderToStaticMarkup(<ProgressSummary totals={totals} goals={{ calories: 2000, protein: 100 }} isToday />)
    expect(html.includes('goals-complete')).toBe(complete)
  })
})
