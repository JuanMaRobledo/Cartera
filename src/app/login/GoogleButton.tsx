"use client";

import { useEffect, useRef } from "react";
import { useSearchParams } from "next/navigation";

interface GoogleIdentity {
  initialize(options: { client_id: string; ux_mode: "redirect"; login_uri: string }): void;
  renderButton(parent: HTMLElement, options: Record<string, string | number>): void;
}

declare global {
  interface Window {
    google?: { accounts: { id: GoogleIdentity } };
  }
}

export function GoogleButton({ clientId }: { clientId: string }) {
  const container = useRef<HTMLDivElement>(null);
  const searchParams = useSearchParams();
  const next = searchParams.get("next") ?? "/";
  const rejected = searchParams.get("error") === "google";

  useEffect(() => {
    // Google vuelve con un POST desde su dominio: el destino viaja en una cookie corta.
    document.cookie = `jmr_next=${encodeURIComponent(next)}; Path=/api/login/google; Max-Age=3600; Secure; SameSite=None`;

    const render = () => {
      const identity = window.google?.accounts.id;
      if (!identity || !container.current) return;
      identity.initialize({
        client_id: clientId,
        ux_mode: "redirect",
        login_uri: `${window.location.origin}/api/login/google`,
      });
      identity.renderButton(container.current, {
        theme: "outline",
        size: "large",
        text: "signin_with",
        locale: "es",
        width: Math.min(container.current.clientWidth || 320, 400),
      });
    };

    if (window.google) {
      render();
      return;
    }
    const script = document.createElement("script");
    script.src = "https://accounts.google.com/gsi/client";
    script.async = true;
    script.onload = render;
    document.head.appendChild(script);
  }, [clientId, next]);

  return (
    <div className="card space-y-3">
      <div ref={container} className="flex min-h-[44px] justify-center" />
      {rejected && (
        <p className="text-sm loss-text">No se pudo entrar con esa cuenta de Google. Usa una cuenta autorizada o tu contraseña.</p>
      )}
    </div>
  );
}
