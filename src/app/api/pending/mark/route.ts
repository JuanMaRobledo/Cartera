import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getPendingConfig, isAllowedPendingPath } from "@/lib/pendingMovements";

/** Marca un archivo de la bandeja como importado (después de aprobar sus filas en /importar). */
export async function POST(request: Request) {
  const config = getPendingConfig();
  if (!config) return NextResponse.json({ error: "La bandeja de pendientes no está configurada." }, { status: 400 });
  const body = await request.json().catch(() => ({}));
  const { path, sha, accountId } = body as { path?: string; sha?: string; accountId?: string };
  if (!path || !isAllowedPendingPath(path, config.basePath)) {
    return NextResponse.json({ error: "Ruta de archivo no permitida" }, { status: 400 });
  }
  if (!sha || !/^[0-9a-f]{40}$/.test(sha)) return NextResponse.json({ error: "sha inválido" }, { status: 400 });
  if (!accountId) return NextResponse.json({ error: "Falta la cuenta" }, { status: 400 });
  const account = await prisma.account.findUnique({ where: { id: accountId } });
  if (!account) return NextResponse.json({ error: "Cuenta no encontrada" }, { status: 404 });

  const record = await prisma.pendingFileImport.upsert({
    where: { path_sha: { path, sha } },
    update: { accountId, importedAt: new Date() },
    create: { path, sha, accountId },
  });
  return NextResponse.json(record);
}
