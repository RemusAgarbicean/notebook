/** The Node fill palette. A Node stores the name; the shades live only here. */
const FILLS = {
  grey: { light: '#e4e4e7', dark: '#52525b' },
  red: { light: '#fecaca', dark: '#991b1b' },
  orange: { light: '#fed7aa', dark: '#9a3412' },
  green: { light: '#bbf7d0', dark: '#166534' },
  blue: { light: '#bfdbfe', dark: '#1e40af' },
  purple: { light: '#e9d5ff', dark: '#6b21a8' },
} as const

export type FillName = keyof typeof FILLS
export const FILL_NAMES = Object.keys(FILLS) as FillName[]

/** A color of the user's own, picked with the full color picker: `#rrggbb`. It looks the same in both themes. */
export type CustomColor = `#${string}`
export const isCustomColor = (value: unknown): value is CustomColor => typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value)
/** What a Node or Frame stores as its fill. */
export type Fill = FillName | CustomColor

/** Dark or light text, whichever reads better on `hex`. */
export function textOn(hex: CustomColor): string {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
  // WCAG relative luminance; 0.18 is where black and white text have about the same contrast.
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.18 ? '#18181b' : '#fafafa'
}

/** The fill as one #rrggbb, for a color picker to start from: a palette fill's light shade, or white for none. */
export const fillHex = (fill: unknown): CustomColor =>
  isCustomColor(fill) ? fill : typeof fill === 'string' && Object.hasOwn(FILLS, fill) ? FILLS[fill as FillName].light : '#ffffff'

/**
 * The CSS variables for a fill: both shades, so CSS picks one by theme and the
 * PNG export can force the light one. A custom color is both shades, with text that reads on it.
 * Empty for no fill or an unknown name.
 */
export function fillVars(name: unknown): Record<string, string> {
  if (isCustomColor(name)) return { '--fill-light': name, '--fill-dark': name, '--fill-text': textOn(name) }
  if (typeof name !== 'string' || !Object.hasOwn(FILLS, name)) return {}
  const { light, dark } = FILLS[name as FillName]
  return { '--fill-light': light, '--fill-dark': dark }
}
