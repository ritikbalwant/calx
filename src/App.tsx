import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import type { Session } from '@supabase/supabase-js'
import {
  ArrowDownToLine, ArrowLeft, ArrowRight, BookOpen, Check, ChevronRight, Eye, EyeOff,
  LayoutDashboard, LogOut, Minus, Moon, Plus, Search, Settings, Sun,
  Sparkles, Star, Target, Trash2, UtensilsCrossed, X, CalendarDays, Pencil,
} from 'lucide-react'
import { ReorderHandle } from './ReorderHandle'
import { supabase } from './supabase'
import { dailyGoalProgress, formatNumber, formatServingQuantity, goalCalendarDays, goalStreak, localDate, recommendations, shiftDate, totals } from './nutrition'
import type { GoalDay } from './nutrition'
import { moveItem, orderEntries, orderFoods } from './ordering'
import { DEFAULT_GOALS } from './types'
import type { Entry, EntryKind, Food, Goals } from './types'

type Page = 'today' | 'foods' | 'history' | 'settings'
type Theme = 'light' | 'dark'
type FoodInput = Pick<Food, 'name' | 'serving' | 'calories' | 'protein'>
type LegacyFood = Omit<Food, 'is_favorite' | 'sort_order'>
type LegacyEntry = Omit<Entry, 'sort_order'>
const emptyFood: FoodInput = { name: '', serving: '', calories: 0, protein: 0 }

function initialTheme(): Theme {
  try {
    const saved = localStorage.getItem('calx-theme')
    if (saved === 'light' || saved === 'dark') return saved
  } catch (error) {
    console.warn('Could not read the theme preference:', error)
  }
  return 'light'
}

function message(error: unknown): string {
  return error instanceof Error ? error.message : typeof error === 'object' && error && 'message' in error
    ? String(error.message)
    : 'Something went wrong. Please try again.'
}

function prettyDate(date: string): string {
  const [year, month, day] = date.split('-').map(Number)
  return new Date(year, month - 1, day).toLocaleDateString(undefined, {
    weekday: 'long', month: 'long', day: 'numeric',
  })
}

function selectedDayLabel(date: string, style: 'long' | 'short' = 'long'): string {
  const [year, month, day] = date.split('-').map(Number)
  const selected = new Date(year, month - 1, day)
  const weekday = selected.toLocaleDateString('en-GB', { weekday: style })
  const dayAndMonth = selected.toLocaleDateString('en-GB', { day: 'numeric', month: style })
  return `${weekday}, ${dayAndMonth}`
}

function validServings(value: number): boolean {
  return Number.isFinite(value) && value > 0 && value <= 1000
}

export function PersonalGreeting({ firstName }: { firstName: string }) {
  const name = firstName.trim()
  return name ? <p className="today-greeting"><span>{name}</span>,</p> : null
}

export function dailyHeading(date: string, today: string): string {
  if (date === today) return 'Let’s take it one day at a time.'
  return date > today ? 'Let’s plan for the day ahead.' : 'Let’s look back at your day.'
}

function recoveryPending(): boolean {
  try {
    return new URLSearchParams(window.location.hash.slice(1)).get('type') === 'recovery'
      || window.sessionStorage.getItem('calx-password-recovery') === 'true'
  } catch {
    return false
  }
}

function rememberRecovery(pending: boolean) {
  try {
    if (pending) window.sessionStorage.setItem('calx-password-recovery', 'true')
    else window.sessionStorage.removeItem('calx-password-recovery')
  } catch {
    return
  }
}

function authLinkError(): string {
  try {
    const query = new URLSearchParams(window.location.search)
    const fragment = new URLSearchParams(window.location.hash.slice(1))
    return query.has('error') || fragment.has('error')
      ? 'This link is invalid or has expired. Request a new one.'
      : ''
  } catch {
    return ''
  }
}

function App() {
  const [session, setSession] = useState<Session | null>(null)
  const [authLoading, setAuthLoading] = useState(true)
  const [authError, setAuthError] = useState('')
  const [recovering, setRecovering] = useState(recoveryPending)
  const [theme, setTheme] = useState<Theme>(initialTheme)
  const toggleTheme = () => {
    document.documentElement.classList.add('theme-switching')
    setTheme((current) => current === 'light' ? 'dark' : 'light')
  }

  useLayoutEffect(() => {
    const root = document.documentElement
    root.dataset.theme = theme
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'dark' ? '#000000' : '#ffffff')
    try {
      localStorage.setItem('calx-theme', theme)
    } catch (error) {
      console.warn('Could not save the theme preference:', error)
    }
    if (root.classList.contains('theme-switching')) {
      // Apply theme colors before restoring interaction transitions.
      void root.offsetWidth
      root.classList.remove('theme-switching')
    }
  }, [theme])

  useEffect(() => {
    if (!supabase) {
      setAuthLoading(false)
      return
    }
    let active = true
    supabase.auth.getSession().then(({ data, error }) => {
      if (!active) return
      if (error) setAuthError(error.message)
      setSession(data.session)
      if (!data.session) { setRecovering(false); rememberRecovery(false) }
      setAuthLoading(false)
    })
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, next) => {
      if (event === 'PASSWORD_RECOVERY') { setRecovering(true); rememberRecovery(true) }
      if (event === 'SIGNED_OUT') { setRecovering(false); rememberRecovery(false) }
      setSession(next)
      setAuthLoading(false)
    })
    return () => { active = false; subscription.unsubscribe() }
  }, [])

  if (!supabase) return <SetupScreen theme={theme} onThemeChange={toggleTheme} />
  if (authLoading) return <div className="center-screen"><div className="loader" /> Loading Calx…</div>
  if (authError) return <div className="auth-page"><div className="auth-card"><ThemeToggle theme={theme} onChange={toggleTheme} /><Brand /><div className="error" role="alert">Could not load your session: {authError}</div><button className="button subtle" onClick={() => window.location.reload()}>Try again</button></div></div>
  if (!session) return <AuthScreen theme={theme} onThemeChange={toggleTheme} />
  if (recovering) return <PasswordRecoveryScreen theme={theme} onThemeChange={toggleTheme} onComplete={() => { rememberRecovery(false); setRecovering(false) }} />
  return <Dashboard key={session.user.id} session={session} theme={theme} onThemeChange={toggleTheme} />
}

function ThemeToggle({ theme, onChange }: { theme: Theme; onChange: () => void }) {
  const next = theme === 'light' ? 'dark' : 'light'
  return <button className="theme-toggle" onClick={onChange} aria-label={`Switch to ${next} mode`} title={`Switch to ${next} mode`}>{theme === 'light' ? <Moon size={18} /> : <Sun size={18} />}</button>
}

function Brand() {
  return <button type="button" className="brand" aria-label="Refresh Calx" title="Refresh Calx" onClick={() => window.location.reload()}><span className="brand-wordmark" aria-hidden="true">{['c', 'a', 'l', 'x', '.'].map((letter) => <span className={`brand-letter${letter === '.' ? ' brand-period' : ''}`} key={letter}>{letter}</span>)}</span></button>
}

