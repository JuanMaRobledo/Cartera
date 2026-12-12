"use client";

import { useEffect, useState } from "react";
import { formatDate, formatMoney } from "@/lib/format";
import { TRANSACTION_TYPE_LABELS } from "@/lib/enums";

interface Account {
  id: string;
  name: string;
}

interface EnrichedRow {
  key: string;
  type: string;
  date: string;
  ticker: string | null;
  currencyCode: string;
  quantity: number | null;
  price: number | null;
  amount: number | null;
  commission: number;
  notes: string;
  sourceSection: string;
  assetKnown: boolean;
  currencyKnown: boolean;
  currencyMismatch: boolean;
  fxRateToBase: number | null;
  ready: boolean;
  reason: string | null;
  duplicate: boolean;
}

interface PendingFile {
  path: string;
  sha: string;
  name: string;
  size: number;
  suggestedAccountId: string | null;
  importedAt: string | null;
  importedAccountId: string | null;
}

interface PendingState {
  configured: boolean;
  files: PendingFile[];
  error?: string;
}

type Format = "auto" | "ibkr" | "yahoo" | "co-broker" | "generic";

const FORMAT_LABELS: Record<string, string> = {
  ibkr: "Interactive Brokers",
  yahoo: "Portafolio (efectivo + operaciones)",
  "co-broker": "Bróker colombiano (historial de órdenes)",
  generic: "plantilla genérica",
};

