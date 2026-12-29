"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { setBusinessMode } from "./actions";

export function ModeSwitcher({ organizationId, initialMode }: {
  organizationId: string; initialMode: "umkm" | "enterprise";
}) {
  const [mode, setMode] = useState(initialMode);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const queue = useRef<Promise<void>>(Promise.resolve());
  const latestRequest = useRef(0);
  const router = useRouter();

  function choose(nextMode: "umkm" | "enterprise") {
    if (nextMode === mode) return;
    const previousMode = mode;
    const requestId = ++latestRequest.current;

    // Reflect the user's choice immediately; server synchronization happens afterward.
    setMode(nextMode);
    setError("");
    setSaving(true);

    queue.current = queue.current
      .catch(() => undefined)
      .then(async () => {
        const result = await setBusinessMode(organizationId, nextMode);
        if (!result.ok) {
          if (requestId === latestRequest.current) {
            setMode(previousMode);
            setError(result.error);
          }
          return;
        }
        if (requestId === latestRequest.current) {
          setMode(result.mode);
          router.refresh();
        }
      })
      .catch((cause) => {
        if (requestId === latestRequest.current) {
          setMode(previousMode);
          setError(cause instanceof Error ? cause.message : "Mode belum berhasil disimpan.");
        }
      })
      .finally(() => {
        if (requestId === latestRequest.current) setSaving(false);
      });
  }

  return <div className="mode-control">
    <div className="mode-switch" aria-label="Pilih mode tampilan">
      <button className={mode === "umkm" ? "btn" : "btn secondary"} type="button"
        aria-pressed={mode === "umkm"} onClick={() => choose("umkm")}>
        {saving && mode === "umkm" ? <><span className="spinner" /> Menyimpan...</> : "Mode UMKM"}
      </button>
      <button className={mode === "enterprise" ? "btn" : "btn secondary"} type="button"
        aria-pressed={mode === "enterprise"} onClick={() => choose("enterprise")}>
        {saving && mode === "enterprise" ? <><span className="spinner" /> Menyimpan...</> : "Mode Enterprise"}
      </button>
    </div>
    {error && <p className="notice-error" role="alert">{error}</p>}
  </div>;
}