function SetupScreen({ theme, onThemeChange }: { theme: Theme; onThemeChange: () => void }) {
  return <div className="auth-page"><div className="auth-card">
    <ThemeToggle theme={theme} onChange={onThemeChange} />
    <Brand />
    <div className="auth-icon"><Settings size={22} /></div>
    <p className="eyebrow">ONE QUICK SETUP</p>
    <h1>Let’s get Calx connected.</h1>
    <p>Calx needs your Supabase project details before it can securely save and sync your data.</p>
    <div className="notice">Follow the setup steps in the project README, then restart the app. Your data stays in your own Supabase project.</div>
  </div></div>
}

export function AuthScreen({ theme, onThemeChange }: { theme: Theme; onThemeChange: () => void }) {
  const [firstName, setFirstName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [signUp, setSignUp] = useState(false)
  const [forgotPassword, setForgotPassword] = useState(false)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState(authLinkError)

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!supabase) return
    setBusy(true); setError(''); setNotice('')
    try {
      const redirectTo = `${window.location.origin}${window.location.pathname}`
      if (forgotPassword) {
        const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo })
        if (error) throw error
        setNotice('If an account exists for this email, we’ve sent a reset link.')
      } else {
        const result = signUp
          ? await supabase.auth.signUp({ email, password, options: { data: { first_name: firstName.trim() }, emailRedirectTo: redirectTo } })
          : await supabase.auth.signInWithPassword({ email, password })
        if (result.error) throw result.error
        if (signUp && !result.data.session) setNotice('Check your email to confirm your account. The confirmation link will open Calx and sign you in.')
      }
    } catch (error) { setError(message(error)) }
    finally { setBusy(false) }
  }

  return <div className="auth-page"><div className="auth-card">
    <ThemeToggle theme={theme} onChange={onThemeChange} />
    <Brand />
    <h1>{forgotPassword ? 'Reset your password.' : signUp ? 'Make yourself at home.' : 'Good to see you again.'}</h1>
    <p>{forgotPassword ? 'Enter your email and we’ll send you a reset link.' : 'A little more clarity for your everyday nutrition.'}</p>
    <form onSubmit={submit} className="form-stack">
      {signUp && !forgotPassword && <label>First name<input type="text" autoComplete="given-name" maxLength={50} required value={firstName} onChange={(e) => setFirstName(e.target.value)} placeholder="Enter your first name" /></label>}
      <label>Email<input type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" /></label>
      {!forgotPassword && <div className="password-field"><label htmlFor="auth-password">Password</label><div className="password-input"><input id="auth-password" type={showPassword ? 'text' : 'password'} autoComplete={signUp ? 'new-password' : 'current-password'} minLength={6} required value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Keep it strong, just like you" /><button type="button" className="icon-button password-toggle" aria-label={showPassword ? 'Hide password' : 'Show password'} title={showPassword ? 'Hide password' : 'Show password'} onClick={() => setShowPassword((visible) => !visible)}>{showPassword ? <EyeOff size={18} /> : <Eye size={18} />}</button></div></div>}
      {!signUp && !forgotPassword && <button type="button" className="text-button auth-forgot" onClick={() => { setForgotPassword(true); setError(''); setNotice('') }}>Forgot password?</button>}
      {error && <div className="error" role="alert">{error}</div>}
      {notice && <div className="notice" role="status">{notice}</div>}
      <button className="button primary wide" disabled={busy}>{busy ? 'Please wait…' : forgotPassword ? 'Send reset link' : signUp ? 'Create account' : 'Sign in'} <ArrowRight size={16} /></button>
    </form>
    <p className="auth-switch">{forgotPassword ? '' : signUp ? 'Already have an account?' : 'New to Calx?'} <button type="button" className="text-button" onClick={() => { if (forgotPassword) setForgotPassword(false); else setSignUp(!signUp); setError(''); setNotice('') }}>{forgotPassword || signUp ? 'Sign in' : 'Create an account'}</button></p>
  </div></div>
}

export function PasswordRecoveryScreen({ theme, onThemeChange, onComplete }: { theme: Theme; onThemeChange: () => void; onComplete: () => void }) {
  const [password, setPassword] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!supabase) return
    if (password !== confirmation) { setError('Passwords do not match.'); return }
    setBusy(true); setError('')
    try {
      const { error } = await supabase.auth.updateUser({ password })
      if (error) throw error
      onComplete()
    } catch (error) { setError(message(error)) }
    finally { setBusy(false) }
  }
  return <div className="auth-page"><div className="auth-card"><ThemeToggle theme={theme} onChange={onThemeChange} /><Brand /><h1>Set a new password.</h1><form onSubmit={submit} className="form-stack"><label>New password<input type="password" autoComplete="new-password" minLength={6} required value={password} onChange={(event) => setPassword(event.target.value)} /></label><label>Confirm password<input type="password" autoComplete="new-password" minLength={6} required value={confirmation} onChange={(event) => setConfirmation(event.target.value)} /></label>{error && <div className="error" role="alert">{error}</div>}<button className="button primary wide" disabled={busy}>{busy ? 'Saving…' : 'Save password'}</button></form></div></div>
}

async function loadData(userId: string): Promise<{ foods: Food[]; entries: Entry[]; goals: Goals; orderingAvailable: boolean }> {
  if (!supabase) throw new Error('Supabase is not configured.')
  const client = supabase
  const foods: Food[] = []
  const entries: Entry[] = []
  const pageSize = 1000
  let orderingAvailable = true
  for (let offset = 0; ; offset += pageSize) {
    if (orderingAvailable) {
      const { data, error } = await client.from('foods').select('id,name,serving,calories,protein,is_favorite,sort_order')
        .eq('user_id', userId).order('id').range(offset, offset + pageSize - 1).overrideTypes<Food[], { merge: false }>()
      if (offset === 0 && error?.code === '42703') orderingAvailable = false
      else {
        if (error) throw error
        foods.push(...data)
        if (data.length < pageSize) break
        continue
      }
    }
    if (!orderingAvailable) {
      const { data, error } = await client.from('foods').select('id,name,serving,calories,protein')
        .eq('user_id', userId).order('id').range(offset, offset + pageSize - 1).overrideTypes<LegacyFood[], { merge: false }>()
      if (error) throw error
      foods.push(...data.map((food) => ({ ...food, is_favorite: false, sort_order: null })))
      if (data.length < pageSize) break
    }
  }
  for (let offset = 0; ; offset += pageSize) {
    if (!orderingAvailable) {
      const { data, error } = await client.from('entries').select('id,name,serving,calories,protein,servings,date,kind')
        .eq('user_id', userId).order('id').range(offset, offset + pageSize - 1).overrideTypes<LegacyEntry[], { merge: false }>()
      if (error) throw error
      entries.push(...data.map((entry) => ({ ...entry, sort_order: null })))
      if (data.length < pageSize) break
      continue
    }
    const { data, error } = await client.from('entries').select('id,name,serving,calories,protein,servings,date,kind,sort_order')
      .eq('user_id', userId).order('id').range(offset, offset + pageSize - 1).overrideTypes<Entry[], { merge: false }>()
    if (error) {
      if (error.code === '42703') throw new Error('Calx needs the ordering and favorites database update. Run supabase/ordering-and-favorites.sql in your Supabase SQL editor, then reload.')
      throw error
    }
    entries.push(...data)
    if (data.length < pageSize) break
  }
  const { data, error } = await client.from('goals').select('calories,protein')
    .eq('user_id', userId).maybeSingle().overrideTypes<Goals, { merge: false }>()
  if (error) throw error
  return { foods: orderFoods(foods), entries: orderEntries(entries), goals: data ?? DEFAULT_GOALS, orderingAvailable }
}

