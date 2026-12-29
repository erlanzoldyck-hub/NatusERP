"use client";

import { useEffect, useRef, useState } from "react";
import { setBusinessMode } from "./actions";

type Mode = "umkm" | "enterprise";

export function ModeSwitcher({ organizationId, initialMode }: {
  organizationId: string; initialMode: Mode;
}) {
  const [mode, setMode] = useState<Mode>(initialMode);
  const [error, setError] = useState("");
  const desiredMode = useRef<Mode>(initialMode);
  const savedMode = useRef<Mode>(initialMode);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const syncing = useRef(false);
  const mounted = useRef(true);

  useEffect(() => () => {
    mounted.current = false;
    if (timer.current) clearTimeout(timer.current);
  }, []);

  function choose(nextMode: Mode) {
    if (nextMode === desiredMode.current) return;

    // Optimistic UI: no disabled state, spinner, or router refresh.
    desiredMode.current = nextMode;
    setMode(nextMode);
    setError("");

    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      timer.current = null;
      void flushLatestChoice();
    }, 280);
  }

  async function flushLatestChoice() {
    if (syncing.current) return;
    syncing.current = true;

    try {
      // While a request is in flight, only the newest desired value is retained.
      while (desiredMode.current !== savedMode.current) {
        const requested = desiredMode.current;
        const result = await setBusinessMode(organizationId, requested);

        if (!result.ok) {
          if (desiredMode.current === requested) {
            desiredMode.current = savedMode.current;
            if (mounted.current) {
              setMode(savedMode.current);
              setError(result.error || "Mode belum berhasil disimpan.");
            }
          }
          break;
        }

        savedMode.current = result.mode;
        if (desiredMode.current === savedMode.current) {
          if (mounted.current) setMode(savedMode.current);
        }
      }
    } catch (cause) {
      if (desiredMode.current !== savedMode.current) {
        desiredMode.current = savedMode.current;
        if (mounted.current) {
          setMode(savedMode.current);
          setError(cause instanceof Error ? cause.message : "Mode belum berhasil disimpan.");
        }
      }
    } finally {
      syncing.current = false;
      // A selection made while the last request was finishing must not be lost.
      if (desiredMode.current !== savedMode.current && !timer.current) {
        timer.current = setTimeout(() => {
          timer.current = null;
          void flushLatestChoice();
        }, 0);
      }
    }
  }

  return <div className="mode-control">
    <p className="muted mode-current-label">Mode sekarang: <strong>{mode === "enterprise" ? "Enterprise" : "UMKM"}</strong></p>
    <div className="mode-switch" aria-label="Pilih mode tampilan">
      <button className={mode === "umkm" ? "btn" : "btn secondary"} type="button"
        aria-pressed={mode === "umkm"} onClick={() => choose("umkm")}>
        Mode UMKM
      </button>
      <button className={mode === "enterprise" ? "btn" : "btn secondary"} type="button"
        aria-pressed={mode === "enterprise"} onClick={() => choose("enterprise")}>
        Mode Enterprise
      </button>
    </div>
    {error && <p className="mode-error-toast" role="alert" aria-live="assertive">{error}</p>}
  </div>;
}
