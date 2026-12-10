import { NextResponse } from "next/server";

/**
 * Redirect dengan Location relatif agar browser tetap di host yang sedang dibuka.
 * Next menormalkan host loopback (`127.0.0.1`) menjadi `localhost` pada URL absolut,
 * padahal cookie sesi Supabase terikat ke host tempat callback OAuth diterima.
 * Hanya untuk route handler; middleware Next mewajibkan Location absolut.
 */
export function relativeRedirect(path: string): NextResponse {
  return new NextResponse(null, { status: 307, headers: { Location: path } });
}
