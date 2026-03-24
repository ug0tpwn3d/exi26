import { type NextRequest } from 'next/server'

export function proxy(request: NextRequest) {

  const tokenRequiredRoutes = ['/connect-wallet', '/app']
  const isTokenRequiredRoute = tokenRequiredRoutes.some(route =>
    request.nextUrl.pathname.startsWith(route)
  )

  const authToken = request.cookies.get('authToken')?.value


  if (isTokenRequiredRoute && !authToken) {
    return Response.redirect(new URL('/signup', request.url))
  }

  return null
}

export const config = {
  matcher: ['/connect-wallet', '/app/:path*']
}
