// =============================================================================
// middleware.ts  (root of the project)
// Runs on every matched request before the page renders.
//
// Responsibilities:
//   1. Refresh the Supabase session (keep JWT fresh)
//   2. Redirect unauthenticated users to /login
//   3. Redirect authenticated users away from /login to their home route
//   4. Block routes that require roles the user doesn't have
//
// Security note: middleware cannot be the ONLY enforcement layer.
// Server Actions and DB (RLS) must also check. Middleware is a UX guard.
// =============================================================================
import { NextResponse, type NextRequest } from 'next/server'
import { createServerClient } from '@supabase/ssr'
import { ROUTE_PERMISSIONS, ROLE_HOME, type Role } from '@/types/roles'

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl

  // Build a response we can attach cookie mutations to
  let supabaseResponse = NextResponse.next({ request })

  // Create a Supabase client that can read/write cookies on this response
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll()
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value)
          )
          supabaseResponse = NextResponse.next({ request })
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          )
        },
      },
    }
  )

  // IMPORTANT: getUser() is called (not getSession()) so the JWT is
  // validated against the Supabase server, not just decoded locally.
  const { data: { user } } = await supabase.auth.getUser()

  // -------------------------------------------------------------------------
  // 1. Unauthenticated: redirect to /login for all non-auth routes
  // -------------------------------------------------------------------------
  if (!user) {
    if (pathname.startsWith('/login') || pathname.startsWith('/auth')) {
      return supabaseResponse
    }
    const loginUrl = request.nextUrl.clone()
    loginUrl.pathname = '/login'
    loginUrl.searchParams.set('next', pathname)
    return NextResponse.redirect(loginUrl)
  }

  // -------------------------------------------------------------------------
  // 2. Authenticated: redirect away from /login
  // -------------------------------------------------------------------------
  if (pathname.startsWith('/login')) {
    const role = await getRoleFromUser(supabase, user.id)
    const homeUrl = request.nextUrl.clone()
    homeUrl.pathname = role ? ROLE_HOME[role] : '/dashboard'
    homeUrl.search = ''
    return NextResponse.redirect(homeUrl)
  }

  // -------------------------------------------------------------------------
  // 3. Route permission check
  // -------------------------------------------------------------------------
  const matchedRoute = ROUTE_PERMISSIONS.find(({ pattern }) =>
    pattern.test(pathname)
  )

  if (matchedRoute) {
    const role = await getRoleFromUser(supabase, user.id)

    if (!role || !matchedRoute.allowed.includes(role)) {
      const unauthorizedUrl = request.nextUrl.clone()
      unauthorizedUrl.pathname = '/unauthorized'
      unauthorizedUrl.search = ''
      return NextResponse.redirect(unauthorizedUrl)
    }
  }

  return supabaseResponse
}

// ---------------------------------------------------------------------------
// Helper: fetch the user's role from profiles table.
// We do this in middleware so we don't need to embed role in the JWT
// (which would require custom Supabase Auth hooks).
// Result is NOT cached across requests in middleware — it runs per-request.
// ---------------------------------------------------------------------------
async function getRoleFromUser(
  supabase: ReturnType<typeof createServerClient>,
  userId: string
): Promise<Role | null> {
  const { data } = await supabase
    .from('profiles')
    .select('role, is_active')
    .eq('id', userId)
    .single()

  if (!data || !data.is_active) return null
  return data.role as Role
}

// ---------------------------------------------------------------------------
// Matcher: run middleware on all routes except static files and API
// ---------------------------------------------------------------------------
export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
  ],
}
