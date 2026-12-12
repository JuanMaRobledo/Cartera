import { NextResponse } from "next/server";
import { fetchPendingFile, getPendingConfig, isAllowedPendingPath } from "@/lib/pendingMovements";

/** Devuelve el contenido de un CSV de la bandeja para revisarlo en /importar. No toca la base. */
export async function POST(request: Request) {
  const config = getPendingConfig();
  if (!config) return NextResponse.json({ error: "La bandeja de pendientes no está configurada." }, { status: 400 });
  const body = await request.json().catch(() => ({}));
  const { path } = body as { path?: string };
  if (!path || typeof path !== "string") return NextResponse.json({ error: "Falta la ruta del archivo" }, { status: 400 });
  if (!isAllowedPendingPath(path, config.basePath)) {
    return NextResponse.json({ error: "Ruta de archivo no permitida" }, { status: 400 });
  }

  try {
    return NextResponse.json(await fetchPendingFile(config, path));
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "No se pudo leer el archivo." },
      { status: 502 },
    );
  }
}
