import { NextResponse } from 'next/server'
import { generatePackaging } from '@/lib/bedrock'
import { verifyToken, unauthorized } from '@/lib/auth'

export async function POST(request: Request) {
  const user = await verifyToken(request)
  if (!user) return unauthorized()

  try {
    const { sessionId, concept, persona } = await request.json()
    
    const packaging = await generatePackaging(sessionId, concept, persona)
    
    return NextResponse.json({ packaging })
  } catch (error) {
    const errMsg = error instanceof Error ? error.message : String(error)
    const errStack = error instanceof Error ? error.stack : ''
    console.log('[PACKAGING_ERROR]', errMsg, errStack)
    return NextResponse.json({ error: errMsg }, { status: 500 })
  }
}
