import { NextResponse } from 'next/server'
import { refinePackaging } from '@/lib/bedrock'
import { verifyToken, unauthorized } from '@/lib/auth'

export async function POST(request: Request) {
  const user = await verifyToken(request)
  if (!user) return unauthorized()

  try {
    const { concept, persona, refinementPrompt } = await request.json()
    
    const images = await refinePackaging(concept, persona, refinementPrompt)
    
    return NextResponse.json({ images })
  } catch (error) {
    console.error('Error refining packaging:', error)
    return NextResponse.json({ error: (error as Error).message }, { status: 500 })
  }
}
