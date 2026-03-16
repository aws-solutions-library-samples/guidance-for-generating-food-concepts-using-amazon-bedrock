export const dynamic = 'force-dynamic'

export async function GET() {
  return Response.json({
    userPoolId: process.env.COGNITO_USER_POOL_ID || '',
    clientId: process.env.COGNITO_CLIENT_ID || '',
    region: process.env.COGNITO_REGION || process.env.AWS_REGION || 'us-west-2',
  })
}
