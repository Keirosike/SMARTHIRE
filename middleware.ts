import { createServerClient } from "@supabase/ssr";
import { type NextRequest, NextResponse } from "next/server";
import { getSupabaseConfig } from "@/lib/supabase/config";

export async function middleware(request: NextRequest) {
  const { url, publishableKey } = getSupabaseConfig();
  let response = NextResponse.next({ request });

  const supabase = createServerClient(url, publishableKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        for (const { name, value } of cookiesToSet) {
          request.cookies.set(name, value);
        }

        const refreshedResponse = NextResponse.next({ request });
        for (const cookie of response.cookies.getAll()) {
          refreshedResponse.cookies.set(cookie);
        }
        for (const { name, value, options } of cookiesToSet) {
          refreshedResponse.cookies.set(name, value, options);
        }
        for (const [name, value] of Object.entries(headers)) {
          refreshedResponse.headers.set(name, value);
        }
        response = refreshedResponse;
      },
    },
  });

  await supabase.auth.getClaims();

  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|images/|logos/).*)"],
};
