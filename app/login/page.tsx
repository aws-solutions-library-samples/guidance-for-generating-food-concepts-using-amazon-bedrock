'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { useAuth } from '@/lib/auth-context'

type Mode = 'signIn' | 'newPassword'

export default function LoginPage() {
  const { signIn, completeNewPassword } = useAuth()
  const router = useRouter()
  const [mode, setMode] = useState<Mode>('signIn')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      const { newPasswordRequired } = await signIn(email, password)
      if (newPasswordRequired) {
        setMode('newPassword')
      } else {
        router.push('/demo')
      }
    } catch (err: any) {
      setError(err.message || 'Sign in failed')
    } finally {
      setLoading(false)
    }
  }

  const handleNewPassword = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      await completeNewPassword(newPassword)
      router.push('/demo')
    } catch (err: any) {
      setError(err.message || 'Password change failed')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <div className="card" style={{ maxWidth: 400, width: '100%' }}>
        <h2 style={{ textAlign: 'center', marginBottom: '1.5rem', fontSize: '1.5rem', fontWeight: 700 }}>
          🧪 The Food Lab
        </h2>

        {error && (
          <div style={{ background: 'rgba(239,68,68,0.15)', border: '1px solid rgba(239,68,68,0.3)', borderRadius: 8, padding: '0.75rem', marginBottom: '1rem', color: '#fca5a5', fontSize: '0.875rem' }}>
            {error}
          </div>
        )}

        {mode === 'signIn' && (
          <form onSubmit={handleSignIn}>
            <label htmlFor="signin-email" style={{ fontSize: '0.75rem', color: '#94a3b8', marginBottom: 4, display: 'block' }}>Email</label>
            <input id="signin-email" type="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="you@example.com" required autoComplete="email" />
            <label htmlFor="signin-password" style={{ fontSize: '0.75rem', color: '#94a3b8', marginBottom: 4, display: 'block' }}>Password</label>
            <input id="signin-password" type="password" value={password} onChange={e => setPassword(e.target.value)} placeholder="Password" required autoComplete="current-password" />
            <button className="btn btn-primary" type="submit" disabled={loading} style={{ width: '100%', marginTop: 8 }}>
              {loading ? 'Signing in...' : 'Sign In'}
            </button>
            <p style={{ textAlign: 'center', marginTop: '1rem', fontSize: '0.8rem', color: '#64748b' }}>
              Contact your administrator for account access.
            </p>
          </form>
        )}

        {mode === 'newPassword' && (
          <form onSubmit={handleNewPassword}>
            <p style={{ fontSize: '0.875rem', color: '#94a3b8', marginBottom: '1rem' }}>
              Please set a new password to continue.
            </p>
            <label htmlFor="new-password" style={{ fontSize: '0.75rem', color: '#94a3b8', marginBottom: 4, display: 'block' }}>New Password</label>
            <input id="new-password" type="password" value={newPassword} onChange={e => setNewPassword(e.target.value)} placeholder="Min 8 chars, upper + lower + number" required autoComplete="new-password" />
            <button className="btn btn-primary" type="submit" disabled={loading} style={{ width: '100%', marginTop: 8 }}>
              {loading ? 'Setting password...' : 'Set Password'}
            </button>
          </form>
        )}
      </div>
    </div>
  )
}
