"use client";

import { useState } from "react";
import { useSearchParams } from "next/navigation";

export function LoginForm() {
  const searchParams = useSearchParams();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await fetch("/api/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
      });
      if (!res.ok) {
        const result = await res.json().catch(() => null);
        setError(result?.error ?? "No se pudo iniciar sesión. Inténtalo de nuevo.");
        return;
      }
      const next = searchParams.get("next");
      const destination = next?.startsWith("/") && !next.startsWith("//") && !next.includes("\\")
        ? next
        : "/";
      window.location.assign(destination);
    } catch {
      setError("No se pudo conectar con la plataforma. Comprueba tu conexión e inténtalo de nuevo.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={submit} className="card space-y-4">
      <div>
        <label className="label" htmlFor="username">Usuario</label>
        <input id="username" name="username" type="text" className="input" value={username} onChange={(e) => setUsername(e.target.value)} autoComplete="username" autoCapitalize="none" spellCheck={false} autoFocus required />
        <p className="mt-1 text-xs text-slate-500">Escribe el usuario que configuraste para esta plataforma.</p>
      </div>
      <div>
        <label className="label" htmlFor="password">Contraseña</label>
        <input id="password" name="password" type="password" className="input" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" required />
      </div>
      {error && <p className="text-sm loss-text">{error}</p>}
      <button className="btn w-full" type="submit" disabled={submitting}>
        {submitting ? "Ingresando…" : "Entrar"}
      </button>
    </form>
  );
}
