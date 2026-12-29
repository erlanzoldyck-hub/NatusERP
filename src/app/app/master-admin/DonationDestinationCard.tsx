"use client";

import { useState } from "react";
import { deleteDonationDestination, setDonationDestinationStatus, updateDonationDestination } from "../actions";

type Destination = {
  id: string; provider: string; account_label: string; account_number: string;
  account_holder: string; note: string | null; is_active: boolean;
};

export function DonationDestinationCard({ item }: { item: Destination }) {
  const [editing,setEditing]=useState(false);
  const [busy,setBusy]=useState(false);
  function confirmDelete(event: React.FormEvent<HTMLFormElement>) {
    if (!window.confirm("Hapus tujuan pembayaran ini secara permanen? Pastikan nomor dan nama akun sudah tidak digunakan.")) {
      event.preventDefault();
    }
  }
  return <article className="panel payment-destination-card">
    <div className="payment-destination-heading">
      <div><strong>{item.account_label}</strong><span className="muted">{item.provider} · {item.account_number}</span></div>
      <span className={"member-status "+(item.is_active?"active":"pending")}>{item.is_active?"AKTIF":"NONAKTIF"}</span>
    </div>
    <div className="muted">Atas nama: {item.account_holder}</div>
    {item.note&&<div className="muted">{item.note}</div>}
    <div className="payment-destination-actions">
      <button className="btn secondary" type="button" onClick={()=>setEditing(v=>!v)}>{editing?"Tutup edit":"Edit"}</button>
      <form action={setDonationDestinationStatus}>
        <input type="hidden" name="id" value={item.id}/>
        <input type="hidden" name="active" value={String(!item.is_active)}/>
        <button className="btn secondary" type="submit">{item.is_active?"Nonaktifkan":"Aktifkan"}</button>
      </form>
      <form action={deleteDonationDestination} onSubmit={confirmDelete}>
        <input type="hidden" name="id" value={item.id}/>
        <button className="btn danger" type="submit">Hapus</button>
      </form>
    </div>
    {editing&&<form action={updateDonationDestination} className="form payment-edit-form">
      <input type="hidden" name="id" value={item.id}/>
      <label>Jenis tujuan<select className="input" name="provider" defaultValue={item.provider} required><option>DANA</option><option>OVO</option><option>GoPay</option><option>ShopeePay</option><option>Bank</option></select></label>
      <label>Label rekening / e-wallet<input className="input" name="account_label" defaultValue={item.account_label} maxLength={80} required/></label>
      <label>Nomor rekening / e-wallet<input className="input" name="account_number" defaultValue={item.account_number} maxLength={80} required/></label>
      <label>Nama pemilik<input className="input" name="account_holder" defaultValue={item.account_holder} maxLength={120} required/></label>
      <label>Catatan<input className="input" name="note" defaultValue={item.note||""} maxLength={240}/></label>
      <button className="btn" type="submit" disabled={busy} onClick={()=>setBusy(true)}>Simpan perubahan</button>
    </form>}
  </article>;
}
