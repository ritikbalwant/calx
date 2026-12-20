import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it } from 'vitest'
import { FoodPicker } from './App'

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
})