function Dashboard({ session, theme, onThemeChange }: { session: Session; theme: Theme; onThemeChange: () => void }) {
  const [page, setPage] = useState<Page>('today')
  const [date, setDate] = useState(localDate)
  const [foods, setFoods] = useState<Food[]>([])
  const [entries, setEntries] = useState<Entry[]>([])
  const [servingDrafts, setServingDrafts] = useState<ReadonlyMap<string, number>>(() => new Map())
  const [goals, setGoals] = useState<Goals>(DEFAULT_GOALS)
  const [loading, setLoading] = useState(true)
  const [loadFailed, setLoadFailed] = useState(false)
  const [orderingAvailable, setOrderingAvailable] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [editing, setEditing] = useState<Food | 'new' | null>(null)
  const [search, setSearch] = useState('')
  const [reorderNotice, setReorderNotice] = useState('')
  const [diaryRequested, setDiaryRequested] = useState(false)
  const [mobileDiaryActive, setMobileDiaryActive] = useState(false)
  const diaryRef = useRef<HTMLElement>(null)
  const navigationFrame = useRef<number | null>(null)

  useEffect(() => () => {
    if (navigationFrame.current !== null) cancelAnimationFrame(navigationFrame.current)
  }, [])

  useEffect(() => {
    if (!diaryRequested || page !== 'today' || loading || loadFailed) return
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    diaryRef.current?.scrollIntoView({ block: 'start', behavior: reducedMotion ? 'auto' : 'smooth' })
    setDiaryRequested(false)
  }, [diaryRequested, page, loading, loadFailed])

  function navigateToPage(nextPage: Page) {
    const returningFromDiary = nextPage === 'today' && page === 'today' && mobileDiaryActive
    if (navigationFrame.current !== null) cancelAnimationFrame(navigationFrame.current)
    navigationFrame.current = null
    setDiaryRequested(false)
    setMobileDiaryActive(false)
    setPage(nextPage)
    if (returningFromDiary) {
      const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
      window.scrollTo({ top: 0, behavior: reducedMotion ? 'instant' : 'smooth' })
      return
    }
    window.scrollTo({ top: 0, behavior: 'instant' })
    navigationFrame.current = requestAnimationFrame(() => {
      window.scrollTo({ top: 0, behavior: 'instant' })
      navigationFrame.current = null
    })
  }

  const refresh = useCallback(async () => {
    const data = await loadData(session.user.id)
    setFoods(data.foods); setEntries(data.entries); setGoals(data.goals); setOrderingAvailable(data.orderingAvailable)
  }, [session.user.id])

  useEffect(() => {
    let active = true
    loadData(session.user.id).then((data) => {
      if (active) { setFoods(data.foods); setEntries(data.entries); setGoals(data.goals); setOrderingAvailable(data.orderingAvailable) }
    }).catch((err: unknown) => { if (active) { setError(message(err)); setLoadFailed(true) } })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [session.user.id])

  async function perform(action: () => PromiseLike<{ error: { message: string } | null }>) {
    setBusy(true); setError('')
    try {
      const result = await action()
      if (result.error) throw result.error
      try {
        await refresh()
      } catch (err) {
        setLoadFailed(true)
        throw new Error(`Your change was saved, but the latest data could not be loaded. Reload before making more changes. ${message(err)}`)
      }
      return true
    } catch (err) {
      setError(message(err))
      return false
    } finally { setBusy(false) }
  }

  async function addEntry(food: Food, kind: EntryKind) {
    if (!supabase) return
    await perform(() => supabase!.from('entries').insert({
      user_id: session.user.id, name: food.name, serving: food.serving,
      calories: food.calories, protein: food.protein, servings: 1, date, kind,
    }))
  }

  async function saveFood(food: FoodInput) {
    if (!supabase) return false
    const client = supabase
    const ok = await perform(() => editing && editing !== 'new'
      ? client.from('foods').update(food).eq('id', editing.id).eq('user_id', session.user.id)
      : client.from('foods').insert({ ...food, user_id: session.user.id }))
    if (ok) setEditing(null)
    return ok
  }

  async function updateEntry(entry: Entry, changes: Partial<Pick<Entry, 'kind' | 'servings'>>) {
    if (!supabase) return false
    const update = orderingAvailable && changes.kind && changes.kind !== entry.kind ? { ...changes, sort_order: null } : changes
    return perform(() => supabase!.from('entries').update(update).eq('id', entry.id).eq('user_id', session.user.id))
  }

  async function toggleFavorite(food: Food) {
    if (!supabase || busy || !orderingAvailable) return
    await perform(() => supabase!.from('foods').update({ is_favorite: !food.is_favorite }).eq('id', food.id).eq('user_id', session.user.id))
  }

  async function reorderFoods(id: string, targetId: string) {
    if (!supabase || busy || !orderingAvailable) return
    const next = moveItem(foods, id, targetId)
    if (!next) return
    setReorderNotice('')
    const ok = await perform(() => supabase!.rpc('reorder_foods', { p_ids: next.map((food) => food.id) }))
    if (ok) setReorderNotice(`${next.find((food) => food.id === id)?.name} reordered in your foods.`)
  }

  async function reorderEntries(kind: EntryKind, id: string, targetId: string) {
    if (!supabase || busy || !orderingAvailable) return
    const list = entries.filter((entry) => entry.date === date && entry.kind === kind)
    const next = moveItem(list, id, targetId)
    if (!next) return
    setReorderNotice('')
    const ok = await perform(() => supabase!.rpc('reorder_entries', { p_date: date, p_kind: kind, p_ids: next.map((entry) => entry.id) }))
    if (ok) setReorderNotice(`${next.find((entry) => entry.id === id)?.name} reordered in ${kind === 'eaten' ? 'Eaten' : 'Up next'}.`)
  }

  async function deleteEntry(entry: Entry) {
    if (!supabase) return
    await perform(() => supabase!.from('entries').delete().eq('id', entry.id).eq('user_id', session.user.id))
  }

  async function deleteFood(food: Food) {
    if (!supabase || !window.confirm(`Remove ${food.name} from your food library? Past entries will stay.`)) return
    await perform(() => supabase!.from('foods').delete().eq('id', food.id).eq('user_id', session.user.id))
  }

  async function saveGoals(next: Goals) {
    if (!supabase) return
    await perform(() => supabase!.from('goals').upsert({ user_id: session.user.id, ...next }))
  }

  function previewServings(id: string, value: number | undefined) {
    setServingDrafts((current) => {
      const next = new Map(current)
      if (value !== undefined) next.set(id, value)
      else next.delete(id)
      return next
    })
  }

  const previewEntries = useMemo(() => entries.map((entry) => {
    const servings = servingDrafts.get(entry.id)
    return servings === undefined || !validServings(servings) ? entry : { ...entry, servings }
  }), [entries, servingDrafts])
  const dayEntries = entries.filter((entry) => entry.date === date)
  const previewDayEntries = previewEntries.filter((entry) => entry.date === date)
  const progress = useMemo(() => dailyGoalProgress(previewEntries, goals), [previewEntries, goals])
  const currentStreak = goalStreak(progress)
  const eaten = dayEntries.filter((entry) => entry.kind === 'eaten')
  const planned = dayEntries.filter((entry) => entry.kind === 'planned')
  const eatenTotals = totals(previewDayEntries.filter((entry) => entry.kind === 'eaten'))
  const plannedTotals = totals(previewDayEntries.filter((entry) => entry.kind === 'planned'))
  const suggestions = recommendations(foods, {
    calories: goals.calories - eatenTotals.calories - plannedTotals.calories,
    protein: goals.protein - eatenTotals.protein - plannedTotals.protein,
  })
  const filteredFoods = foods.filter((food) => food.name.toLowerCase().includes(search.toLowerCase()))
  function dropFood(id: string, kind: EntryKind) {
    const food = foods.find((item) => item.id === id)
    if (food) void addEntry(food, kind)
    else setError('That food is no longer available. Refresh and try again.')
  }
  const today = localDate()
  const isToday = date === today
  const firstName = typeof session.user.user_metadata?.first_name === 'string' ? session.user.user_metadata.first_name.trim() : ''
  const navigation: { id: Page; label: string; icon: typeof LayoutDashboard }[] = [
    { id: 'today', label: 'Daily overview', icon: LayoutDashboard },
    { id: 'foods', label: 'My foods', icon: BookOpen },
    { id: 'history', label: 'History', icon: CalendarDays },
    { id: 'settings', label: 'Settings', icon: Settings },
  ]
  const mobileNavigation: { id: Page | 'diary'; label: string; icon: typeof LayoutDashboard }[] = [
    navigation[0], { id: 'diary', label: 'Diary', icon: UtensilsCrossed }, ...navigation.slice(1),
  ]

  return <div className="app-shell">
    <a className="skip-link" href="#main-content">Skip to content</a>
    <aside className="sidebar">
      <Brand />
      <nav className="desktop-nav" aria-label="Main navigation">{navigation.map(({ id, label, icon: Icon }) =>
        <button key={id} className={page === id ? 'nav-item active' : 'nav-item'} aria-current={page === id ? 'page' : undefined} onClick={() => navigateToPage(id)}><Icon size={18} />{label}</button>)}</nav>
      <div className="sidebar-footer"><span className="account-status"><span className="sync-dot" /> Your private account</span><ThemeToggle theme={theme} onChange={onThemeChange} /></div>
    </aside>
    <main className="main">
      <header className="topbar"><Brand /><ThemeToggle theme={theme} onChange={onThemeChange} /></header>
      <div className="content" id="main-content" tabIndex={-1}>
        {error && <div className="error global-error" role="alert"><span>{error}</span><button aria-label="Dismiss error" onClick={() => setError('')}><X size={16} /></button></div>}
        {!loading && !loadFailed && !orderingAvailable && <div className="notice migration-notice" role="status">To enable reordering and favorites, run the database update in the Calx README and reload. Your existing tracking still works.</div>}
        <div className="sr-only" role="status">{reorderNotice}</div>
        {loading ? <div className="loading-panel"><div className="loader" /> Getting things ready…</div> : loadFailed ? <div className="loading-panel">Your data could not be loaded. <button className="button subtle" onClick={() => window.location.reload()}>Try again</button></div> : <>
          {page === 'today' && <>
            <section className="page-heading today-heading heading-flex"><div><PersonalGreeting firstName={firstName} /><h1>{dailyHeading(date, today)}</h1><p>A little check-in for the things that add up.</p></div></section>
            <ProgressSummary totals={eatenTotals} goals={goals} isToday={isToday} selectedDate={date} />
            <GoalTracker progress={progress} selectedDate={date} onOpenDay={(value) => setDate(value)} />
            <section className="card diary-card" ref={diaryRef} aria-labelledby="diary-title">
              <div className="diary-heading"><h2 id="diary-title">Your food diary</h2><p>Add foods with Eat or Plan. Use the handles to reorder.</p></div>
              <FoodPicker foods={filteredFoods} search={search} setSearch={setSearch} busy={busy} orderingAvailable={orderingAvailable} onAdd={addEntry} onReorder={reorderFoods} />
              <div className="diary-columns">
                <EntryBox title="Eaten" subtitle="What you've had" kind="eaten" entries={eaten} total={eatenTotals} drafts={servingDrafts} busy={busy} orderingAvailable={orderingAvailable} onPreview={previewServings} onInvalid={() => setError('Enter a serving amount greater than 0 and no more than 1,000.')} onDropFood={dropFood} onUpdate={updateEntry} onDelete={deleteEntry} onReorder={reorderEntries} />
                <EntryBox title="Up next" subtitle="What you're planning" kind="planned" entries={planned} total={plannedTotals} drafts={servingDrafts} busy={busy} orderingAvailable={orderingAvailable} onPreview={previewServings} onInvalid={() => setError('Enter a serving amount greater than 0 and no more than 1,000.')} onDropFood={dropFood} onUpdate={updateEntry} onDelete={deleteEntry} onReorder={reorderEntries} />
              </div>
            </section>
            <section className="suggestion-card"><div className="suggestion-heading"><div className="suggestion-icon"><Sparkles size={20} /></div><div><p className="eyebrow">FOR THE REST OF YOUR DAY</p><h2>A little inspiration.</h2><p>Based on your saved foods and remaining goals.</p></div></div><div className="suggestion-list">
              {suggestions.length ? suggestions.map((food) => <div className="suggestion-item" key={food.id}><div><strong>{food.name}</strong><span>{formatNumber(food.calories)} kcal · {formatNumber(food.protein)}g protein / {food.serving}</span></div><button className="small-add" disabled={busy} onClick={() => addEntry(food, 'planned')} aria-label={`Plan ${food.name}`}><Plus size={16} /></button></div>) : <p className="suggestion-empty">{foods.length === 0 ? 'Add your usual foods to get personalized ideas here.' : 'Your eaten and planned foods cover your goals, or no saved food is a close fit.'}</p>}
            </div></section>
          </>}
          {page === 'foods' && <><section className="page-heading heading-flex"><div><h1>Made for your routine.</h1><p>Save foods you eat often and add them whenever you need.</p></div><button className="button primary" onClick={() => setEditing('new')}><Plus size={16} /> Add a food</button></section>
            <div className="card library-card"><div className="library-header"><div><h2>My foods <span className="count-badge">{foods.length}</span></h2><p>Star favorites and drag handles to reorder.</p></div><SearchBox value={search} onChange={setSearch} /></div>
              {filteredFoods.length ? <div className="library-list" data-reorder-list>{filteredFoods.map((food) => <div className="library-row" key={food.id} data-reorder-id={food.id}><ReorderHandle id={food.id} name={food.name} disabled={busy || !orderingAvailable || filteredFoods.length < 2} onReorder={reorderFoods} /><div className="food-info"><strong title={food.name}>{food.name}</strong><span title={`Per ${food.serving}`}>Per {food.serving}</span></div><div className="food-nutrients"><strong>{formatNumber(food.calories)} <small>kcal</small></strong><span>{formatNumber(food.protein)}g protein</span></div><button className={`icon-button favorite-button${food.is_favorite ? ' is-favorite' : ''}`} aria-label={`Favorite ${food.name}`} aria-pressed={food.is_favorite} title={food.is_favorite ? 'Remove from favorites' : 'Add to favorites'} disabled={busy || !orderingAvailable} onClick={() => toggleFavorite(food)}><Star size={17} fill={food.is_favorite ? 'currentColor' : 'none'} /></button><button className="icon-button edit-food-button" title={`Edit ${food.name}`} aria-label={`Edit ${food.name}`} onClick={() => setEditing(food)}><Pencil size={16} /></button><button className="icon-button delete-food-button" title={`Delete ${food.name}`} aria-label={`Delete ${food.name}`} disabled={busy} onClick={() => deleteFood(food)}><Trash2 size={16} /></button></div>)}</div> : <EmptyState title={foods.length ? 'No foods found' : 'Your library is ready'} text={foods.length ? 'Try another search.' : 'Add the foods you eat often to make tracking a breeze.'} />}
            </div></>}
          {page === 'history' && <History entries={entries} goals={goals} currentStreak={currentStreak} onSelect={(value) => { setDate(value); setPage('today') }} />}
          {page === 'settings' && <SettingsPage goals={goals} busy={busy} onSave={saveGoals} session={session} foods={foods} entries={entries} onError={setError} />}
        </>}
        <footer className={page === 'today' ? 'daily-footer' : undefined}>Made for the long run <span>✳</span> One day at a time.{page === 'today' && <p className="footer-credit">Designed &amp; developed by Ritik Balwant for a healthier and stronger <strong>you</strong></p>}</footer>
      </div>
    </main>
    <nav className="mobile-nav" aria-label="Mobile navigation">{mobileNavigation.map(({ id, label, icon: Icon }) => {
      const active = id === 'diary' ? page === 'today' && mobileDiaryActive : page === id && (id !== 'today' || !mobileDiaryActive)
      return <button key={id} className={active ? 'active' : ''} aria-current={active ? (id === 'diary' ? 'location' : 'page') : undefined} onClick={() => { if (id === 'diary') { if (navigationFrame.current !== null) { cancelAnimationFrame(navigationFrame.current); navigationFrame.current = null } setPage('today'); setMobileDiaryActive(true); setDiaryRequested(true) } else navigateToPage(id) }}><Icon size={19} /><span>{id === 'today' ? 'Today' : id === 'foods' ? 'My Foods' : label}</span></button>
    })}</nav>
    {editing && <FoodModal food={editing === 'new' ? null : editing} busy={busy} error={error} onClose={() => { setEditing(null); setError('') }} onSave={saveFood} />}
  </div>
}

export function ProgressSummary({ totals, goals, isToday, selectedDate }: { totals: Goals; goals: Goals; isToday: boolean; selectedDate: string }) {
  const bothGoalsMet = totals.calories >= goals.calories && totals.protein >= goals.protein
  const [year, month, day] = selectedDate.split('-').map(Number)
  const date = new Date(year, month - 1, day).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })
  return <section className={`card progress-summary${bothGoalsMet ? ' goals-complete' : ''}`} aria-labelledby="progress-summary-title">
    <h2 id="progress-summary-title" aria-live="polite">{isToday ? "Today's progress" : `${date}, ${year}'s progress`}</h2>
    <ProgressRow label="Calories" value={totals.calories} goal={goals.calories} unit="kcal" color="calories" />
    <ProgressRow label="Protein" value={totals.protein} goal={goals.protein} unit="g" color="protein" />
  </section>
}

