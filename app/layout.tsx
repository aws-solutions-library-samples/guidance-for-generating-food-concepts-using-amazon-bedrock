import './globals.css'
import { getConfig } from '@/lib/customer-config'
import { AuthProvider } from '@/lib/auth-context'

const config = getConfig()

export const metadata = {
  title: 'The Food Lab',
  description: 'Private label product development powered by AI',
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="en">
      <head>
        <link rel="icon" href="/favicon.svg" type="image/svg+xml" />
        {config.googleFont && (
          <>
            <link rel="preconnect" href="https://fonts.googleapis.com" />
            <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
            <link href={config.googleFont} rel="stylesheet" />
          </>
        )}
        <style dangerouslySetInnerHTML={{ __html: `
          :root { --font-family: ${config.fontFamily}; }
        `}} />
      </head>
      <body>
        <AuthProvider>{children}</AuthProvider>
      </body>
    </html>
  )
}
