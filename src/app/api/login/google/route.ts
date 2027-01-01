import { NextResponse } from "next/server";
import { expectedSessionToken, SESSION_COOKIE } from "@/lib/auth";
import { googleLoginConfig, isAllowedGoogleToken } from "@/lib/googleLogin";
import { safeReturnPath } from "@/lib/sso";

const NEXT_COOKIE = "jmr_next";

function readCookie(request: Request, name: string): string | null {
  const header = request.headers.get("cookie") ?? "";
  const match = header.split(";").map((item) => item.trim()).find((item) => item.startsWith(`${name}=`));
  return match ? match.slice(name.length + 1) : null;
}

/** Destino pedido antes de ir a Google; solo rutas de esta misma aplicación. */
function returnUrl(request: Request): URL {
  let path = "/";
  try {
    path = safeReturnPath(decodeURIComponent(readCookie(request, NEXT_COOKIE) ?? "/"));
  } catch {
    path = "/";
  }
  const url = new URL(path, request.url);
  return url.origin === new URL(request.url).origin ? url : new URL("/", request.url);
}

function reject(request: Request) {
  const url = new URL("/login", request.url);
  url.searchParams.set("error", "google");
  const destination = returnUrl(request);
  url.searchParams.set("next", destination.pathname + destination.search);
  return NextResponse.redirect(url, 303);
}

/** Google devuelve aquí el token (modo "redirect") después de elegir la cuenta. */
export async function POST(request: Request) {
  const config = googleLoginConfig();
  if (!config) return new Response("No disponible", { status: 404 });

  const form = await request.formData().catch(() => null);
  const csrf = form?.get("g_csrf_token");
  if (typeof csrf !== "string" || !csrf || csrf !== readCookie(request, "g_csrf_token")) return reject(request);
  if (!(await isAllowedGoogleToken(form?.get("credential"), config))) return reject(request);

  const res = NextResponse.redirect(returnUrl(request), 303);
  res.cookies.set(SESSION_COOKIE, expectedSessionToken()!, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });
  return res;
}