function ProgressRow({ label, value, goal, unit, color }: { label: string; value: number; goal: number; unit: string; color: 'calories' | 'protein' }) {
  const percent = Math.min(100, Math.max(0, value / goal * 100))
  const reached = value >= goal
  return <div className={`progress-row ${color}`}>
    <div className="metric-header"><div className="metric-label">{label}</div><div className="metric-value">{formatNumber(value)} <span>/ {formatNumber(goal)} {unit}</span></div></div>
    <div className="progress-bar" role="progressbar" aria-label={`${label} progress`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.floor(percent)} aria-valuetext={`${formatNumber(value)} of ${formatNumber(goal)} ${unit}${reached ? ', goal reached' : ''}`}><div className="progress-fill" style={{ width: `${percent}%` }} /></div>
    <div className="metric-bottom"><span>{Math.floor(percent)}% of daily goal</span>{!reached && <strong>{formatNumber(Math.max(0, goal - value))} {unit} left</strong>}</div>
  </div>
}

export function GoalTracker({ progress, selectedDate, onOpenDay }: { progress: ReadonlyMap<string, GoalDay>; selectedDate: string; onOpenDay: (date: string) => void }) {
  const today = localDate()
  const days = useMemo(() => goalCalendarDays(progress, today), [progress, today])
  const [focusedDate, setFocusedDate] = useState(selectedDate)
  const buttons = useRef<(HTMLButtonElement | null)[]>([])
  const calendarScroll = useRef<HTMLDivElement>(null)
  const [calendarOverflows, setCalendarOverflows] = useState(false)
  const foundIndex = days.findIndex((day) => day.date === focusedDate)
  const selectedIndex = foundIndex >= 0 ? foundIndex : Math.max(0, days.findIndex((day) => day.date === today))
  const [year, month, dayOfMonth] = days[0].date.split('-').map(Number)
  const firstWeekday = new Date(year, month - 1, dayOfMonth).getDay()
  const weekCount = Math.ceil((firstWeekday + days.length) / 7)
  const gridColumns = `repeat(${weekCount}, var(--calendar-cell))`
  const months = days.reduce<{ week: number; label: string; row: number }[]>((labels, day, index) => {
    if (index !== 0 && !day.date.endsWith('-01')) return labels
    const [y, m, d] = day.date.split('-').map(Number)
    const label = new Date(y, m - 1, d).toLocaleDateString(undefined, { month: 'short' })
    const week = Math.floor((firstWeekday + index) / 7)
    const previous = labels[labels.length - 1]
    if (previous?.week === week) previous.label += ` / ${label}`
    else labels.push({ week, label, row: previous && week - previous.week < 2 && previous.row === 1 ? 2 : 1 })
    return labels
  }, [])
  const daysBothMet = days.filter((day) => day.caloriesMet && day.proteinMet).length

  useEffect(() => setFocusedDate(selectedDate), [selectedDate])

  useEffect(() => {
    const scroll = calendarScroll.current
    const button = buttons.current[selectedIndex]
    if (scroll && button) scroll.scrollLeft = Math.max(0, button.offsetLeft - scroll.clientWidth + button.offsetWidth + 12)
  }, [days[0].date])

  useEffect(() => {
    const scroll = calendarScroll.current
    if (!scroll) return
    const measure = () => setCalendarOverflows(scroll.scrollWidth > scroll.clientWidth)
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(scroll)
    if (scroll.firstElementChild) observer.observe(scroll.firstElementChild)
    return () => observer.disconnect()
  }, [days.length])

  function moveSelection(index: number, key: string) {
    const offsets: Record<string, number> = { ArrowLeft: -7, ArrowRight: 7, ArrowUp: -1, ArrowDown: 1 }
    if (!(key in offsets)) return false
    const next = index + offsets[key]
    if (next < 0 || next >= days.length || (key === 'ArrowUp' && (firstWeekday + index) % 7 === 0) || (key === 'ArrowDown' && (firstWeekday + index) % 7 === 6)) return true
    setFocusedDate(days[next].date)
    buttons.current[next]?.focus()
    return true
  }

  return <section className="card goal-tracker" aria-labelledby="goal-tracker-title">
    <div className="tracker-heading"><h2 id="goal-tracker-title">The {days.length} day picture</h2></div>
    <div className="tracker-layout">
      <div className="tracker-calendar">
        <div className="tracker-summary"><p className="tracker-counts"><strong>{daysBothMet} / {days.length}</strong> days both goals met</p><div className="tracker-date"><div className="date-switch"><button type="button" aria-label="Previous day" onClick={() => onOpenDay(shiftDate(selectedDate, -1))}><ArrowLeft size={16} /></button><label><CalendarDays size={15} /><input type="date" aria-label="Select date" value={selectedDate} onChange={(event) => { if (event.target.value) onOpenDay(event.target.value) }} /><span aria-live="polite"><span className="date-label-full">{selectedDate === today ? 'Today, ' : ''}{selectedDayLabel(selectedDate)}</span><span className="date-label-compact">{selectedDate === today ? 'Today, ' : ''}{selectedDayLabel(selectedDate, 'short')}</span></span></label><button type="button" aria-label="Next day" onClick={() => onOpenDay(shiftDate(selectedDate, 1))}><ArrowRight size={16} /></button></div></div></div>
        {calendarOverflows && <p className="calendar-scroll-hint">Scroll to explore</p>}
        <div className="calendar-scroll" ref={calendarScroll}>
          <div className="calendar-content">
            <div className="calendar-months" style={{ gridTemplateColumns: gridColumns }} aria-hidden="true">{months.map(({ week, label, row }) => <span key={week} style={{ gridColumnStart: week + 1, gridRowStart: row }}>{label}</span>)}</div>
            <div className="calendar-body">
              <div className="calendar-weekdays" aria-hidden="true">{Array.from({ length: 7 }, (_, row) => <span key={row}>{new Date(2026, 11, 20 + row).toLocaleDateString(undefined, { weekday: 'short' })}</span>)}</div>
              <div className="calendar-grid" role="grid" aria-label={`${days.length} days of goals from ${days[0].date} to ${days[days.length - 1].date}. Use arrow keys to explore days.`}>
              {Array.from({ length: 7 }, (_, row) => <div className="calendar-row" role="row" key={row} style={{ gridTemplateColumns: gridColumns }}>
                {Array.from({ length: weekCount }, (_, column) => {
                  const index = column * 7 + row - firstWeekday
                  const day = days[index]
                  if (!day) return <div role="gridcell" aria-hidden="true" key={column} />
                  const future = day.date > today
                  const met = day.caloriesMet && day.proteinMet
                  const description = `${day.date}: goal ${met ? 'met' : 'not met'}${future ? ', upcoming' : day.logged ? '' : ', no food logged'}`
                  const status = met ? 'both-met' : ''
                  return <div role="gridcell" aria-selected={day.date === selectedDate} key={day.date}><button ref={(element) => { buttons.current[index] = element }} className={`calendar-day${status ? ` ${status}` : ''}${index === selectedIndex ? ' selected' : ''}`} tabIndex={index === selectedIndex ? 0 : -1} aria-label={description} title={description} onClick={() => { setFocusedDate(day.date); onOpenDay(day.date) }} onKeyDown={(event) => { if (moveSelection(index, event.key)) event.preventDefault() }} /></div>
                })}
              </div>)}
              </div>
            </div>
          </div>
        </div>
      </div>
      <div className="tracker-details">
        <div className="calendar-legend"><span><i className="legend-seal both-met" aria-hidden="true" /> Goal met</span><span><i className="legend-seal" aria-hidden="true" /> Goal not met</span></div>
      </div>
    </div>
  </section>
}

