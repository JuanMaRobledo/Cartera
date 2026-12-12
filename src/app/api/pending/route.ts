import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getPendingConfig, listPendingFiles, suggestAccountId } from "@/lib/pendingMovements";

/** Lista los archivos de la bandeja de pendientes y si ya se importaron. */
export async function GET() {
  const config = getPendingConfig();
  if (!config) return NextResponse.json({ configured: false, files: [] });

  try {
    const [files, accounts, imported] = await Promise.all([
      listPendingFiles(config),
      prisma.account.findMany({ select: { id: true, name: true, broker: true } }),
      prisma.pendingFileImport.findMany({ orderBy: { importedAt: "desc" } }),
    ]);
    const importedByKey = new Map(imported.map((i) => [`${i.path}@${i.sha}`, i]));
    return NextResponse.json({
      configured: true,
      files: files.map((f) => {
        const done = importedByKey.get(`${f.path}@${f.sha}`);
        return {
          ...f,
          suggestedAccountId: suggestAccountId(f.path, config.basePath, accounts),
          importedAt: done?.importedAt ?? null,
          importedAccountId: done?.accountId ?? null,
        };
      }),
    });
  } catch (error) {
    return NextResponse.json(
      { configured: true, files: [], error: error instanceof Error ? error.message : "No se pudo leer la bandeja." },
      { status: 502 },
    );
  }
}
