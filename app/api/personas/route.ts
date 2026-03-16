import { NextResponse } from 'next/server'
import { generatePersonas } from '@/lib/bedrock'
import { verifyToken, unauthorized } from '@/lib/auth'

export async function POST(request: Request) {
  const user = await verifyToken(request)
  if (!user) return unauthorized()

  try {
    const { concept } = await request.json()
    
    const personas = await generatePersonas(concept)
    
    return NextResponse.json({ personas })
  } catch (error) {
    console.error('Error generating personas:', error)
    return NextResponse.json({ error: (error as Error).message }, { status: 500 })
  }
}
