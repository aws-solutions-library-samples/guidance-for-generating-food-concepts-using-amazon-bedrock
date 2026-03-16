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
    console.error('Error generating packaging:', error)
    return NextResponse.json({ error: (error as Error).message }, { status: 500 })
  }
}
