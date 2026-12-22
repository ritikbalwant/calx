import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it } from 'vitest'
import { EntryBox, FoodPicker } from './App'

it('shows nutrition per saved serving in the food picker', () => {
  const html = renderToStaticMarkup(<FoodPicker
    foods={[
      { id: '1', name: 'Rice', serving: '100 g', calories: 120, protein: 5, is_favorite: true, sort_order: 1 },
      { id: '2', name: 'Eggs', serving: '2 eggs', calories: 140, protein: 12, is_favorite: false, sort_order: null },
    ]}
    search=""
    setSearch={() => {}}
    busy={false}
    orderingAvailable={true}
    onAdd={() => {}}
    onReorder={() => {}}
  />)

  expect(html).toContain('120 kcal · 5g protein / 100 g')
  expect(html).toContain('140 kcal · 12g protein / 2 eggs')
  expect(html).toContain('aria-label="Favorite"')
  expect(html).toMatch(/class="button primary"[^>]*aria-label="Add Rice to eaten"/)
  expect(html).toMatch(/class="button subtle"[^>]*aria-label="Add Rice to planned"/)
})

it('provides labelled serving controls while retaining direct numeric entry', () => {
  const html = renderToStaticMarkup(<EntryBox
    title="Eaten"
    subtitle="What you've had"
    kind="eaten"
    entries={[{ id: '1', name: 'Rice', serving: '100 g', calories: 120, protein: 5, servings: 1.5, date: '2027-01-01', kind: 'eaten', sort_order: null }]}
    total={{ calories: 180, protein: 7.5 }}
    drafts={new Map()}
    busy={false}
    orderingAvailable={true}
    onPreview={() => {}}
    onInvalid={() => {}}
    onDropFood={() => {}}
    onUpdate={async () => true}
    onDelete={() => {}}
    onReorder={() => {}}
  />)

  expect(html).toContain('aria-label="Decrease servings of Rice"')
  expect(html).toContain('aria-label="Increase servings of Rice"')
  expect(html).toContain('aria-label="Servings of Rice"')
  expect(html).toContain('inputMode="decimal"')
  expect(html).toContain('value="1.5"')
})
