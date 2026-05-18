import { NextResponse } from 'next/server'
import { v4 as uuidv4 } from 'uuid'
import { generateConcepts } from '@/lib/bedrock'
import { verifyToken, unauthorized } from '@/lib/auth'

export async function POST(request: Request) {
  const user = await verifyToken(request)
  if (!user) return unauthorized()

  try {
    const { category, positioning, count } = await request.json()
    const sessionId = uuidv4()
    
    const concepts = await generateConcepts(category, positioning, count || 4)
    
    return NextResponse.json({ sessionId, concepts })
  } catch (error) {
    console.error('Error generating concepts:', error)
    return NextResponse.json({ error: (error as Error).message }, { status: 500 })
  }
}
