import { useCallback, useEffect, useState } from 'react'

// Persists a value to localStorage as it changes. `initial` must be a stable reference.
export default function useDraft(key, initial) {
  const [value, setValue] = useState(() => {
    try {
      const raw = localStorage.getItem(key)
      return raw == null ? initial : JSON.parse(raw)
    } catch { return initial }
  })
  const [savedAt, setSavedAt] = useState(null)

  useEffect(() => {
    const t = setTimeout(() => {
      const json = JSON.stringify(value)
      try {
        if (json === JSON.stringify(initial)) localStorage.removeItem(key)
        else { localStorage.setItem(key, json); setSavedAt(Date.now()) }
      } catch { /* storage full or blocked: the draft just is not persisted */ }
    }, 300)
    return () => clearTimeout(t)
  }, [key, value, initial])

  const clear = useCallback(() => {
    try { localStorage.removeItem(key) } catch { /* nothing to clear */ }
    setValue(initial); setSavedAt(null)
  }, [key, initial])

  return [value, setValue, clear, savedAt]
}
