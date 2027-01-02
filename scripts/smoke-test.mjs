import { spawn } from "node:child_process";

const port = 3187;
const origin = `http://127.0.0.1:${port}`;
const server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-p", String(port)], {
  env: { ...process.env },
  stdio: "inherit"
});

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

try {
  let ready = false;
  for (let attempt = 0; attempt < 40; attempt++) {
    if (server.exitCode !== null) throw new Error(`Next server exited with code ${server.exitCode}`);
    try {
      const response = await fetch(`${origin}/login`);
      if (response.status === 200) { ready = true; break; }
    } catch {}
    await sleep(750);
  }
  if (!ready) throw new Error("Next production server did not become ready");

  const checks = [
    { path: "/login", includes: "Selamat datang kembali" },
    { path: "/login", includes: "Email atau ID Karyawan" },
    { path: "/daftar", includes: "Buat akun baru" },
    { path: "/reset-password", includes: "Lupa password?" },
    { path: "/manifest.webmanifest", includes: '"start_url": "/app"' },
    { path: "/icons/natuserp-192.png", includes: "" },
    { path: "/icons/natuserp-512.png", includes: "" },
    { path: "/sw.js", includes: "addEventListener" },
    { path: "/icons/natuserp-icon.svg", includes: "<svg" }
  ];

  for (const check of checks) {
    const response = await fetch(origin + check.path);
    if (!response.ok) throw new Error(`${check.path}: HTTP ${response.status}`);
    if (check.path.endsWith(".png")) {
      const bytes = new Uint8Array(await response.arrayBuffer());
      if (bytes.length < 100 || bytes[0] !== 0x89 || bytes[1] !== 0x50 || bytes[2] !== 0x4e || bytes[3] !== 0x47) {
        throw new Error(`${check.path}: invalid PNG payload`);
      }
    } else {
      const body = await response.text();
      if (!body.includes(check.includes)) throw new Error(`${check.path}: expected content was not found`);
    }
    console.log(`PASS ${check.path} (HTTP ${response.status})`);
  }

  const manifestResponse = await fetch(origin + "/manifest.webmanifest");
  const manifest = await manifestResponse.json();
  if (manifest.name !== "NatusERP" || manifest.display !== "standalone" || !Array.isArray(manifest.icons) || manifest.icons.length < 2) {
    throw new Error("PWA manifest fields are incomplete");
  }
  console.log("PASS PWA manifest structure");
  console.log("All NatusERP production smoke checks passed.");
} finally {
  server.kill("SIGTERM");
}
