'use client'

import { THEME_COOKIE, type Theme } from '@/lib/theme'
import { Icon } from './icon'

// The switch between light and dark in the top bar of every page (HubFrame), left of the
// profile's initials, or in their place where there are none (the project ",create hub v2",
// Spec 21.1): a moon in the light, a sun in the dark, in ink, neither red nor blue. Until it is
// pressed the hub follows the device's setting; pressing it turns to the other of what shows,
// and keeps that in a cookie for a year, which the root layout reads. Which icon and which
// name show follows what shows by CSS (the `dark:` variant of app/globals.css), so the page
// renders the same either way.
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
      className="grid size-[38px] flex-none cursor-pointer place-items-center rounded-full text-xl text-ink hover:bg-paper-2"
      data-testid="theme-switch"
    >
      <span className="contents dark:hidden" title="Dark mode">
        <Icon name="moon" />
        <span className="sr-only">Dark mode</span>
      </span>
      <span className="hidden dark:contents" title="Light mode">
        <Icon name="sun" />
        <span className="sr-only">Light mode</span>
      </span>
    </button>
  )
}
