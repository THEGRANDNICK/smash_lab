import { useState } from 'react'
import { connect, forgetToken, getToken } from '../lib/githubStore'

/** Whether this browser holds a GitHub token. GitHub itself decides on every save what the token may do. */
export function useAdminAuth(): { connected: boolean; signIn: (token: string) => Promise<void>; signOut: () => void } {
  const [connected, setConnected] = useState(() => getToken() !== null)
  return {
    connected,
    // Throws when GitHub refuses the token; the form shows why.
    signIn: async (token) => {
      await connect(token)
      setConnected(true)
    },
    signOut: () => {
      forgetToken()
      setConnected(false)
    },
  }
}
