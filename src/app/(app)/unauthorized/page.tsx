// app/(app)/unauthorized/page.tsx
import Link from 'next/link'
import { ShieldAlert } from 'lucide-react'

export default function UnauthorizedPage() {
  return (
    <div className="flex flex-col items-center justify-center py-24 px-6 text-center">
      <div className="w-14 h-14 rounded-full bg-destructive/10 flex items-center justify-center mb-5">
        <ShieldAlert className="w-7 h-7 text-destructive" />
      </div>
      <h1 className="text-lg font-semibold">Access restricted</h1>
      <p className="mt-2 text-sm text-muted-foreground max-w-sm">
        Your role doesn't have access to this page. If you think this is a mistake, contact your facility admin.
      </p>
      <Link
        href="/dashboard"
        className="mt-6 inline-flex items-center gap-2 text-sm font-medium px-4 py-2.5 rounded-lg tap-target"
        style={{ background: 'hsl(var(--primary))', color: 'white' }}
      >
        Go to dashboard
      </Link>
    </div>
  )
}

// =============================================================================
// app/layout.tsx — root layout (fonts, metadata, no session logic)
// =============================================================================
// import type { Metadata } from 'next'
// import './globals.css'
//
// export const metadata: Metadata = {
//   title: { default: 'SimpleOR', template: '%s — SimpleOR' },
//   description: 'Surgical workflow accountability platform',
// }
//
// export default function RootLayout({ children }: { children: React.ReactNode }) {
//   return (
//     <html lang="en" suppressHydrationWarning>
//       <head />
//       <body>{children}</body>
//     </html>
//   )
// }

// =============================================================================
// tailwind.config.ts
// =============================================================================
// import type { Config } from 'tailwindcss'
// const config: Config = {
//   darkMode: ['class'],
//   content: ['./src/**/*.{ts,tsx}'],
//   theme: {
//     extend: {
//       fontFamily: {
//         sans: ['DM Sans', 'system-ui', 'sans-serif'],
//         mono: ['DM Mono', 'monospace'],
//       },
//       colors: {
//         border:      'hsl(var(--border))',
//         input:       'hsl(var(--input))',
//         ring:        'hsl(var(--ring))',
//         background:  'hsl(var(--background))',
//         foreground:  'hsl(var(--foreground))',
//         primary: { DEFAULT: 'hsl(var(--primary))', foreground: 'hsl(var(--primary-foreground))' },
//         secondary:{ DEFAULT: 'hsl(var(--secondary))', foreground: 'hsl(var(--secondary-foreground))' },
//         destructive:{ DEFAULT: 'hsl(var(--destructive))', foreground: '0 0% 100%' },
//         muted:    { DEFAULT: 'hsl(var(--muted))', foreground: 'hsl(var(--muted-foreground))' },
//         accent:   { DEFAULT: 'hsl(var(--accent))', foreground: 'hsl(var(--accent-foreground))' },
//         card:     { DEFAULT: 'hsl(var(--card))', foreground: 'hsl(var(--card-foreground))' },
//       },
//       borderRadius: { lg: 'var(--radius)', md: 'calc(var(--radius) - 2px)', sm: 'calc(var(--radius) - 4px)' },
//     },
//   },
//   plugins: [require('tailwindcss-animate')],
// }
// export default config
