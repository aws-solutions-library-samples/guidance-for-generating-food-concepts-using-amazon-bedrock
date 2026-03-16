import { NextResponse } from 'next/server'
import { generateExportBundle } from '@/lib/export'
import { verifyToken, unauthorized } from '@/lib/auth'

export async function POST(request: Request) {
  const user = await verifyToken(request)
  if (!user) return unauthorized()

  try {
    const { sessionId } = await request.json()
    
    const downloadUrl = await generateExportBundle(sessionId)
    
    return NextResponse.json({ downloadUrl })
  } catch (error) {
    console.error('Error generating export:', error)
    return NextResponse.json({ error: (error as Error).message }, { status: 500 })
  }
}
