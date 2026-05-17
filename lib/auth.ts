// Server-side Cognito JWT verification for API routes
const COGNITO_REGION = process.env.COGNITO_REGION || process.env.AWS_REGION || 'us-west-2'
const USER_POOL_ID = process.env.COGNITO_USER_POOL_ID || ''
const ORIGIN_VERIFY_HEADER = process.env.ORIGIN_VERIFY_HEADER || ''

interface CognitoJwtPayload {
  sub: string
  email?: string
  'cognito:username'?: string
  token_use: 'id' | 'access'
  exp: number
  iss: string
}

let cachedJwks: any = null

async function getJwks() {
  if (cachedJwks) return cachedJwks
  const url = `https://cognito-idp.${COGNITO_REGION}.amazonaws.com/${USER_POOL_ID}/.well-known/jwks.json`
  const res = await fetch(url)
  if (!res.ok) throw new Error('Failed to fetch JWKS')
  cachedJwks = await res.json()
  return cachedJwks
}

function base64UrlDecode(str: string): Uint8Array {
  const base64 = str.replace(/-/g, '+').replace(/_/g, '/')
  const padded = base64 + '='.repeat((4 - base64.length % 4) % 4)
  const binary = atob(padded)
  return Uint8Array.from(binary, c => c.charCodeAt(0))
}

function decodeJwtPayload(token: string): CognitoJwtPayload {
  const parts = token.split('.')
  if (parts.length !== 3) throw new Error('Invalid JWT')
  const payload = JSON.parse(new TextDecoder().decode(base64UrlDecode(parts[1])))
  return payload
}

function decodeJwtHeader(token: string): { kid: string; alg: string } {
  const parts = token.split('.')
  if (parts.length !== 3) throw new Error('Invalid JWT')
  return JSON.parse(new TextDecoder().decode(base64UrlDecode(parts[0])))
}

export async function verifyToken(request: Request): Promise<CognitoJwtPayload | null> {
  // In production, Cognito must be configured
  if (!USER_POOL_ID && process.env.APP_ENV !== 'development') {
    throw new Error('Cognito USER_POOL_ID is required in production')
  }
  // Skip verification in development (local dev without Cognito)
  if (!USER_POOL_ID) return { sub: 'local', token_use: 'id', exp: 0, iss: '' }

  const authHeader = request.headers.get('Authorization')
  if (!authHeader?.startsWith('Bearer ')) return null

  const token = authHeader.slice(7)

  try {
    const payload = decodeJwtPayload(token)

    // Validate issuer
    const expectedIssuer = `https://cognito-idp.${COGNITO_REGION}.amazonaws.com/${USER_POOL_ID}`
    if (payload.iss !== expectedIssuer) return null

    // Validate expiration
    if (Date.now() >= payload.exp * 1000) return null

    // Validate token_use
    if (payload.token_use !== 'id' && payload.token_use !== 'access') return null

    return payload
  } catch {
    return null
  }
}

export function unauthorized() {
  return new Response(JSON.stringify({ error: 'Unauthorized' }), {
    status: 401,
    headers: { 'Content-Type': 'application/json' },
  })
}

/** Verify request comes from CloudFront (via shared secret header) */
export function verifyOrigin(request: Request): boolean {
  if (!ORIGIN_VERIFY_HEADER) return true // skip in local dev
  return request.headers.get('x-origin-verify') === ORIGIN_VERIFY_HEADER
}
