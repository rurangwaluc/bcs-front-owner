"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { apiFetch } from "../../../lib/api";

const METHODS = ["CASH", "MOMO", "BANK"];
const LABELS = { CASH: "Cash", MOMO: "MoMo", BANK: "Bank" };
const fieldClass = "w-full min-h-11 rounded-xl border border-stone-300 bg-white px-3 py-2.5 text-sm text-stone-950 outline-none focus:border-stone-950 focus:ring-2 focus:ring-stone-200 dark:border-stone-700 dark:bg-stone-950 dark:text-stone-50 dark:focus:border-stone-300 dark:focus:ring-stone-800";

function requestKey() {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID().replaceAll("-", "");
  }
  // Fail closed instead of risking duplicate ledger movements without a reliable key.
  throw new Error("Secure request identifiers are unavailable in this browser");
}

function formatAmount(value) {
  return `RWF ${Number(value || 0).toLocaleString("en-US")}`;
}

export default function OwnerMoneyTransfersPanel({ locations = [] }) {
  const branches = useMemo(() => (Array.isArray(locations) ? locations : []).filter((x) =>
    String(x?.status || "").toUpperCase() === "ACTIVE"), [locations]);
  const [locationId, setLocationId] = useState("");
  const [source, setSource] = useState("CASH");
  const [destination, setDestination] = useState("MOMO");
  const [amount, setAmount] = useState("");
  const [reference, setReference] = useState("");
  const [note, setNote] = useState("");
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const keyRef = useRef(null);
  const inFlight = useRef(false);
  const effectiveBranch = locationId || (branches.length === 1 ? String(branches[0].id) : "");

  const fetchHistory = useCallback(async (branchId) => {
    if (!branchId) { setRecords([]); return; }
    setLoading(true);
    try {
      const result = await apiFetch(`/owner/money-transfers?${new URLSearchParams({ locationId: branchId, limit: "30" })}`);
      setRecords(Array.isArray(result?.transfers) ? result.transfers : []);
    } catch (e) {
      setError(e?.data?.error || e.message || "Could not load transfer history");
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { fetchHistory(effectiveBranch); }, [effectiveBranch, fetchHistory]);

  function change(setter, value) {
    if (saving) return;
    setter(value);
    keyRef.current = null;
    setSuccess("");
    setError("");
  }

  async function submit(event) {
    event.preventDefault();
    if (inFlight.current) return;
    setError(""); setSuccess("");
    const value = Number(amount);
    if (!effectiveBranch) { setError("Select a branch"); return; }
    if (!METHODS.includes(source) || !METHODS.includes(destination) || source === destination) {
      setError("Choose two different money methods"); return;
    }
    if (!Number.isSafeInteger(value) || value <= 0) {
      setError("Enter a positive whole RWF amount"); return;
    }
    inFlight.current = true;
    setSaving(true);
    try {
      if (!keyRef.current) keyRef.current = requestKey();
      const response = await apiFetch("/owner/money-transfers", {
        method: "POST",
        body: { locationId: Number(effectiveBranch), source, destination, amount: value,
          reference: reference.trim(), note: note.trim(), idempotencyKey: keyRef.current },
      });
      setSuccess(response?.transfer?.duplicate ? "Transfer already recorded. No duplicate deduction was made." : "Transfer recorded successfully.");
      keyRef.current = null;
      setAmount(""); setReference(""); setNote("");
      await fetchHistory(effectiveBranch);
    } catch (e) {
      // Preserve the same request key on retry if the server response was lost.
      setError(e?.data?.error || e?.message || "Transfer could not be completed");
    } finally { setSaving(false); inFlight.current = false; }
  }

  return (
    <section className="rounded-2xl border border-stone-200 bg-white p-4 shadow-sm dark:border-stone-800 dark:bg-stone-950 sm:p-6">
      <div className="mb-5">
        <h2 className="text-lg font-bold tracking-tight text-stone-950 dark:text-stone-50">Transfer money</h2>
        <p className="mt-1 text-sm text-stone-600 dark:text-stone-400">Move available funds between Cash, MoMo and Bank within one branch.</p>
      </div>
      <form onSubmit={submit} className="space-y-4">
        <div className="grid gap-4 md:grid-cols-2">
          <label className="block text-sm font-medium text-stone-700 dark:text-stone-300">Branch
            <select className={`${fieldClass} mt-1`} value={effectiveBranch} onChange={(e) => change(setLocationId, e.target.value)} disabled={saving} required>
              <option value="">Select branch</option>
              {branches.map((branch) => <option key={branch.id} value={String(branch.id)}>{branch.name || `Branch #${branch.id}`}</option>)}
            </select>
          </label>
          <label className="block text-sm font-medium text-stone-700 dark:text-stone-300">Amount (RWF)
            <input className={`${fieldClass} mt-1`} type="number" min="1" step="1" inputMode="numeric" value={amount} onChange={(e) => change(setAmount, e.target.value)} disabled={saving} placeholder="0" required />
          </label>
          <label className="block text-sm font-medium text-stone-700 dark:text-stone-300">From
            <select className={`${fieldClass} mt-1`} value={source} onChange={(e) => change(setSource, e.target.value)} disabled={saving}>
              {METHODS.map((method) => <option key={method} value={method}>{LABELS[method]}</option>)}
            </select>
          </label>
          <label className="block text-sm font-medium text-stone-700 dark:text-stone-300">To
            <select className={`${fieldClass} mt-1`} value={destination} onChange={(e) => change(setDestination, e.target.value)} disabled={saving}>
              {METHODS.map((method) => <option key={method} value={method}>{LABELS[method]}</option>)}
            </select>
          </label>
          <label className="block text-sm font-medium text-stone-700 dark:text-stone-300">Reference (optional)
            <input className={`${fieldClass} mt-1`} maxLength={80} value={reference} onChange={(e) => change(setReference, e.target.value)} disabled={saving} placeholder="Transaction reference" />
          </label>
          <label className="block text-sm font-medium text-stone-700 dark:text-stone-300">Note (optional)
            <input className={`${fieldClass} mt-1`} maxLength={300} value={note} onChange={(e) => change(setNote, e.target.value)} disabled={saving} placeholder="Reason for transfer" />
          </label>
        </div>
        {error && <p role="alert" className="text-sm font-medium text-rose-700 dark:text-rose-300">{error}</p>}
        {success && <p role="status" className="text-sm font-medium text-emerald-700 dark:text-emerald-300">{success}</p>}
        <button type="submit" disabled={saving || !effectiveBranch || source === destination} className="min-h-11 rounded-xl bg-stone-950 px-5 text-sm font-semibold text-white transition hover:bg-stone-800 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-stone-100 dark:text-stone-950 dark:hover:bg-white">
          {saving ? "Recording transfer..." : "Transfer money"}
        </button>
      </form>
      <div className="mt-7 border-t border-stone-200 pt-5 dark:border-stone-800">
        <div className="mb-3 flex items-center justify-between gap-3">
          <h3 className="text-sm font-bold text-stone-950 dark:text-stone-50">Recent transfers</h3>
          <button className="text-sm font-medium text-stone-700 underline underline-offset-4 dark:text-stone-300" type="button" onClick={() => fetchHistory(effectiveBranch)} disabled={loading || !effectiveBranch}>Refresh</button>
        </div>
        {loading ? <p className="text-sm text-stone-500">Loading transfers...</p> : records.length === 0 ? <p className="text-sm text-stone-500">No transfers recorded for this branch.</p> :
          <div className="overflow-x-auto"><table className="w-full min-w-[540px] text-left text-sm">
            <thead className="text-stone-500 dark:text-stone-400"><tr><th className="py-2 font-medium">Date</th><th className="py-2 font-medium">From</th><th className="py-2 font-medium">To</th><th className="py-2 font-medium">Amount</th><th className="py-2 font-medium">Reference</th></tr></thead>
            <tbody className="divide-y divide-stone-100 dark:divide-stone-800">{records.map((row) =>
              <tr key={row.id} className="text-stone-800 dark:text-stone-200"><td className="py-3 pr-3 whitespace-nowrap">{row.createdAt ? new Date(row.createdAt).toLocaleString("en-GB") : "—"}</td><td className="py-3 pr-3">{LABELS[row.source] || row.source}</td><td className="py-3 pr-3">{LABELS[row.destination] || row.destination}</td><td className="py-3 pr-3 whitespace-nowrap font-semibold">{formatAmount(row.amount)}</td><td className="py-3">{row.reference || "—"}</td></tr>)}
            </tbody></table></div>}
      </div>
    </section>
  );
}
