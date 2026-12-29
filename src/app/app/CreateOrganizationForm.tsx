"use client";

import { useActionState, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createOrganization, type CreateOrganizationState } from "./actions";

const initialState: CreateOrganizationState = {};

function sanitizeSlug(value: string) {
  return value.normalize("NFKD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "")
    .slice(0, 60).replace(/-+$/g, "");
}

export function CreateOrganizationForm() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [slugTouched, setSlugTouched] = useState(false);
  const [state, formAction, pending] = useActionState(createOrganization, initialState);

  useEffect(() => {
    if (state.success) router.replace("/app?notice=Organisasi%20berhasil%20dibuat");
  }, [state.success, router]);

  function changeName(value: string) {
    setName(value);
    if (!slugTouched) setSlug(sanitizeSlug(value));
  }

  return <form action={formAction} className="form">
    <label className="muted" htmlFor="org-name">Nama usaha / perusahaan</label>
    <input id="org-name" className="input" name="name" value={name} onChange={e => changeName(e.target.value)}
      placeholder="Contoh: Natus Coil Bekasi" minLength={2} maxLength={120} required />
    <label className="muted" htmlFor="org-slug">Alamat singkat organisasi</label>
    <input id="org-slug" className="input" name="slug" value={slug}
      onChange={e => { setSlugTouched(true); setSlug(sanitizeSlug(e.target.value)); }}
      placeholder="natus-coil-bekasi" minLength={3} maxLength={60} pattern="[a-z0-9][a-z0-9-]{1,58}[a-z0-9]" required />
    <p className="field-hint">Otomatis jadi huruf kecil dan tanda hubung. Contoh: Natus Coil Bekasi → natus-coil-bekasi.</p>
    {state.error && <p className="notice-error" role="alert">{state.error}</p>}
    <button className="btn" type="submit" disabled={pending}>{pending ? <><span className="spinner" /> Menyimpan organisasi...</> : "Buat organisasi"}</button>
  </form>;
}
