export type EntryKind = 'eaten' | 'planned'

export interface Food {
  id: string
  name: string
  serving: string
  calories: number
  protein: number
  is_favorite: boolean
  sort_order: number | null
}

export interface Entry {
  id: string
  name: string
  serving: string
  calories: number
  protein: number
  servings: number
  date: string
  kind: EntryKind
  sort_order: number | null
}

export interface Goals {
  calories: number
  protein: number
}

export const DEFAULT_GOALS: Goals = { calories: 2000, protein: 120 }
