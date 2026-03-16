import { NextResponse } from 'next/server'
import { generateLabel } from '@/lib/bedrock'
import { verifyToken, unauthorized } from '@/lib/auth'

export async function POST(request: Request) {
  const user = await verifyToken(request)
  if (!user) return unauthorized()

  try {
    const { sessionId, recipe, bom, concept } = await request.json()
    
    const label = await generateLabel(recipe, bom, concept)
    
    return NextResponse.json({ label })
  } catch (error) {
    console.error('Error generating label:', error)
    return NextResponse.json({ error: (error as Error).message }, { status: 500 })
  }
}
