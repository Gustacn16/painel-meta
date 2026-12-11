import { NextResponse, type NextRequest } from "next/server";

/** Proteção simples por senha (Basic Auth). Defina DASHBOARD_PASSWORD na Vercel. */
export function middleware(req: NextRequest) {
  const password = (process.env.DASHBOARD_PASSWORD || "").trim();
  if (!password) return NextResponse.next(); // sem senha configurada (uso local)

  const header = req.headers.get("authorization") || "";
  const [scheme, encoded] = header.split(" ");
  if (scheme === "Basic" && encoded) {
    // Decodifica como UTF-8 para aceitar senhas com acento (atob sozinho quebra "ê", "ç" etc.)
    const bytes = Uint8Array.from(atob(encoded), (c) => c.charCodeAt(0));
    const decoded = new TextDecoder().decode(bytes);
    const pass = decoded.slice(decoded.indexOf(":") + 1).trim();
    if (pass === password) return NextResponse.next();
  }
  return new NextResponse("Acesso restrito", {
    status: 401,
    headers: { "WWW-Authenticate": 'Basic realm="Painel", charset="UTF-8"' },
  });
}

export const config = { matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"] };
