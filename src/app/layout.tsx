import type { Metadata, Viewport } from "next";
import "./globals.css";
import { ServiceWorker } from "./ServiceWorker";

export const metadata: Metadata = {
  title: "NatusERP",
  description: "ERP dan HRIS sederhana untuk bisnis Indonesia.",
  manifest: "/manifest.json",
  applicationName: "NatusERP"
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#10251f"
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="id" suppressHydrationWarning><body>
    <script dangerouslySetInnerHTML={{ __html: `try{var t=localStorage.getItem("natuserp-theme");document.documentElement.dataset.theme=t==="dark"?"dark":"light"}catch(e){}` }} />
    {children}<ServiceWorker />
  </body></html>;
}
