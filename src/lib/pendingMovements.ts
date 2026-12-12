/**
 * Bandeja de pendientes: lee archivos CSV de movimientos desde un repositorio
 * PRIVADO de GitHub (por ejemplo tu-usuario/cartera-movimientos), para que
 * se revisen y aprueben fila por fila en /importar antes de tocar la base.
 *
 * Configuración (variables de entorno en Vercel, nunca en el repo):
 *  - MOVIMIENTOS_REPO: "dueño/repo" del repositorio privado.
 *  - MOVIMIENTOS_GITHUB_TOKEN: token "fine-grained" con permiso de SOLO LECTURA
 *    de Contents sobre ese único repositorio.
 *  - MOVIMIENTOS_PATH (opcional): carpeta donde viven los CSV. Por defecto "pendientes".
 *
 * La app nunca escribe en ese repositorio: solo lista y lee archivos.
 */

export interface PendingConfig {
  repo: string;
  token: string;
  basePath: string;
}

export interface PendingFile {
  path: string;
  sha: string;
  name: string;
  size: number;
}

type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

const REPO_RE = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/;

export function getPendingConfig(env: Record<string, string | undefined> = process.env): PendingConfig | null {
  const repo = env.MOVIMIENTOS_REPO?.trim();
  const token = env.MOVIMIENTOS_GITHUB_TOKEN?.trim();
  if (!repo || !token || !REPO_RE.test(repo) || repo.split("/").some((p) => p === "." || p === "..")) return null;
  const basePath = (env.MOVIMIENTOS_PATH?.trim() || "pendientes").replace(/^\/+|\/+$/g, "");
  return { repo, token, basePath };
}

/** Solo se aceptan rutas .csv dentro de la carpeta configurada, sin "..". */
export function isAllowedPendingPath(path: string, basePath: string): boolean {
  if (typeof path !== "string" || path.length === 0 || path.length > 300) return false;
  if (!path.toLowerCase().endsWith(".csv")) return false;
  const parts = path.split("/");
  if (parts.some((p) => p === "" || p === "." || p === "..")) return false;
  if (basePath === "") return true;
  return path.startsWith(basePath + "/");
}

function githubHeaders(config: PendingConfig): Record<string, string> {
  return {
    Authorization: `Bearer ${config.token}`,
    Accept: "application/vnd.github+json",
    "X-GitHub-Api-Version": "2022-11-28",
    "User-Agent": "cartera-app",
  };
}

async function githubError(res: Response): Promise<Error> {
  if (res.status === 401) return new Error("GitHub rechazó el token de movimientos (¿venció o está mal copiado?).");
  if (res.status === 403) return new Error("El token de movimientos no tiene permiso para leer ese repositorio.");
  if (res.status === 404) return new Error("No se encontró el repositorio o el archivo de movimientos.");
  return new Error(`GitHub respondió ${res.status} al leer los movimientos.`);
}

/** Lista los CSV de la carpeta de pendientes (incluye subcarpetas), ordenados por ruta. */
export async function listPendingFiles(config: PendingConfig, fetchImpl: FetchLike = fetch): Promise<PendingFile[]> {
  const res = await fetchImpl(`https://api.github.com/repos/${config.repo}/git/trees/HEAD?recursive=1`, {
    headers: githubHeaders(config),
    cache: "no-store",
  });
  if (res.status === 409) return []; // repositorio vacío
  if (!res.ok) throw await githubError(res);
  const data = (await res.json()) as { tree?: { path: string; type: string; sha: string; size?: number }[] };
  return (data.tree ?? [])
    .filter((item) => item.type === "blob" && isAllowedPendingPath(item.path, config.basePath))
    .map((item) => ({
      path: item.path,
      sha: item.sha,
      name: item.path.split("/").pop() ?? item.path,
      size: item.size ?? 0,
    }))
    .sort((a, b) => a.path.localeCompare(b.path));
}

const MAX_FILE_BYTES = 900_000;

/** Descarga el contenido de un CSV pendiente. Devuelve el texto y el sha del archivo leído. */
export async function fetchPendingFile(
  config: PendingConfig,
  path: string,
  fetchImpl: FetchLike = fetch,
): Promise<{ path: string; sha: string; csv: string }> {
  if (!isAllowedPendingPath(path, config.basePath)) {
    throw new Error("Ruta de archivo no permitida.");
  }
  const encodedPath = path.split("/").map(encodeURIComponent).join("/");
  const res = await fetchImpl(`https://api.github.com/repos/${config.repo}/contents/${encodedPath}`, {
    headers: githubHeaders(config),
    cache: "no-store",
  });
  if (!res.ok) throw await githubError(res);
  const data = (await res.json()) as { type?: string; sha?: string; size?: number; encoding?: string; content?: string };
  if (data.type !== "file" || typeof data.sha !== "string") throw new Error("La ruta no es un archivo.");
  if ((data.size ?? 0) > MAX_FILE_BYTES || data.encoding !== "base64" || typeof data.content !== "string") {
    throw new Error("El archivo es demasiado grande para la bandeja; súbelo desde Importar.");
  }
  const csv = Buffer.from(data.content.replace(/\s/g, ""), "base64").toString("utf8");
  return { path, sha: data.sha, csv };
}

function normalize(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}

/**
 * Sugiere la cuenta destino a partir de la ruta: primero la subcarpeta
 * (pendientes/ibkr/archivo.csv → "ibkr"), si no la primera palabra del nombre
 * (cripto-dic.csv → "cripto"). Compara contra el nombre y el bróker de
 * cada cuenta. Si no hay una única coincidencia, no sugiere nada.
 */
export function suggestAccountId(
  path: string,
  basePath: string,
  accounts: { id: string; name: string; broker: string | null }[],
): string | null {
  const relative = basePath && path.startsWith(basePath + "/") ? path.slice(basePath.length + 1) : path;
  const parts = relative.split("/");
  const candidates: string[] = [];
  if (parts.length > 1) candidates.push(parts[0]);
  const fileName = parts[parts.length - 1].replace(/\.csv$/i, "");
  candidates.push(fileName.split(/[-_ .]/)[0]);

  for (const raw of candidates) {
    const key = normalize(raw);
    if (key.length < 2) continue;
    const exact = accounts.filter((a) => normalize(a.name) === key || (a.broker != null && normalize(a.broker) === key));
    if (exact.length === 1) return exact[0].id;
    const partial = accounts.filter(
      (a) => normalize(a.name).includes(key) || (a.broker != null && normalize(a.broker).includes(key)),
    );
    if (partial.length === 1) return partial[0].id;
  }
  return null;
}
