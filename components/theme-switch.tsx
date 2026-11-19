'use client'

import { THEME_COOKIE, type Theme } from '@/lib/theme'

// The switch between light and dark at the foot of every page (HubFrame). Until it is pressed
// the hub follows the device's setting; pressing it turns to the other of what shows, and keeps
// that in a cookie for a year, which the root layout reads. Its words follow what shows by CSS
// (the `dark:` variant of app/globals.css), so the page renders the same either way.
export function ThemeSwitch() {
  function toggle() {
    const root = document.documentElement
    const shown =
      root.dataset.theme ?? (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')
    const next: Theme = shown === 'dark' ? 'light' : 'dark'
    root.dataset.theme = next
    document.cookie = `${THEME_COOKIE}=${next}; path=/; max-age=31536000; samesite=lax`
  }
  return (
    <button
      type="button"
      onClick={toggle}
      className="cursor-pointer text-sm text-muted hover:text-ink hover:underline"
      data-testid="theme-switch"
    >
      <span className="dark:hidden">Dark mode</span>
      <span className="hidden dark:inline">Light mode</span>
    </button>
  )
}
