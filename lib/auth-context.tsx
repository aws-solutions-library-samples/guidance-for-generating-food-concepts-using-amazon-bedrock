'use client'

import { createContext, useContext, useState, useEffect, useCallback, useRef, ReactNode } from 'react'
import { CognitoUserPool, CognitoUser, AuthenticationDetails, CognitoUserSession, CognitoUserAttribute } from 'amazon-cognito-identity-js'

interface CognitoConfig {
  userPoolId: string
  clientId: string
  region: string
}

interface AuthState {
  isAuthenticated: boolean
  isLoading: boolean
  user: { email: string; sub: string } | null
  idToken: string | null
  signIn: (email: string, password: string) => Promise<{ newPasswordRequired: boolean }>
  signUp: (email: string, password: string) => Promise<{ userConfirmed: boolean }>
  confirmSignUp: (email: string, code: string) => Promise<void>
  completeNewPassword: (newPassword: string) => Promise<void>
  signOut: () => void
  getAuthHeaders: () => Record<string, string>
}

const AuthContext = createContext<AuthState | null>(null)

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within AuthProvider')
  return ctx
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [isLoading, setIsLoading] = useState(true)
  const [user, setUser] = useState<{ email: string; sub: string } | null>(null)
  const [idToken, setIdToken] = useState<string | null>(null)
  const poolRef = useRef<CognitoUserPool | null>(null)

  const extractUser = (session: CognitoUserSession) => {
    const payload = session.getIdToken().decodePayload()
    setUser({ email: payload.email || payload['cognito:username'], sub: payload.sub })
    setIdToken(session.getIdToken().getJwtToken())
  }

  // Fetch Cognito config at runtime, then check for existing session
  useEffect(() => {
    async function init() {
      try {
        const res = await fetch('/api/config')
        const config: CognitoConfig = await res.json()
        if (!config.userPoolId || !config.clientId) {
          setIsLoading(false)
          return
        }
        const pool = new CognitoUserPool({
          UserPoolId: config.userPoolId,
          ClientId: config.clientId,
        })
        poolRef.current = pool

        const cognitoUser = pool.getCurrentUser()
        if (cognitoUser) {
          cognitoUser.getSession((err: Error | null, session: CognitoUserSession | null) => {
            if (!err && session?.isValid()) extractUser(session)
            setIsLoading(false)
          })
        } else {
          setIsLoading(false)
        }
      } catch {
        setIsLoading(false)
      }
    }
    init()
  }, [])

  const getPool = () => {
    if (!poolRef.current) throw new Error('Cognito not configured yet')
    return poolRef.current
  }

  const cognitoUserRef = useRef<CognitoUser | null>(null)

  const signIn = useCallback(async (email: string, password: string) => {
    const pool = getPool()
    return new Promise<{ newPasswordRequired: boolean }>((resolve, reject) => {
      const cognitoUser = new CognitoUser({ Username: email, Pool: pool })
      const authDetails = new AuthenticationDetails({ Username: email, Password: password })
      cognitoUser.authenticateUser(authDetails, {
        onSuccess: (session) => { extractUser(session); resolve({ newPasswordRequired: false }) },
        onFailure: (err) => reject(err),
        newPasswordRequired: () => {
          cognitoUserRef.current = cognitoUser
          resolve({ newPasswordRequired: true })
        },
      })
    })
  }, [])

  const completeNewPassword = useCallback(async (newPassword: string) => {
    const cognitoUser = cognitoUserRef.current
    if (!cognitoUser) throw new Error('No pending password challenge')
    return new Promise<void>((resolve, reject) => {
      cognitoUser.completeNewPasswordChallenge(newPassword, {}, {
        onSuccess: (session) => { extractUser(session); resolve() },
        onFailure: (err) => reject(err),
      })
    })
  }, [])

  const signUp = useCallback(async (email: string, password: string) => {
    const pool = getPool()
    return new Promise<{ userConfirmed: boolean }>((resolve, reject) => {
      pool.signUp(email, password, [
        new CognitoUserAttribute({ Name: 'email', Value: email }),
      ], [], (err, result) => {
        if (err) return reject(err)
        resolve({ userConfirmed: result?.userConfirmed ?? false })
      })
    })
  }, [])

  const confirmSignUp = useCallback(async (email: string, code: string) => {
    const pool = getPool()
    return new Promise<void>((resolve, reject) => {
      const cognitoUser = new CognitoUser({ Username: email, Pool: pool })
      cognitoUser.confirmRegistration(code, true, (err) => {
        if (err) return reject(err)
        resolve()
      })
    })
  }, [])

  const signOut = useCallback(() => {
    if (!poolRef.current) return
    const cognitoUser = poolRef.current.getCurrentUser()
    cognitoUser?.signOut()
    setUser(null)
    setIdToken(null)
  }, [])

  const getAuthHeaders = useCallback(() => {
    if (!idToken) return {}
    return { Authorization: `Bearer ${idToken}` }
  }, [idToken])

  return (
    <AuthContext.Provider value={{
      isAuthenticated: !!user,
      isLoading,
      user,
      idToken,
      signIn,
      signUp,
      confirmSignUp,
      completeNewPassword,
      signOut,
      getAuthHeaders,
    }}>
      {children}
    </AuthContext.Provider>
  )
}
