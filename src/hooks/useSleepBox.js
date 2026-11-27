import { useCallback, useEffect, useState } from 'react'
import { supabase, isSupabaseConfigured } from '../services/supabase.js'

// Every panel (Box, Analytics, Comparator, Simulator) mounts its own
// useSleepBox instance. A mutation in one instance notifies all of them so
// every panel refetches without a page reload.
const boxListeners = new Set()

function notifyBoxChanged() {
  boxListeners.forEach((listener) => listener())
}

export function useSleepBox(userId) {
  const [box, setBox] = useState([])
  const [loading, setLoading] = useState(Boolean(isSupabaseConfigured && userId))
  const [error, setError] = useState(null)
  const [refreshToken, setRefreshToken] = useState(0)

  useEffect(() => {
    const listener = () => setRefreshToken((token) => token + 1)
    boxListeners.add(listener)
    return () => {
      boxListeners.delete(listener)
    }
  }, [])

  const refresh = useCallback(() => notifyBoxChanged(), [])

  useEffect(() => {
    if (!isSupabaseConfigured || !userId) return undefined

    let cancelled = false

    supabase
      .from('user_sleep_box')
      .select('*, species:sleep_pokemon_species(*)')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .then(({ data, error: fetchError }) => {
        if (cancelled) return
        if (fetchError) {
          setError(fetchError.message)
        } else {
          setBox(data ?? [])
          setError(null)
        }
        setLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [userId, refreshToken])

  const addPokemon = useCallback(
    async (entry) => {
      const { error: insertError } = await supabase
        .from('user_sleep_box')
        .insert({ ...entry, user_id: userId })
      if (insertError) return { error: insertError }
      refresh()
      return { error: null }
    },
    [userId, refresh],
  )

  const updatePokemon = useCallback(
    async (id, patch) => {
      const { error: updateError } = await supabase
        .from('user_sleep_box')
        .update(patch)
        .eq('id', id)
        .eq('user_id', userId)
      if (updateError) return { error: updateError }
      refresh()
      return { error: null }
    },
    [userId, refresh],
  )

  const removePokemon = useCallback(
    async (id) => {
      const { error: deleteError } = await supabase
        .from('user_sleep_box')
        .delete()
        .eq('id', id)
        .eq('user_id', userId)
      if (deleteError) return { error: deleteError }
      refresh()
      return { error: null }
    },
    [userId, refresh],
  )

  return { box, loading, error, addPokemon, updatePokemon, removePokemon, refresh }
}
