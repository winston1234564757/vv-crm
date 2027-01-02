import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";
import {
  PC_SESSION_COOKIE,
  isDesktopUserAgent,
  isShiftExpired,
} from "@/lib/utils/desktop-session";

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (pathname.startsWith("/track/") || pathname === "/care" || pathname.startsWith("/care/") || pathname.startsWith("/api/client/")) {
    const response = NextResponse.next();
    response.headers.set("Cache-Control", "private, no-store");
    response.headers.set("Referrer-Policy", "no-referrer");
    response.headers.set("X-Robots-Tag", "noindex, nofollow");
    return response;
  }

  // Life OS auth API enforces its own allowlist and returns JSON errors (401/403).
  if (pathname.startsWith("/api/life/auth/")) {
    return NextResponse.next();
  }

  // Allow public routes
  if (
    pathname === "/" ||
    pathname.startsWith("/login") ||
    pathname.startsWith("/life/login") ||
    pathname.startsWith("/shop") ||
    pathname.startsWith("/auth") ||
    pathname.startsWith("/track") ||
    pathname.startsWith("/repair") ||
    pathname.startsWith("/diagnostics-app") ||
    pathname.startsWith("/care-app") ||
    pathname.startsWith("/life-app") ||
    pathname.startsWith("/api/public") ||
    pathname.startsWith("/api/shop") ||
    pathname.startsWith("/api/client") ||
    pathname.startsWith("/_next") ||
    pathname.includes(".")
  ) {
    return NextResponse.next();
  }

  // Protect admin routes with Supabase Auth
  if (pathname.startsWith("/admin")) {
    let supabaseResponse = NextResponse.next({ request });

    const supabase = createServerClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      {
        cookies: {
          getAll() {
            return request.cookies.getAll();
          },
          setAll(cookiesToSet) {
            cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
            supabaseResponse = NextResponse.next({ request });
            cookiesToSet.forEach(({ name, value, options }) =>
              supabaseResponse.cookies.set(name, value, options)
            );
          },
        },
      }
    );

    const { data: { user } } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.redirect(new URL("/login", request.url));
    }

    const userAgent = request.headers.get("user-agent");
    const pcSessionDay = request.cookies.get(PC_SESSION_COOKIE)?.value;
    if (isDesktopUserAgent(userAgent) && pcSessionDay && isShiftExpired(pcSessionDay)) {
      await supabase.auth.signOut();
      const redirectResponse = NextResponse.redirect(
        new URL("/login?reason=shift_ended", request.url)
      );
      supabaseResponse.cookies.getAll().forEach((cookie) => {
        redirectResponse.cookies.set(cookie);
      });
      redirectResponse.cookies.set(PC_SESSION_COOKIE, "", {
        path: "/",
        maxAge: 0,
        sameSite: "lax",
      });
      return redirectResponse;
    }

    return supabaseResponse;
  }

  // Protect Life OS web routes with Supabase Auth + LIFE_OS_EMAIL allowlist.
  if (pathname === "/life" || pathname.startsWith("/life/")) {
    let supabaseResponse = NextResponse.next({ request });
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (!supabaseUrl || !supabaseAnonKey) {
      return NextResponse.redirect(new URL("/life/login?error=config", request.url));
    }
    const isSecure = request.nextUrl.protocol === "https:" || process.env.NODE_ENV === "production";
    const supabase = createServerClient(supabaseUrl, supabaseAnonKey, {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          supabaseResponse = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, {
              ...options,
              httpOnly: true,
              sameSite: "lax",
              secure: isSecure,
            })
          );
        },
      },
    });
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.redirect(new URL("/life/login", request.url));
    }
    const allowedEmail = process.env.LIFE_OS_EMAIL?.trim().toLowerCase();
    if (!allowedEmail || (user.email ?? "").trim().toLowerCase() !== allowedEmail) {
      return NextResponse.redirect(new URL("/life/login?error=forbidden", request.url));
    }
    return supabaseResponse;
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|sitemap.xml|robots.txt).*)",
  ],
};
