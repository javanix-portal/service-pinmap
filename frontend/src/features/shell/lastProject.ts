const KEY = 'pinmap.lastProject'

/** The project that was open last, so that `/` can open it again. Storage can be missing or blocked: then there is none. */
export function rememberLastProject(id: string): void {
  try {
    localStorage.setItem(KEY, id)
  } catch {
    // nothing to remember it in
  }
}

export function lastProject(): string | null {
  try {
    return localStorage.getItem(KEY)
  } catch {
    return null
  }
}
