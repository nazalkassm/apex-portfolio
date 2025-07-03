import './globals.css'

export const metadata = {
  title: 'Apex Portfolio',
  description: 'Create your AI-powered portfolio',
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  )
}
