import { useCallback, useEffect, useState } from 'react'
import { playerName, playerToken } from '../okey/table/player'
import type { ProfileView } from '../okey/shared/protocol'

/** Ortak çip hesabı (okey, 101 ve tavla süre ödülleri aynı hesaba yazılır). */
export function useProfile() {
  const [profile, setProfile] = useState<ProfileView | null>(null)
  const [offline, setOffline] = useState(false)
  const call = useCallback(async (path: string) => {
    try {
      const response = await fetch(`/api/okey/${path}`, { method: 'POST', body: JSON.stringify({ token: playerToken(), name: playerName() }) })
      if (!response.ok) throw new Error()
      const data = await response.json() as ProfileView
      setProfile(data)
      setOffline(false)
      return data
    } catch {
      setOffline(true)
      return null
    }
  }, [])
  useEffect(() => { void call('profile') }, [call])
  return {
    profile, offline,
    refresh: () => call('profile'),
    bonus: () => call('bonus'),
    spin: () => call('cark'),
    gift: () => call('hediye'),
  }
}
export type ProfileApi = ReturnType<typeof useProfile>
