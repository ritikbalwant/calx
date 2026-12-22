import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Session } from '@supabase/supabase-js'
import App, { AccountName, AuthScreen, dailyHeading, PasswordRecoveryScreen, PersonalGreeting, SettingsPage } from './App'

vi.mock('./supabase', () => ({ supabase: null }))

describe('theme preference', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('defaults to light even when the device prefers dark', () => {
    vi.stubGlobal('localStorage', { getItem: () => null })
    vi.stubGlobal('window', { matchMedia: () => ({ matches: true }) })
    const html = renderToStaticMarkup(<App />)
    expect(html).toContain('aria-label="Switch to dark mode"')
    expect(html).toMatch(/class="theme-toggle"[^>]*><svg[^>]*lucide-moon/)
    expect(html).not.toContain('>Dark mode</span>')
  })

  it('preserves a saved dark preference', () => {
    vi.stubGlobal('localStorage', { getItem: () => 'dark' })
    const html = renderToStaticMarkup(<App />)
    expect(html).toContain('aria-label="Switch to light mode"')
    expect(html).toMatch(/class="theme-toggle"[^>]*><svg[^>]*lucide-sun/)
    expect(html).not.toContain('>Light mode</span>')
  })
})

describe('account screens', () => {
  it('greets the saved name and handles a missing name', () => {
    expect(renderToStaticMarkup(<PersonalGreeting firstName="  Ritik  " />)).toBe('<p class="today-greeting"><span>Ritik</span>,</p>')
    expect(renderToStaticMarkup(<PersonalGreeting firstName="  " />)).toBe('')
  })

  it.each([
    ['2027-01-09', 'Let’s look back at your day.'],
    ['2027-01-10', 'Let’s take it one day at a time.'],
    ['2027-01-11', 'Let’s plan for the day ahead.'],
  ])('uses cohesive copy for %s', (date, expected) => {
    expect(dailyHeading(date, '2027-01-10')).toBe(expected)
  })

  it('offers password recovery from sign-in', () => {
    const html = renderToStaticMarkup(<AuthScreen theme="light" onThemeChange={() => {}} />)
    expect(html).toContain('Forgot password?')
    expect(html).toContain('A little more clarity for your everyday nutrition.')
    expect(html).toMatch(/<button[^>]*aria-label="Refresh Calx"/)
  })

  it('asks for and confirms a new password', () => {
    const html = renderToStaticMarkup(<PasswordRecoveryScreen theme="light" onThemeChange={() => {}} onComplete={() => {}} />)
    expect(html).toContain('Set a new password.')
    expect(html).toContain('New password')
    expect(html).toContain('Confirm password')
    expect(html).toContain('Save password')
  })

  it('shows the saved first name for editing', () => {
    const html = renderToStaticMarkup(<AccountName firstName="Alex" />)
    expect(html).toContain('First name')
    expect(html).toContain('value="Alex"')
    expect(html).toContain('Save name')
  })

  it.each([
    ['Alex', 'Name - Alex'],
    ['', 'Name - Not set'],
  ])('shows the signed-in account details for first name %s', (firstName, expectedName) => {
    const session = { user: { email: 'test@test.com', user_metadata: { first_name: firstName } } } as unknown as Session
    const html = renderToStaticMarkup(<SettingsPage goals={{ calories: 2000, protein: 120 }} busy={false} onSave={() => {}} session={session} foods={[]} entries={[]} onError={() => {}} />)
    expect(html).toContain(expectedName)
    expect(html).toContain('Email - test@test.com')
    expect(html).toContain('Save name')
  })
})