export function EntryBox({ title, subtitle, kind, entries, total, drafts, busy, orderingAvailable, onPreview, onInvalid, onDropFood, onUpdate, onDelete, onReorder }: {
  title: string; subtitle: string; kind: EntryKind; entries: Entry[]; total: Goals; drafts: ReadonlyMap<string, number>; busy: boolean; orderingAvailable: boolean
  onPreview: (id: string, value: number | undefined) => void; onInvalid: () => void
  onDropFood: (id: string, kind: EntryKind) => void; onUpdate: (entry: Entry, changes: Partial<Pick<Entry, 'kind' | 'servings'>>) => Promise<boolean>; onDelete: (entry: Entry) => void
  onReorder: (kind: EntryKind, id: string, targetId: string) => void
}) {
  return <section className={`entry-box ${kind}`} onDragOver={(event) => event.preventDefault()} onDrop={(event) => {
    event.preventDefault()
    const raw = event.dataTransfer.getData('application/calx-food')
    if (!raw || busy) return
    onDropFood(raw, kind)
  }}><div className="box-heading"><div><h3>{title}</h3><p>{subtitle}</p></div><span className="count-badge">{entries.length}</span></div>
    <div className="entry-list" data-reorder-list>{entries.length ? entries.map((entry) => {
      const draft = drafts.get(entry.id)
      const draftIsInvalid = draft !== undefined && !validServings(draft)
      const servings = draft === undefined || draftIsInvalid ? entry.servings : draft
      const calories = formatNumber(entry.calories * servings)
      const protein = formatNumber(entry.protein * servings)
      const quantity = formatServingQuantity(entry.serving, servings)
      const quantityDescription = draftIsInvalid ? 'Enter a serving amount greater than 0 and no more than 1,000.' : `Total quantity: ${quantity}`
      async function adjustServings(amount: number, input: HTMLInputElement | null) {
        if (busy) return
        if (!validServings(servings)) { onInvalid(); return }
        const next = Math.min(1000, Math.max(0.1, Number((servings + amount).toFixed(10))))
        if (next === servings) return
        if (input) input.value = String(next)
        onPreview(entry.id, next)
        if (!await onUpdate(entry, { servings: next }) && input) input.value = String(entry.servings)
        onPreview(entry.id, undefined)
      }
      return <div className="entry-row" key={entry.id} data-reorder-id={entry.id}>
        <ReorderHandle id={entry.id} name={entry.name} disabled={busy || !orderingAvailable || entries.length < 2} onReorder={(id, targetId) => onReorder(kind, id, targetId)} />
        <div className="entry-name"><strong title={entry.name}>{entry.name}</strong><span className="entry-nutrition" title={`${calories} kcal · ${protein}g protein`} aria-label={`${calories} calories, ${protein} grams protein`}>{calories}<span className="entry-calorie-label"> kcal · </span><span className="entry-calorie-compact">cal/</span>{protein}g<span className="entry-protein-label"> protein</span></span></div>
        <div className="servings"><span className="servings-caption">Servings</span><button type="button" className="icon-button servings-step" aria-label={`Decrease servings of ${entry.name}`} title="Decrease servings" disabled={busy || draftIsInvalid || servings <= 0.1} onPointerDown={(event) => event.preventDefault()} onClick={(event) => { void adjustServings(-1, event.currentTarget.parentElement?.querySelector('input') ?? null) }}><Minus size={16} /></button><input aria-label={`Servings of ${entry.name}`} aria-describedby={`serving-quantity-${entry.id}`} aria-invalid={draftIsInvalid || undefined} type="number" inputMode="decimal" min="0.1" max="1000" step="0.1" defaultValue={entry.servings} key={`${entry.id}-${entry.servings}`} disabled={busy} onChange={(event) => onPreview(entry.id, event.currentTarget.valueAsNumber)} onBlur={async (event) => {
          const input = event.currentTarget
          const value = input.valueAsNumber
          if (!validServings(value)) {
            input.value = String(entry.servings)
            onPreview(entry.id, undefined)
            onInvalid()
            return
          }
          if (value !== entry.servings && !await onUpdate(entry, { servings: value })) input.value = String(entry.servings)
          onPreview(entry.id, undefined)
        }} /><button type="button" className="icon-button servings-step" aria-label={`Increase servings of ${entry.name}`} title="Increase servings" disabled={busy || draftIsInvalid || servings >= 1000} onPointerDown={(event) => event.preventDefault()} onClick={(event) => { void adjustServings(1, event.currentTarget.parentElement?.querySelector('input') ?? null) }}><Plus size={16} /></button><span id={`serving-quantity-${entry.id}`} className="serving-unit" title={draftIsInvalid ? quantityDescription : `Total: ${quantity}; per serving: ${entry.serving}`} aria-label={quantityDescription}>{draftIsInvalid ? '—' : `= ${quantity}`}</span><span className="serving-preview" aria-hidden="true">{draftIsInvalid ? quantityDescription : `${quantity} · ${calories} kcal · ${protein}g protein`}</span></div>
        <div className="entry-actions">{kind === 'planned' && <button className="icon-button complete-button" title="Mark as eaten" aria-label={`Mark ${entry.name} as eaten`} disabled={busy} onClick={() => onUpdate(entry, { kind: 'eaten' })}><Check size={16} /></button>}<button className="icon-button" title={`Remove ${entry.name}`} aria-label={`Remove ${entry.name}`} disabled={busy} onClick={() => onDelete(entry)}><X size={16} /></button></div>
      </div>
    }) : <div className="drop-empty" role="status" aria-label={kind === 'eaten' ? 'No eaten foods' : 'No planned foods'} />}</div>
    <div className="box-total"><span>{kind === 'eaten' ? 'EATEN' : 'PLANNED'} TOTAL</span><strong>{formatNumber(total.calories)} <small>kcal</small> <i>·</i> {formatNumber(total.protein)} <small>g protein</small></strong></div>
  </section>
}

