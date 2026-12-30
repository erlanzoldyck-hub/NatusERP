import { redirect } from "next/navigation";

// Smart Link support is now embedded directly in the member workspace home.
// Keep this legacy route as a safe redirect so it cannot render the retired UI.
export default function SmartLinkPage() {
  redirect("/app");
}
