import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import App from './App'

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