function SearchBox({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  return <label className="search-box"><Search size={16} /><input aria-label="Search foods" placeholder="Search foods..." value={value} onChange={(e) => onChange(e.target.value)} /></label>
}

export function FoodPicker({ foods, search, setSearch, busy, orderingAvailable, onAdd, onReorder }: { foods: Food[]; search: string; setSearch: (value: string) => void; busy: boolean; orderingAvailable: boolean; onAdd: (food: Food, kind: EntryKind) => void; onReorder: (id: string, targetId: string) => void }) {
  return <aside className="food-picker"><SearchBox value={search} onChange={setSearch} /><div className="picker-list" data-reorder-list>{foods.length ? foods.map((food) => <div className="picker-food" key={food.id} data-reorder-id={food.id}><ReorderHandle id={food.id} name={food.name} disabled={busy || !orderingAvailable || foods.length < 2} onReorder={onReorder} /><div className="picker-food-info" draggable onDragStart={(event) => event.dataTransfer.setData('application/calx-food', food.id)}><strong>{food.name}{food.is_favorite && <Star className="favorite-mark" size={14} fill="currentColor" aria-label="Favorite" />}</strong><span>{formatNumber(food.calories)} kcal · {formatNumber(food.protein)}g protein / {food.serving}</span></div><div className="picker-actions"><button className="button primary" disabled={busy} onClick={() => onAdd(food, 'eaten')} aria-label={`Add ${food.name} to eaten`} title="Add to eaten">Eat</button><button className="button subtle" disabled={busy} onClick={() => onAdd(food, 'planned')} aria-label={`Add ${food.name} to planned`} title="Add to planned">Plan</button></div></div>) : <p className="picker-empty">{search ? 'No matching foods.' : 'Add your first food in My foods to get started.'}</p>}</div></aside>
}

function EmptyState({ title, text }: { title: string; text: string }) {
  return <div className="empty-state"><div><UtensilsCrossed size={20} /></div><h3>{title}</h3><p>{text}</p></div>
}

function FoodModal({ food, busy, error, onClose, onSave }: { food: Food | null; busy: boolean; error: string; onClose: () => void; onSave: (food: FoodInput) => Promise<boolean> }) {
  const [form, setForm] = useState<FoodInput>(() => food ? { name: food.name, serving: food.serving, calories: food.calories, protein: food.protein } : emptyFood)
  const [validation, setValidation] = useState('')
  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!form.name.trim() || !form.serving.trim() || !Number.isFinite(form.calories) || !Number.isFinite(form.protein) || form.calories < 0 || form.protein < 0) {
      setValidation('Enter a name, serving, and valid non-negative nutrition values.')
      return
    }
    await onSave({ ...form, name: form.name.trim(), serving: form.serving.trim() })
  }
  return <div className="modal-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget && !busy) onClose() }}><div className="modal" role="dialog" aria-modal="true" aria-labelledby="food-modal-title"><div className="modal-heading"><div><p className="eyebrow">YOUR FOOD LIBRARY</p><h2 id="food-modal-title">{food ? 'Edit food' : 'Add a food'}</h2><p>Nutrition values are for one serving.</p></div><button className="icon-button" aria-label="Close" disabled={busy} onClick={onClose}><X size={19} /></button></div><form onSubmit={submit} className="form-stack"><label>Food name<input autoFocus required maxLength={100} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="e.g. Greek yogurt" /></label><label>Serving size<input required maxLength={80} value={form.serving} onChange={(e) => setForm({ ...form, serving: e.target.value })} placeholder="e.g. 1 bowl or 100 g" /></label><div className="form-grid"><label>Calories (kcal)<input type="number" min="0" step="any" required value={form.calories} onChange={(e) => setForm({ ...form, calories: e.target.valueAsNumber })} /></label><label>Protein (g)<input type="number" min="0" step="any" required value={form.protein} onChange={(e) => setForm({ ...form, protein: e.target.valueAsNumber })} /></label></div>{validation && <div className="error" role="alert">{validation}</div>}{error && <div className="error" role="alert">{error}</div>}<div className="modal-actions"><button type="button" className="button subtle" disabled={busy} onClick={onClose}>Cancel</button><button className="button primary" disabled={busy}>{busy ? 'Saving…' : 'Save food'}</button></div></form></div></div>
}

