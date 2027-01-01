import { createPublicKey, verify, type JsonWebKey } from "node:crypto";

/**
 * "Entrar con Google" solo para los correos autorizados.
 *
 * Falla cerrado: sin GOOGLE_CLIENT_ID, GOOGLE_ALLOWED_EMAILS y APP_PASSWORD el
 * botón no aparece y la ruta no existe. Los correos van en una variable de
 * entorno, separados por comas (no en el código), porque este repositorio es público.
 */
const CERTS_URL = "https://www.googleapis.com/oauth2/v3/certs";
const ISSUERS = new Set(["accounts.google.com", "https://accounts.google.com"]);

export interface GoogleLoginConfig {
  clientId: string;
  allowedEmails: string[];
}

export type GoogleKey = JsonWebKey & { kid?: string };

export function googleLoginConfig(): GoogleLoginConfig | null {
  const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
  const allowedEmails = (process.env.GOOGLE_ALLOWED_EMAILS ?? "")
    .split(",")
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean);
  if (!clientId || allowedEmails.length === 0 || !process.env.APP_PASSWORD) return null;
  return { clientId, allowedEmails };
}

async function fetchGoogleKeys(): Promise<GoogleKey[]> {
  const response = await fetch(CERTS_URL, { cache: "no-store", signal: AbortSignal.timeout(8000) });
  if (!response.ok) throw new Error("Google certificates unavailable");
  const { keys } = (await response.json()) as { keys: GoogleKey[] };
  return keys;
}

function decodeJson(part: string): Record<string, unknown> {
  return JSON.parse(Buffer.from(part, "base64url").toString("utf8"));
}

/** true solo si Google firmó el token, es para esta app, sigue vigente y es un correo autorizado. */
export async function isAllowedGoogleToken(
  token: unknown,
  config: GoogleLoginConfig,
  getKeys: () => Promise<GoogleKey[]> = fetchGoogleKeys,
  now: number = Date.now(),
): Promise<boolean> {
  if (typeof token !== "string" || token.length > 4096) return false;
  const parts = token.split(".");
  if (parts.length !== 3) return false;
  try {
    const header = decodeJson(parts[0]);
    if (header.alg !== "RS256") return false;
    const key = (await getKeys()).find((candidate) => candidate.kid === header.kid);
    if (!key) return false;
    const signed = Buffer.from(`${parts[0]}.${parts[1]}`);
    const publicKey = createPublicKey({ key, format: "jwk" });
    if (!verify("RSA-SHA256", signed, publicKey, Buffer.from(parts[2], "base64url"))) return false;

    const claims = decodeJson(parts[1]);
    return (
      typeof claims.iss === "string" &&
      ISSUERS.has(claims.iss) &&
      claims.aud === config.clientId &&
      typeof claims.exp === "number" &&
      claims.exp * 1000 > now &&
      claims.email_verified === true &&
      typeof claims.email === "string" &&
      config.allowedEmails.includes(claims.email.toLowerCase())
    );
  } catch {
    return false;
  }
}
