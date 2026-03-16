// Authenticated fetch wrapper — injects Cognito token from localStorage
// Uses runtime config (no build-time env vars needed)

let cachedPool: any = null

async function getPool() {
  if (cachedPool) return cachedPool
  const { CognitoUserPool } = await import('amazon-cognito-identity-js')
  const res = await fetch('/api/config')
  const config = await res.json()
  if (!config.userPoolId || !config.clientId) return null
  cachedPool = new CognitoUserPool({
    UserPoolId: config.userPoolId,
    ClientId: config.clientId,
  })
  return cachedPool
}

function getIdToken(pool: any): string | null {
  if (!pool) return null
  const user = pool.getCurrentUser()
  if (!user) return null
  let token: string | null = null
  user.getSession((err: Error | null, session: any) => {
    if (!err && session?.isValid()) {
      token = session.getIdToken().getJwtToken()
    }
  })
  return token
}

export async function authFetch(url: string, init: RequestInit = {}): Promise<Response> {
  const pool = await getPool()
  const token = getIdToken(pool)
  const headers = new Headers(init.headers)
  headers.set('Content-Type', 'application/json')
  if (token) headers.set('Authorization', `Bearer ${token}`)
  return fetch(url, { ...init, headers })
}
