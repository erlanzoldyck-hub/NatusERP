"use client";

import { useEffect } from "react";

export function ServiceWorker() {
  useEffect(() => {
    // Service Workers require a secure context and are intentionally same-origin.
    if (!window.isSecureContext || !("serviceWorker" in navigator)) return;

    navigator.serviceWorker
      .register("/sw.js", { scope: "/", updateViaCache: "none" })
      .catch(() => {
        // Keep the application usable if browser policy or storage blocks PWA setup.
      });
  }, []);

  return null;
}