function History({ entries, goals, currentStreak, onSelect }: { entries: Entry[]; goals: Goals; currentStreak: number; onSelect: (date: string) => void }) {
  const today = localDate()
  const first = shiftDate(today, -364)
  const days = useMemo(() => {
    const grouped = new Map<string, Entry[]>()
    entries.filter((entry) => entry.kind === 'eaten' && entry.date >= first && entry.date <= today).forEach((entry) => grouped.set(entry.date, [...(grouped.get(entry.date) ?? []), entry]))
    return [...grouped.entries()].sort(([a], [b]) => b.localeCompare(a))
  }, [entries, first, today])
  return <><section className="page-heading"><h1>Every day adds up.</h1><p>Your logged days from the last 365 days. Select a day to see its diary.</p></section><div className="history-summary"><div className="card"><span>LOGGED DAYS</span><strong>{days.length}</strong><p>in the last 365 days</p></div><div className="card"><span>CURRENT GOAL STREAK</span><strong>{currentStreak} <small>{currentStreak === 1 ? 'day' : 'days'}</small></strong><p>both daily goals met</p></div></div><div className="card history-card"><div className="library-header"><div><h2>Your history</h2><p>Most recent days first</p></div></div>{days.length ? days.map(([date, dayEntries]) => { const sum = totals(dayEntries); return <button className="history-row" key={date} onClick={() => onSelect(date)}><span className="history-calendar"><CalendarDays size={17} /></span><span className="history-date"><strong>{prettyDate(date)}</strong><small>{date}</small></span><span className="history-totals"><strong>{formatNumber(sum.calories)} kcal <small>/ {formatNumber(goals.calories)} kcal</small></strong><span>{formatNumber(sum.protein)}g protein</span></span><ChevronRight size={17} /></button> }) : <EmptyState title="Your story starts here" text="Log your first food and your progress will appear here." />}</div></>
}

