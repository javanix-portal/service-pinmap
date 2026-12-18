import type { components } from '../../api/schema'

export type ProjectColor = components['schemas']['ProjectColor']

/** The palette of the project threads, in the order the server hands colours out. */
export const PROJECT_COLORS: readonly ProjectColor[] = [
  'red',
  'orange',
  'amber',
  'green',
  'teal',
  'blue',
  'violet',
  'pink',
]

// One shade per colour, used by everything that shows the colour of a project (the thread and the flags on the map, the dots in
// the navigation, the swatches): the map is light whatever the theme of the page is, so the shades are made for a light map.
// A dot that followed the theme of the page showed another shade than the thread (a bright yellow dot, a brown thread).
// Chosen so that every pair differs clearly (CIE76 distance of at least 38 for normal colour vision and 14 for a red-green
// deficiency, see palette.test.ts) and each one stands out from the land and the water of the basemap, with a thread
// outline of white around it. Orange is a clear orange (not a red) and amber a dark gold (not an orange); teal is blue-green
// next to the green of the land and of the "green" project.
const SHADES: Record<ProjectColor, string> = {
  red: '#b71c1c',
  orange: '#f57c00',
  amber: '#9a7b00',
  green: '#2e7d32',
  teal: '#00838f',
  blue: '#1976d2',
  violet: '#7b1fa2',
  pink: '#ec407a',
}

/** The shade of a project colour. */
export function shade(color: ProjectColor): string {
  return SHADES[color]
}
