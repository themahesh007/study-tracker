import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const next = searchParams.get("next") ?? "/tracker";

  // Prevent open redirect: only allow relative paths starting with /
  const safeNext = next.startsWith("/") && !next.startsWith("//") ? next : "/tracker";

  if (code) {
    try {
      const supabase = await createClient();
      const { error } = await supabase.auth.exchangeCodeForSession(code);
      if (!error) {
        return NextResponse.redirect(`${origin}${safeNext}`);
      }
    } catch {
      return NextResponse.redirect(`${origin}/?error=auth_failed`);
    }
  }

  return NextResponse.redirect(`${origin}/?error=auth_failed`);
}