export function AccountName({ firstName }: { firstName: string }) {
  const [name, setName] = useState(firstName)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [saved, setSaved] = useState(false)
  useEffect(() => setName(firstName), [firstName])
  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!supabase) return
    const trimmed = name.trim()
    if (!trimmed) { setError('Enter your first name.'); return }
    setBusy(true); setError(''); setSaved(false)
    try {
      const { error } = await supabase.auth.updateUser({ data: { first_name: trimmed } })
      if (error) throw error
      setName(trimmed)
      setSaved(true)
    } catch (error) { setError(message(error)) }
    finally { setBusy(false) }
  }
  return <form className="form-stack account-form" onSubmit={submit}><label>First name<input type="text" autoComplete="given-name" maxLength={50} required value={name} onChange={(event) => { setName(event.target.value); setSaved(false) }} /></label>{error && <div className="error" role="alert">{error}</div>}{saved && <div className="notice" role="status">First name saved.</div>}<button className="button subtle" disabled={busy}>{busy ? 'Saving…' : 'Save name'}</button></form>
}

export function SettingsPage({ goals, busy, onSave, session, foods, entries, onError }: { goals: Goals; busy: boolean; onSave: (goals: Goals) => void; session: Session; foods: Food[]; entries: Entry[]; onError: (message: string) => void }) {
  const [form, setForm] = useState(goals)
  const [validation, setValidation] = useState('')
  const firstName = typeof session.user.user_metadata?.first_name === 'string' ? session.user.user_metadata.first_name.trim() : ''
  useEffect(() => setForm(goals), [goals])
  function submit(event: FormEvent) {
    event.preventDefault()
    if (!Number.isFinite(form.calories) || !Number.isFinite(form.protein) || form.calories <= 0 || form.protein <= 0) { setValidation('Both goals must be greater than zero.'); return }
    setValidation(''); onSave(form)
  }
  function download() {
    const blob = new Blob([JSON.stringify({ version: 1, exportedAt: new Date().toISOString(), goals, foods, entries }, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a'); link.href = url; link.download = `calx-backup-${localDate()}.json`; link.click()
    URL.revokeObjectURL(url)
  }
  return <><section className="page-heading"><h1>Make Calx yours.</h1><p>Adjust your goals and keep a copy of your data.</p></section><div className="settings-grid"><section className="card settings-card"><div className="settings-icon"><Target size={19} /></div><h2>Daily goals</h2><p>Choose the numbers that work for you. These apply to all days shown in Calx.</p><form className="form-stack" onSubmit={submit}><label>Calories per day (kcal)<input type="number" min="1" step="any" required value={form.calories} onChange={(e) => setForm({ ...form, calories: e.target.valueAsNumber })} /></label><label>Protein per day (g)<input type="number" min="1" step="any" required value={form.protein} onChange={(e) => setForm({ ...form, protein: e.target.valueAsNumber })} /></label>{validation && <div className="error" role="alert">{validation}</div>}<button className="button primary" disabled={busy}>Save goals</button></form></section><section className="card settings-card"><div className="settings-icon peach"><ArrowDownToLine size={19} /></div><h2>Your data</h2><p>Download your foods, diary entries, and current goals as a JSON backup. Keep it somewhere safe.</p><button className="button subtle" onClick={download}><ArrowDownToLine size={16} /> Download backup</button><div className="settings-divider" /><h3>Signed in as</h3><div className="account-details"><p>Name - {firstName || 'Not set'}</p><p>Email - {session.user.email || 'Not set'}</p></div><AccountName firstName={firstName} /><button className="text-button signout-link" onClick={async () => { const { error } = await supabase!.auth.signOut(); if (error) onError(error.message) }}><LogOut size={15} /> Sign out</button></section></div></>
}

export default App
