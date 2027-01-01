import Image from "next/image";
import { Suspense } from "react";
import { googleLoginConfig } from "@/lib/googleLogin";
import { GoogleButton } from "./GoogleButton";
import { LoginForm } from "./LoginForm";

// Las variables de Google se leen en cada visita, no al compilar.
export const dynamic = "force-dynamic";

export default function LoginPage() {
  const google = googleLoginConfig();
  return (
    <div className="mx-auto mt-12 max-w-sm space-y-6 sm:mt-20">
      <div className="text-center">
        <span className="mx-auto grid h-24 w-24 place-items-center overflow-hidden rounded-full bg-[#314a35] ring-1 ring-[#b18a45]/60">
          <Image src="/jmr-roble-foso-mobile.png" alt="JMR · El Roble en el Foso" width={90} height={90} className="h-20 w-20 object-contain" priority />
        </span>
        <p className="jmr-eyebrow mt-5 text-[#9a7437]">El Roble en el Foso</p>
        <h1 className="mt-2 font-serif text-3xl font-medium text-[#2f4934]">Centro financiero</h1>
        <p className="mt-2 text-sm text-[#746b5c]">Ingresa a tu ecosistema financiero personal.</p>
      </div>
      {google && (
        <Suspense>
          <GoogleButton clientId={google.clientId} />
        </Suspense>
      )}
      <Suspense>
        <LoginForm />
      </Suspense>
    </div>
  );
}