export default function ImportPage() {
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [accountId, setAccountId] = useState("");
  const [format, setFormat] = useState<Format>("auto");
  const [fileName, setFileName] = useState("");
  const [detectedFormat, setDetectedFormat] = useState<string | null>(null);
  const [rows, setRows] = useState<EnrichedRow[]>([]);
  const [selected, setSelected] = useState<Record<string, boolean>>({});
  const [warnings, setWarnings] = useState<string[]>([]);
  const [parsing, setParsing] = useState(false);
  const [committing, setCommitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{ created: number; skipped: number; errors: string[] } | null>(null);
  const [pending, setPending] = useState<PendingState | null>(null);
  const [pendingSource, setPendingSource] = useState<{ path: string; sha: string } | null>(null);

  const loadPending = () => {
    fetch("/api/pending")
      .then((r) => r.json())
      .then((data: PendingState) => setPending(data))
      .catch(() => setPending({ configured: true, files: [], error: "No se pudo leer la bandeja de pendientes." }));
  };

  useEffect(() => {
    fetch("/api/accounts").then((r) => r.json()).then(setAccounts);
    loadPending();
  }, []);

  const clearPreview = () => {
    setRows([]);
    setSelected({});
    setWarnings([]);
    setDetectedFormat(null);
    setPendingSource(null);
  };

  const changeAccount = (id: string) => {
    // Los posibles duplicados se calculan contra la cuenta elegida: si cambia, hay que volver a analizar.
    setAccountId(id);
    clearPreview();
  };

  const handleFile = async (file: File) => {
    if (!accountId) {
      setError("Elegí primero la cuenta destino: la necesitamos para detectar transacciones que ya hayas cargado.");
      return;
    }
    setPendingSource(null);
    await analyze(await file.text(), file.name, accountId);
  };

  const reviewPending = async (file: PendingFile) => {
    const targetAccount = accountId || file.suggestedAccountId || "";
    if (!targetAccount) {
      setError(`Elegí primero la cuenta destino para ${file.name}.`);
      return;
    }
    setAccountId(targetAccount);
    clearPreview();
    setError(null);
    setResult(null);
    setFileName(file.name);
    setParsing(true);
    try {
      const res = await fetch("/api/pending/file", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ path: file.path }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "No se pudo leer el archivo de la bandeja");
        setParsing(false);
        return;
      }
      setPendingSource({ path: data.path, sha: data.sha });
      await analyze(data.csv, file.name, targetAccount);
    } catch {
      setError("No se pudo leer el archivo de la bandeja.");
      setParsing(false);
    }
  };

  const analyze = async (text: string, name: string, targetAccount: string) => {
    setError(null);
    setResult(null);
    setFileName(name);
    setParsing(true);
    try {
      const res = await fetch("/api/imports/parse", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ csv: text, format, accountId: targetAccount }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Error al analizar el archivo");
        return;
      }
      setDetectedFormat(data.format);
      setRows(data.rows);
      setWarnings(data.warnings ?? []);
      const initialSelection: Record<string, boolean> = {};
      for (const row of data.rows as EnrichedRow[]) initialSelection[row.key] = row.ready && !row.duplicate;
      setSelected(initialSelection);
    } catch {
      setError("No se pudo leer el archivo.");
    } finally {
      setParsing(false);
    }
  };

  const toggleRow = (key: string) => setSelected((prev) => ({ ...prev, [key]: !prev[key] }));

  const selectedCount = rows.filter((r) => selected[r.key]).length;

  const commit = async () => {
    if (!accountId) {
      setError("Elegí una cuenta antes de importar.");
      return;
    }
    setError(null);
    setCommitting(true);
    try {
      const toImport = rows.filter((r) => selected[r.key]);
      const res = await fetch("/api/imports/commit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ accountId, rows: toImport }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Error al importar");
        return;
      }
      setResult(data);
      if (pendingSource && data.created > 0) {
        await fetch("/api/pending/mark", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ...pendingSource, accountId }),
        });
        loadPending();
      }
      if (data.created > 0) {
        setRows([]);
        setSelected({});
        setPendingSource(null);
      }
    } finally {
      setCommitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Importar transacciones</h1>
        <p className="text-sm text-slate-500">
          Subí un CSV de Interactive Brokers (Transaction History o Activity Statement), de un portafolio con
          columnas de efectivo/operaciones, del historial de órdenes de un bróker colombiano, o un CSV con la{" "}
          <a href="/plantilla-cartera.csv" className="underline" download>
            plantilla de Cartera
          </a>{" "}
          para cualquier otro origen.
        </p>
      </div>

      {pending?.configured && (
        <div className="card space-y-3">
          <div>
            <h2 className="font-medium">Movimientos pendientes</h2>
            <p className="text-sm text-slate-500">
              Archivos que llegaron a tu repositorio privado de movimientos. Al revisar uno, se carga abajo como vista
              previa: nada entra a la cartera hasta que tildes las filas y aprietes Importar.
            </p>
          </div>
          {pending.error && <p className="text-sm loss-text">{pending.error}</p>}
          {!pending.error && pending.files.length === 0 && (
            <p className="text-sm text-slate-500">No hay archivos pendientes.</p>
          )}
          {pending.files.length > 0 && (
            <ul className="divide-y divide-slate-100">
              {pending.files.map((file) => {
                const suggested = accounts.find((a) => a.id === (file.importedAccountId ?? file.suggestedAccountId));
                const active = pendingSource?.path === file.path;
                return (
                  <li key={file.path} className={`flex flex-wrap items-center gap-3 py-2 ${file.importedAt ? "opacity-60" : ""}`}>
                    <span className="min-w-0 flex-1 truncate text-sm">
                      {file.path}
                      {suggested && <span className="ml-2 text-xs text-slate-500">→ {suggested.name}</span>}
                    </span>
                    {file.importedAt ? (
                      <span className="text-xs gain-text">Importado el {formatDate(file.importedAt)}</span>
                    ) : (
                      <span className="text-xs text-amber-700">Pendiente</span>
                    )}
                    <button className="btn" onClick={() => reviewPending(file)} disabled={parsing || committing}>
                      {active ? "En revisión" : file.importedAt ? "Ver de nuevo" : "Revisar"}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}

      <div className="card space-y-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div>
            <label className="label">Cuenta destino</label>
            <select className="input" value={accountId} onChange={(e) => changeAccount(e.target.value)} required>
              <option value="">Elegir…</option>
              {accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
            {accounts.length === 0 && (
              <p className="mt-1 text-xs text-amber-700">Primero creá una cuenta en la sección Cuentas.</p>
            )}
          </div>
          <div>
            <label className="label">Formato del archivo</label>
            <select className="input" value={format} onChange={(e) => setFormat(e.target.value as Format)}>
              <option value="auto">Detectar automáticamente</option>
              <option value="ibkr">Interactive Brokers (Transaction History o Activity Statement)</option>
              <option value="yahoo">Portafolio con efectivo (columnas Trade Date/Purchase Price…)</option>
              <option value="co-broker">Bróker colombiano (historial de órdenes)</option>
              <option value="generic">Genérico (plantilla Cartera)</option>
            </select>
          </div>
          <div>
            <label className="label">Archivo CSV</label>
            <input
              type="file"
              accept=".csv,text/csv"
              className="input"
              disabled={!accountId}
              onChange={(e) => e.target.files?.[0] && handleFile(e.target.files[0])}
            />
            {!accountId && <p className="mt-1 text-xs text-slate-500">Elegí la cuenta destino primero.</p>}
          </div>
        </div>
        {parsing && <p className="text-sm text-slate-500">Analizando {fileName}…</p>}
        {error && <p className="text-sm loss-text">{error}</p>}
        {result && (
          <p className="text-sm gain-text">
            Se importaron {result.created} transacciones{result.skipped > 0 ? `, se omitieron ${result.skipped}` : ""}
            .
          </p>
        )}
        {result && result.errors.length > 0 && (
          <ul className="list-disc pl-5 text-xs loss-text">
            {result.errors.map((e, i) => (
              <li key={i}>{e}</li>
            ))}
          </ul>
        )}
      </div>

      {warnings.length > 0 && (
        <div className="card">
          <h2 className="mb-2 font-medium text-amber-800">Advertencias al leer el archivo</h2>
          <ul className="list-disc pl-5 text-sm text-amber-800">
            {warnings.map((w, i) => (
              <li key={i}>{w}</li>
            ))}
          </ul>
        </div>
      )}

      {rows.length > 0 && (
        <div className="card overflow-x-auto">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-medium">
              Vista previa ({FORMAT_LABELS[detectedFormat ?? "generic"] ?? detectedFormat}) — {selectedCount} de{" "}
              {rows.length} seleccionadas
            </h2>
            <button className="btn" onClick={commit} disabled={committing || selectedCount === 0 || !accountId}>
              {committing ? "Importando…" : `Importar ${selectedCount} transacciones`}
            </button>
          </div>
          <table className="table-base">
            <thead>
              <tr>
                <th></th>
                <th>Fecha</th>
                <th>Tipo</th>
                <th>Activo</th>
                <th>Cant. / Monto</th>
                <th>Moneda</th>
                <th>Comisión</th>
                <th>Origen</th>
                <th>Estado</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.key} className={row.ready ? "" : "opacity-60"}>
                  <td>
                    <input
                      type="checkbox"
                      checked={!!selected[row.key]}
                      disabled={!row.ready}
                      onChange={() => toggleRow(row.key)}
                    />
                  </td>
                  <td>{formatDate(row.date)}</td>
                  <td>{TRANSACTION_TYPE_LABELS[row.type as keyof typeof TRANSACTION_TYPE_LABELS] ?? row.type}</td>
                  <td>
                    {row.ticker ?? "—"}
                    {row.ticker && !row.assetKnown && (
                      <span className="ml-1 rounded bg-blue-50 px-1 text-xs text-blue-700">nuevo</span>
                    )}
                  </td>
                  <td>
                    {row.quantity != null && row.price != null
                      ? `${row.quantity} × ${formatMoney(row.price)}`
                      : row.amount != null
                        ? formatMoney(row.amount)
                        : "—"}
                  </td>
                  <td>
                    {row.currencyCode}
                    {!row.currencyKnown && <span className="ml-1 rounded bg-blue-50 px-1 text-xs text-blue-700">nueva</span>}
                  </td>
                  <td>{row.commission ? formatMoney(row.commission) : "—"}</td>
                  <td className="text-xs text-slate-500">{row.sourceSection}</td>
                  <td className="text-xs">
                    {!row.ready ? (
                      <span className="loss-text">{row.reason}</span>
                    ) : row.duplicate ? (
                      <span className="text-amber-700">Posible duplicado</span>
                    ) : (
                      <span className="gain-text">Lista</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {rows.some((r) => !r.ready) && (
            <p className="mt-3 text-xs text-slate-500">
              Las filas marcadas en rojo necesitan que primero cargues la moneda y su tipo de cambio en{" "}
              <a href="/tipos-de-cambio" className="underline">
                Tipos de cambio
              </a>{" "}
              (o que resuelvas el conflicto de ticker/moneda en Activos), y luego subas el archivo de nuevo.
            </p>
          )}
          {rows.some((r) => r.duplicate) && (
            <p className="mt-1 text-xs text-slate-500">
              Las filas en &ldquo;Posible duplicado&rdquo; ya parecen existir en esta cuenta (mismo tipo, fecha, activo y
              cantidad/monto) — vienen destildadas por las dudas, pero podés tildarlas si sabés que son operaciones
              distintas que coincidieron.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
