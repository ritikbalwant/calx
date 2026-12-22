import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { GoalTracker, ProgressSummary } from './App'
import { dailyGoalProgress, localDate, shiftDate } from './nutrition'

function renderCard(value: number) {
  return renderToStaticMarkup(<ProgressSummary totals={{ calories: 1620, protein: value }} goals={{ calories: 2000, protein: 100 }} isToday selectedDate="2027-01-10" />)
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
    const html = renderToStaticMarkup(<ProgressSummary totals={{ calories: 1620, protein: 95 }} goals={{ calories: 2000, protein: 120 }} isToday={false} selectedDate="2027-01-09" />)
    expect(html).toMatch(/9 January, 2027(?:&#x27;|')s progress/)
    expect(html).not.toContain('Saturday, 9 January')
    expect(html).not.toContain('<time')
    expect(html).toContain('aria-label="Calories progress"')
    expect(html).toContain('aria-valuetext="1,620 of 2,000 kcal"')
    expect(html).toContain('380 kcal left')
    expect(html).toContain('aria-label="Protein progress"')
    expect(html).toContain('aria-valuetext="95 of 120 g"')
    expect(html).toContain('25 g left')
  })

  it('uses only today’s progress heading for today', () => {
    const html = renderCard(95)
    expect(html).toMatch(/Today(?:&#x27;|')s progress/)
    expect(html).not.toContain('10 January, 2027')
    expect(html).not.toContain('<time')
  })

  it('shows the goal count without a streak or year range', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date(2028, 2, 1, 12))
    const goals = { calories: 100, protein: 10 }
    const today = localDate()
    const entries = Array.from({ length: 400 }, (_, index) => ({
      id: String(index), date: shiftDate(today, -index), kind: 'eaten' as const,
      name: 'Yogurt', serving: 'cup', calories: 100, protein: 10, servings: 1, sort_order: null,
    }))
    const progress = dailyGoalProgress(entries, goals)
    const html = renderToStaticMarkup(<GoalTracker progress={progress} selectedDate={today} onOpenDay={() => {}} />)
    expect(html).not.toContain('Current streak')
    expect(html).not.toContain('01/01/2028 to 31/12/2028')
    expect(html).toContain('<strong>61 / 366</strong> days both goals met')
  })

  it('shows only met and unmet goal states, with upcoming days unmet', () => {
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
    const html = renderToStaticMarkup(<GoalTracker progress={dailyGoalProgress(entries, goals)} selectedDate={today} onOpenDay={() => {}} />)
    const buttons = [...html.matchAll(/<button\b[^>]*class="calendar-day[^"]*"[^>]*>[\s\S]*?<\/button>/g)].map(([button]) => button)
    const dayButton = (date: string) => buttons.find((button) => button.includes(`aria-label="${date}:`))

    expect(buttons).toHaveLength(365)
    expect(dayButton(shiftDate(today, -1))).toMatch(/class="calendar-day".*goal not met[^>]*><\/button>/)
    expect(dayButton(shiftDate(today, -2))).toMatch(/class="calendar-day".*goal not met[^>]*><\/button>/)
    expect(dayButton(shiftDate(today, -3))).toMatch(/calendar-day both-met.*goal met[^>]*><\/button>/)
    expect(dayButton(today)).toMatch(/calendar-day selected.*goal not met, no food logged[^>]*><\/button>/)
    expect(dayButton(shiftDate(today, 1))).toMatch(/class="calendar-day".*goal not met, upcoming[^>]*><\/button>/)
    expect(html).toContain('<strong>1 / 365</strong> days both goals met')
    expect(html).not.toContain('Selected day -')
    expect(html).toContain('Today, Sunday, 10 January')
    expect(html).toContain('aria-label="Previous day"')
    expect(html).toContain('aria-label="Next day"')
    expect(html).toContain('aria-label="Select date"')
    expect(html).toContain('Goal met')
    expect(html).toContain('Goal not met')
    expect(html).not.toContain('Upcoming</span>')
    expect(html).not.toContain('SELECTED DAY')
    expect(html).not.toContain('Open day')
    expect(html).not.toContain('calorie goal days')
    expect(html).not.toContain('protein goal days')
    expect(html).not.toContain('Purple marks days you met both goals.')
    expect(html).toContain('>Dec</span>')
    expect(html).toContain('>Jan</span>')
  })

  it('focuses January 1 before the calendar begins', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date(2026, 11, 19, 12))
    const html = renderToStaticMarkup(<GoalTracker progress={new Map()} selectedDate="2026-12-19" onOpenDay={() => {}} />)
    expect(html).toContain('class="calendar-day selected" tabindex="0" aria-label="2027-01-01: goal not met, upcoming"')
    expect(html).not.toContain('01/01/2027 to 31/12/2027')
    expect(html).not.toContain('This day is still ahead.')
  })

  it('does not label another date as today', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date(2027, 0, 10, 12))
    const html = renderToStaticMarkup(<GoalTracker progress={new Map()} selectedDate="2027-01-09" onOpenDay={() => {}} />)
    expect(html).toContain('Saturday, 9 January')
    expect(html).not.toContain('Today, Saturday, 9 January')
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
    const html = renderToStaticMarkup(<ProgressSummary totals={totals} goals={{ calories: 2000, protein: 100 }} isToday selectedDate="2027-01-10" />)
    expect(html.includes('goals-complete')).toBe(complete)
  })
})
