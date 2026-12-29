"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { setBusinessMode } from "./actions";

export function ModeSwitcher({ organizationId, initialMode }: {
  organizationId: string; initialMode: "umkm" | "enterprise";
}) {
  const [mode, setMode] = useState(initialMode);
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();
  const router = useRouter();

  function choose(nextMode: "umkm" | "enterprise") {
    if (pending || nextMode === mode) return;
    const previousMode = mode;
    setMode(nextMode);
    setError("");
    startTransition(async () => {
      const result = await setBusinessMode(organizationId, nextMode);
      if (!result.ok) {
        setMode(previousMode);
        setError(result.error);
        return;
      }
      setMode(result.mode);
      router.refresh();
    });
  }

  return <div className="mode-control">
    <div className="mode-switch" aria-label="Pilih mode tampilan">
      <button className={mode === "umkm" ? "btn" : "btn secondary"} type="button"
        aria-pressed={mode === "umkm"} disabled={pending} onClick={() => choose("umkm")}>
        {pending && mode === "umkm" ? <><span className="spinner" /> Menyimpan...</> : "Mode UMKM"}
      </button>
      <button className={mode === "enterprise" ? "btn" : "btn secondary"} type="button"
        aria-pressed={mode === "enterprise"} disabled={pending} onClick={() => choose("enterprise")}>
        {pending && mode === "enterprise" ? <><span className="spinner" /> Menyimpan...</> : "Mode Enterprise"}
      </button>
    </div>
    {error && <p className="notice-error" role="alert">{error}</p>}
  </div>;
}
