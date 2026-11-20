/** The cookie that keeps the choice of the switch at the foot of every page, in that browser. */
export const THEME_COOKIE = 'theme'

export type Theme = 'light' | 'dark'

/** The choice a cookie holds: none (the device's setting) unless it is one of the two. */
export const themeOf = (value: string | undefined): Theme | undefined =>
  value === 'light' || value === 'dark' ? value : undefined
