import { NextResponse } from 'next/server'
import { generateRecipeAndBOM } from '@/lib/bedrock'
import { verifyToken, unauthorized } from '@/lib/auth'

export async function POST(request: Request) {
  const user = await verifyToken(request)
  if (!user) return unauthorized()

  try {
    const { sessionId, concept, batchSize } = await request.json()
    
    const { recipe, bom } = await generateRecipeAndBOM(concept, batchSize)
    
    return NextResponse.json({ recipe, bom })
  } catch (error) {
    console.error('Error generating recipe/BOM:', error)
    return NextResponse.json({ error: (error as Error).message }, { status: 500 })
  }
}
