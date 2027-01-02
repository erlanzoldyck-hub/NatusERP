"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { createSale, voidSale, type SaleDraftItem } from "../actions";

type Product = { id: string; name: string; selling_price: number | string; unit: string };
type SaleItem = { id: string; item_name: string; quantity: number | string; unit_price: number | string; line_total: number | string };
type Sale = { id: string; receipt_number: string; total_amount: number | string; payment_method: string; note: string | null; sold_at: string; status: "posted" | "void"; void_reason: string | null; sale_items: SaleItem[] };

const money = (value: number | string) => new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(Number(value) || 0);
const paymentLabels: Record<string, string> = { cash: "Tunai", transfer: "Transfer", qris: "QRIS", other: "Lainnya" };

export function SalesWorkspace({ organizationId, branchId, products, sales, canCreate, canVoid, from, to, totalPeriod }: {
  organizationId: string; branchId: string; products: Product[]; sales: Sale[]; canCreate: boolean; canVoid: boolean; from: string; to: string; totalPeriod: number;
}) {
  const router = useRouter();
  const [items, setItems] = useState<SaleDraftItem[]>([{ productId: "", quantity: 1 }]);
  const [paymentMethod, setPaymentMethod] = useState<"cash" | "transfer" | "qris" | "other">("cash");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [voidBusy, setVoidBusy] = useState<string | null>(null);

  const total = useMemo(() => items.reduce((sum, item) => {
    const product = products.find((p) => p.id === item.productId);
    return sum + (Number(product?.selling_price) || 0) * (Number(item.quantity) || 0);
  }, 0), [items, products]);

  function updateItem(index: number, patch: Partial<SaleDraftItem>) {
    setItems((current) => current.map((item, i) => i === index ? { ...item, ...patch } : item));
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true); setError(""); setSuccess("");
    try {
      const result = await createSale(organizationId, branchId, { items, paymentMethod, note });
      if (!result.ok) { setError(result.error); return; }
      setItems([{ productId: "", quantity: 1 }]); setNote(""); setPaymentMethod("cash");
      setSuccess("Transaksi " + result.receiptNumber + " berhasil disimpan.");
      router.refresh();
    } catch {
      setError("Transaksi belum berhasil disimpan. Periksa koneksi lalu coba lagi.");
    } finally { setBusy(false); }
  }

  async function handleVoid(sale: Sale) {
    const reason = window.prompt("Alasan pembatalan transaksi (minimal 5 karakter):");
    if (reason === null) return;
    setVoidBusy(sale.id); setError(""); setSuccess("");
    try {
      const result = await voidSale(organizationId, sale.id, reason);
      if (!result.ok) { setError(result.error); return; }
      setSuccess("Transaksi " + sale.receipt_number + " berhasil dibatalkan dan dicatat di audit trail.");
      router.refresh();
    } catch { setError("Void gagal. Coba muat ulang halaman."); }
    finally { setVoidBusy(null); }
  }

  return <div className="sales-workspace">
    <section className="sales-summary-grid">
      <article className="sales-summary"><span>Transaksi aktif</span><strong>{sales.filter((sale) => sale.status === "posted").length}</strong><small>Dalam periode terpilih</small></article>
      <article className="sales-summary"><span>Total penjualan</span><strong>{money(totalPeriod)}</strong><small>Akumulasi periode</small></article>
    </section>

    <section className="panel sales-period">
      <div><span className="eyebrow">REKAP PERIODE</span><h2>Ringkasan penjualan</h2></div>
      <form method="get" className="sales-date-filter">
        <label>Dari<input type="date" name="from" defaultValue={from} /></label>
        <label>Sampai<input type="date" name="to" defaultValue={to} /></label>
        <button className="btn secondary" type="submit">Terapkan</button>
      </form>
    </section>

    {canCreate && <section className="panel sales-create">
      <div className="section-heading"><div><span className="eyebrow">TRANSAKSI BARU</span><h2>Catat penjualan</h2></div></div>
      {products.length === 0 ? <p className="muted">Belum ada produk aktif. Tambahkan produk di modul Stok terlebih dahulu.</p> : <form onSubmit={submit}>
        <div className="sales-line-list">
          {items.map((item, index) => {
            const product = products.find((p) => p.id === item.productId);
            return <div className="sales-line" key={index}>
              <label>Produk
                <select required value={item.productId} onChange={(e) => updateItem(index, { productId: e.target.value })}>
                  <option value="">Pilih produk</option>
                  {products.map((p) => <option key={p.id} value={p.id}>{p.name} · {money(p.selling_price)}</option>)}
                </select>
              </label>
              <label>Jumlah
                <input type="number" min="0.001" max="1000000" step="0.001" value={item.quantity} onChange={(e) => updateItem(index, { quantity: Number(e.target.value) })} required />
              </label>
              <div className="sales-line-total"><small>Subtotal</small><strong>{money((Number(product?.selling_price) || 0) * item.quantity)}</strong></div>
              {items.length > 1 && <button type="button" className="sales-remove" onClick={() => setItems((current) => current.filter((_, i) => i !== index))} aria-label="Hapus item">×</button>}
            </div>;
          })}
        </div>
        <button type="button" className="btn secondary sales-add" onClick={() => setItems((current) => [...current, { productId: "", quantity: 1 }])} disabled={items.length >= 50}>＋ Tambah item</button>
        <div className="sales-form-grid">
          <label>Metode pembayaran
            <select value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value as typeof paymentMethod)}>
              <option value="cash">Tunai</option><option value="transfer">Transfer</option><option value="qris">QRIS</option><option value="other">Lainnya</option>
            </select>
          </label>
          <label>Catatan (opsional)<input value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} placeholder="Contoh: penjualan langsung" /></label>
        </div>
        <div className="sales-grand-total"><span>Total transaksi</span><strong>{money(total)}</strong></div>
        {error && <p className="notice-error" role="alert">{error}</p>}
        {success && <p className="notice-success" role="status">{success}</p>}
        <button className="btn" type="submit" disabled={busy || total <= 0}>{busy ? "Menyimpan transaksi…" : "Simpan transaksi"}</button>
      </form>}
    </section>}

    {(error || success) && <p className={error ? "notice-error" : "notice-success"} role={error ? "alert" : "status"}>{error || success}</p>}

    <section className="panel sales-list">
      <div className="section-heading"><div><span className="eyebrow">RIWAYAT</span><h2>Daftar transaksi</h2></div></div>
      {sales.length === 0 ? <p className="muted">Belum ada transaksi pada periode ini.</p> : <div className="sales-record-list">
        {sales.map((sale) => <details className="sales-record" key={sale.id}>
          <summary><span><strong>{sale.receipt_number} · {sale.status === "void" ? "DIBATALKAN" : "POSTED"}</strong><small>{new Date(sale.sold_at).toLocaleString("id-ID", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Jakarta" })}</small></span><span><strong>{money(sale.total_amount)}</strong><small>{paymentLabels[sale.payment_method] || sale.payment_method}</small></span></summary>
          <div className="sales-record-detail">
            {sale.sale_items?.map((item) => <div className="sales-record-item" key={item.id}><span>{item.item_name} × {item.quantity}</span><strong>{money(item.line_total)}</strong></div>)}
            {sale.note && <p className="muted">Catatan: {sale.note}</p>}
            {sale.status === "void" && <p className="notice-error">Alasan void: {sale.void_reason || "Tidak tersedia"}</p>}
            {canVoid && sale.status === "posted" && <button type="button" className="btn secondary sales-open-link" disabled={voidBusy === sale.id} onClick={() => handleVoid(sale)}>{voidBusy === sale.id ? "Membatalkan…" : "Batalkan transaksi"}</button>}
          </div>
        </details>)}
      </div>}
    </section>
  </div>;
}
