"use client";

import React, { useEffect, useState, useCallback } from "react";
import dynamic from "next/dynamic";
import {
  api,
  AnalyticsSummary,
  AuditLog,
  Hotspot,
  Organization,
  User,
  WasteRecord,
  WasteRecordDetail,
} from "@/lib/api";

const LifecycleMap = dynamic(() => import("@/components/LifecycleMap"), {
  ssr: false,
  loading: () => (
    <div className="w-full h-72 rounded-lg border border-slate-200 bg-slate-100 flex items-center justify-center text-xs text-slate-500">
      Loading interactive map...
    </div>
  ),
});

const STATUS_BADGE: Record<string, string> = {
  REPORTED: "bg-slate-100 text-slate-700 border-slate-300",
  COLLECTED: "bg-sky-100 text-sky-800 border-sky-300",
  TRANSFERRED: "bg-amber-100 text-amber-800 border-amber-300",
  RECEIVED_AT_FACILITY: "bg-indigo-100 text-indigo-800 border-indigo-300",
  PROCESSED: "bg-purple-100 text-purple-800 border-purple-300",
  RECYCLED: "bg-emerald-100 text-emerald-800 border-emerald-300",
  RESIDUAL_RECORDED: "bg-teal-100 text-teal-800 border-teal-300",
};

const VERIF_BADGE: Record<string, string> = {
  REPORTED: "bg-slate-100 text-slate-600",
  EVIDENCE_SUBMITTED: "bg-blue-100 text-blue-700",
  UNDER_REVIEW: "bg-amber-100 text-amber-700",
  VERIFIED: "bg-emerald-100 text-emerald-800 font-semibold",
  REJECTED: "bg-rose-100 text-rose-800 font-semibold",
};

export default function DashboardPage() {
  const [orgs, setOrgs] = useState<Organization[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [activeUserId, setActiveUserId] = useState<string>("");
  const [records, setRecords] = useState<WasteRecord[]>([]);
  const [summary, setSummary] = useState<AnalyticsSummary | null>(null);
  const [hotspots, setHotspots] = useState<Hotspot[]>([]);
  const [selectedDetail, setSelectedDetail] = useState<WasteRecordDetail | null>(null);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [statusFilter, setStatusFilter] = useState<string>("");
  const [materialFilter, setMaterialFilter] = useState<string>("");
  const [error, setError] = useState<string>("");
  const [notice, setNotice] = useState<string>("");
  const [showRegister, setShowRegister] = useState(false);

  const [regForm, setRegForm] = useState({
    organization_id: "",
    waste_category: "Post-Consumer Packaging",
    material_type: "PET",
    reported_weight_kg: "100",
    collection_date: "2026-12-10",
    latitude: "19.0760",
    longitude: "72.8777",
    evidence_reference: "",
  });

  const [collectQty, setCollectQty] = useState("");
  const [transferReceiver, setTransferReceiver] = useState("");
  const [transferQty, setTransferQty] = useState("");
  const [procFacility, setProcFacility] = useState("");
  const [procInput, setProcInput] = useState("");
  const [procRecovered, setProcRecovered] = useState("");
  const [procResidual, setProcResidual] = useState("");
  const [procLoss, setProcLoss] = useState("0");
  const [reviewNotes, setReviewNotes] = useState("");

  const activeUser = users.find((u) => u.id === activeUserId);

  const loadAll = useCallback(async () => {
    try {
      const [o, u, r, s, h] = await Promise.all([
        api.getOrganizations(),
        api.getUsers(),
        api.getWasteRecords(statusFilter || undefined, materialFilter || undefined),
        api.getAnalyticsSummary(),
        api.getHotspots(),
      ]);
      setOrgs(o);
      setUsers(u);
      setRecords(r);
      setSummary(s);
      setHotspots(h);
      if (!activeUserId && u.length > 0) setActiveUserId(u[0].id);
      if (!regForm.organization_id && o.length > 0) {
        setRegForm((prev) => ({ ...prev, organization_id: o[0].id }));
      }
      if (!transferReceiver && o.length > 1) setTransferReceiver(o[1].id);
      if (!procFacility) {
        const rec = o.find((org) => org.organization_type === "RECYCLER");
        if (rec) setProcFacility(rec.id);
      }
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Failed to load ledger data");
    }
  }, [statusFilter, materialFilter, activeUserId, regForm.organization_id, transferReceiver, procFacility]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const openRecord = useCallback(async (id: string) => {
    setError("");
    try {
      const [detail, audit] = await Promise.all([api.getWasteDetail(id), api.getAuditHistory(id)]);
      setSelectedDetail(detail);
      setAuditLogs(audit);
      setCollectQty(String(detail.reported_weight_kg));
      setTransferQty(String(detail.reported_weight_kg));
      setProcInput(String(detail.reported_weight_kg));
      setProcRecovered(String(Math.round(detail.reported_weight_kg * 0.82 * 10) / 10));
      setProcResidual(String(Math.round(detail.reported_weight_kg * 0.15 * 10) / 10));
      setProcLoss(String(Math.round(detail.reported_weight_kg * 0.03 * 10) / 10));
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Failed to load record details");
    }
  }, []);

  const handleRunDemo = async () => {
    setError("");
    setNotice("");
    try {
      const { flaggedBatchId } = await api.runHackathonDemo();
      await loadAll();
      await openRecord(flaggedBatchId);
      setNotice(
        "Demo executed: Batch A (100 kg PET) reconciled & verified; Batch B (100 kg HDPE) flagged with 18 kg missing material discrepancy!"
      );
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Demo failed");
    }
  };

  const handleReset = async () => {
    await api.resetDemoData();
    setSelectedDetail(null);
    setNotice("Demo data reset to initial seeded state.");
    await loadAll();
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setNotice("");
    try {
      const created = await api.registerWaste({
        organization_id: regForm.organization_id,
        actor_id: activeUserId || undefined,
        waste_category: regForm.waste_category,
        material_type: regForm.material_type,
        reported_weight_kg: parseFloat(regForm.reported_weight_kg),
        collection_date: regForm.collection_date,
        location: {
          latitude: parseFloat(regForm.latitude),
          longitude: parseFloat(regForm.longitude),
        },
        evidence_reference: regForm.evidence_reference || undefined,
      });
      setShowRegister(false);
      setNotice(`Registered ${created.tracking_id} (${created.reported_weight_kg} kg ${created.material_type}).`);
      await loadAll();
      await openRecord(created.id);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Registration failed");
    }
  };

  const handleCollect = async () => {
    if (!selectedDetail) return;
    setError("");
    try {
      await api.addEvent(selectedDetail.id, {
        event_type: "COLLECTED",
        organization_id: activeUser?.organization_id || orgs[0]?.id,
        actor_id: activeUserId || undefined,
        quantity_kg: parseFloat(collectQty),
        evidence_reference: "weighbridge://collected_slip.pdf",
      });
      setNotice("Collection event recorded.");
      await loadAll();
      await openRecord(selectedDetail.id);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Collection failed");
    }
  };

  const handleTransfer = async () => {
    if (!selectedDetail) return;
    setError("");
    try {
      await api.createTransfer(selectedDetail.id, {
        sender_organization_id: activeUser?.organization_id || selectedDetail.organization_id,
        receiver_organization_id: transferReceiver,
        actor_id: activeUserId || undefined,
        quantity_kg: parseFloat(transferQty),
        evidence_reference: "manifest://transfer_doc.pdf",
      });
      setNotice("Transfer recorded in Chain of Custody.");
      await loadAll();
      await openRecord(selectedDetail.id);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Transfer failed");
    }
  };

  const handleProcess = async () => {
    if (!selectedDetail) return;
    setError("");
    try {
      const res = await api.recordProcessing(selectedDetail.id, {
        facility_id: procFacility,
        actor_id: activeUserId || undefined,
        input_weight_kg: parseFloat(procInput),
        recovered_weight_kg: parseFloat(procRecovered),
        residual_weight_kg: parseFloat(procResidual),
        process_loss_kg: parseFloat(procLoss),
        evidence_reference: "batch://processing_log.pdf",
      });
      setNotice(
        res.is_reconciled
          ? "Processing recorded and mass-balance reconciled."
          : `DISCREPANCY FLAGGED: Missing ${res.missing_quantity_kg} kg (discrepancy ${res.discrepancy_kg} kg). Supporting info required.`
      );
      await loadAll();
      await openRecord(selectedDetail.id);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Processing failed");
    }
  };

  const handleRecycle = async () => {
    if (!selectedDetail) return;
    setError("");
    try {
      const lastProc = selectedDetail.processing_records[selectedDetail.processing_records.length - 1];
      await api.addEvent(selectedDetail.id, {
        event_type: "RECYCLED",
        organization_id: lastProc?.facility_id || procFacility || orgs[0]?.id,
        actor_id: activeUserId || undefined,
        quantity_kg: lastProc ? lastProc.recovered_weight_kg : selectedDetail.reported_weight_kg,
        evidence_reference: "cert://recycled_output.pdf",
      });
      setNotice("RECYCLED event recorded (awaiting Independent Verifier approval).");
      await loadAll();
      await openRecord(selectedDetail.id);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Recycle event failed");
    }
  };

  const handleVerify = async (eventId: string, status: "VERIFIED" | "REJECTED") => {
    if (!selectedDetail || !activeUserId) return;
    setError("");
    try {
      await api.submitVerification({
        lifecycle_event_id: eventId,
        reviewer_id: activeUserId,
        status,
        review_notes: reviewNotes || `${status} by ${activeUser?.name}`,
      });
      setNotice(`Event marked as ${status}.`);
      setReviewNotes("");
      await loadAll();
      await openRecord(selectedDetail.id);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Verification failed");
    }
  };

  const orgName = (id: string) => orgs.find((o) => o.id === id)?.name || id;
  const canVerify = activeUser?.role === "INDEPENDENT_VERIFIER" || activeUser?.role === "ADMINISTRATOR";

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="bg-emerald-950 text-white border-b border-emerald-900">
        <div className="max-w-7xl mx-auto px-4 py-4 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold tracking-tight">Plastic Waste Tracker</h1>
            <p className="text-emerald-300 text-xs">
              Digital Chain of Custody &amp; Mass Balance Validation Engine
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={activeUserId}
              onChange={(e) => setActiveUserId(e.target.value)}
              className="bg-emerald-900 border border-emerald-700 text-white text-xs rounded-md px-2.5 py-1.5"
              aria-label="Active Actor"
            >
              {users.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name} ({u.role})
                </option>
              ))}
            </select>
            <button
              onClick={handleRunDemo}
              className="bg-amber-400 hover:bg-amber-300 text-slate-950 font-semibold text-xs px-3 py-1.5 rounded-md transition"
            >
              Run Demo
            </button>
            <button
              onClick={handleReset}
              className="bg-emerald-900 hover:bg-emerald-800 border border-emerald-700 text-emerald-100 text-xs px-3 py-1.5 rounded-md transition"
            >
              Reset Data
            </button>
            <button
              onClick={() => setShowRegister(true)}
              className="bg-emerald-500 hover:bg-emerald-400 text-emerald-950 font-semibold text-xs px-3.5 py-1.5 rounded-md transition"
            >
              + Register Batch
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 py-6 space-y-6">
        {error && (
          <div className="bg-rose-50 border border-rose-300 text-rose-800 px-4 py-3 rounded-md text-sm">
            {error}
          </div>
        )}
        {notice && (
          <div className="bg-emerald-50 border border-emerald-300 text-emerald-900 px-4 py-3 rounded-md text-sm">
            {notice}
          </div>
        )}

        {/* Lifecycle Intelligence Dashboard */}
        {summary && (
          <section className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3">
            <MetricCard label="Reported" value={`${summary.total_reported_kg} kg`} sub={`${summary.total_records} batches`} />
            <MetricCard label="Collected" value={`${summary.total_collected_kg} kg`} sub="Not equivalent to recycled" accent="sky" />
            <MetricCard label="Processed" value={`${summary.total_processed_kg} kg`} sub={`Residuals: ${summary.total_residuals_kg} kg`} accent="purple" />
            <MetricCard
              label="Verified Recycled"
              value={`${summary.verified_recycled_kg} kg`}
              sub={`Recovery rate: ${summary.material_recovery_rate_pct}%`}
              accent="emerald"
            />
            <MetricCard
              label="Reconciliation Failures"
              value={`${summary.reconciliation_failures}`}
              sub={`Unverified: ${summary.unverified_kg} kg`}
              accent="rose"
            />
          </section>
        )}

        {/* Interactive Geographic Tracking */}
        <section className="bg-white rounded-lg border border-slate-200 shadow-sm p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-semibold text-slate-800 text-sm">Interactive Geographic Tracking</h2>
              <p className="text-xs text-slate-500">
                Collection hotspots (green), recycling facilities (emerald), transporters (amber), and generators (blue). Click a hotspot to inspect its batch.
              </p>
            </div>
            <span className="text-xs text-slate-400">{hotspots.length} active locations</span>
          </div>
          <LifecycleMap hotspots={hotspots} organizations={orgs} onSelectRecord={openRecord} />
        </section>

        {/* Main Grid: Ledger + Chain of Custody Detail */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-6 bg-white rounded-lg border border-slate-200 shadow-sm p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-semibold text-slate-800 text-sm">Digital Chain of Custody Ledger</h2>
              <div className="flex gap-2">
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="border border-slate-300 rounded px-2 py-1 text-xs"
                >
                  <option value="">All Statuses</option>
                  {["REPORTED", "COLLECTED", "TRANSFERRED", "RECEIVED_AT_FACILITY", "PROCESSED", "RECYCLED", "RESIDUAL_RECORDED"].map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
                <select
                  value={materialFilter}
                  onChange={(e) => setMaterialFilter(e.target.value)}
                  className="border border-slate-300 rounded px-2 py-1 text-xs"
                >
                  <option value="">All Materials</option>
                  {["PET", "HDPE", "LDPE", "PP", "PS", "PVC", "OTHER"].map((m) => (
                    <option key={m} value={m}>{m}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="text-[11px] text-slate-500 uppercase bg-slate-50 border-b">
                  <tr>
                    <th className="py-2 px-2.5">Tracking ID</th>
                    <th className="py-2 px-2.5">Material</th>
                    <th className="py-2 px-2.5">Weight</th>
                    <th className="py-2 px-2.5">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {records.map((r) => (
                    <tr
                      key={r.id}
                      onClick={() => openRecord(r.id)}
                      className={`cursor-pointer hover:bg-emerald-50/50 transition ${
                        selectedDetail?.id === r.id ? "bg-emerald-50" : ""
                      }`}
                    >
                      <td className="py-2.5 px-2.5 font-mono font-semibold text-emerald-900">
                        {r.tracking_id}
                        {r.is_sample && (
                          <span className="ml-1.5 text-[10px] font-sans bg-slate-200 text-slate-600 px-1.5 py-0.5 rounded">
                            SAMPLE
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-2.5">
                        <span className="font-medium">{r.material_type}</span>
                        <div className="text-[11px] text-slate-400">{r.waste_category}</div>
                      </td>
                      <td className="py-2.5 px-2.5 font-medium">{r.reported_weight_kg} kg</td>
                      <td className="py-2.5 px-2.5">
                        <span className={`text-[11px] px-2 py-0.5 rounded-full border ${STATUS_BADGE[r.status] || ""}`}>
                          {r.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="lg:col-span-6 bg-white rounded-lg border border-slate-200 shadow-sm p-4 space-y-4">
            {!selectedDetail ? (
              <div className="text-center py-16 text-slate-400 text-sm">
                Select a batch from the ledger or click a map hotspot to inspect its Chain of Custody, Mass Balance, and Audit Trail.
              </div>
            ) : (
              <>
                <div className="flex items-start justify-between border-b pb-3">
                  <div>
                    <div className="text-xs font-mono text-emerald-700 font-semibold">{selectedDetail.tracking_id}</div>
                    <h2 className="font-semibold text-slate-800">
                      {selectedDetail.material_type} — {selectedDetail.reported_weight_kg} kg
                    </h2>
                    <p className="text-xs text-slate-500">
                      {selectedDetail.waste_category} • {orgName(selectedDetail.organization_id)}
                    </p>
                  </div>
                  <span className={`text-xs px-2.5 py-1 rounded-full border ${STATUS_BADGE[selectedDetail.status] || ""}`}>
                    {selectedDetail.status}
                  </span>
                </div>

                {/* Mass Balance Validation Panel */}
                {selectedDetail.processing_records.length > 0 && (
                  <div className="space-y-2">
                    <h3 className="text-xs font-semibold uppercase text-slate-500">Mass Balance Validation</h3>
                    {selectedDetail.processing_records.map((pr) => (
                      <div
                        key={pr.id}
                        className={`p-3 rounded-md border text-xs ${
                          pr.is_reconciled
                            ? "bg-emerald-50 border-emerald-200 text-emerald-900"
                            : "bg-rose-50 border-rose-300 text-rose-900"
                        }`}
                      >
                        <div className="flex justify-between font-semibold">
                          <span>{pr.is_reconciled ? "RECONCILED (Within 2% Tolerance)" : "DISCREPANCY FLAGGED"}</span>
                          <span>Event: {pr.processing_event_id.slice(0, 8)}</span>
                        </div>
                        <div className="mt-1">
                          Input: {pr.input_weight_kg} kg = Recovered: {pr.recovered_weight_kg} kg + Residual:{" "}
                          {pr.residual_weight_kg} kg + Loss: {pr.process_loss_kg} kg
                        </div>
                        {!pr.is_reconciled && (
                          <div className="mt-1 font-semibold text-rose-700">
                            Missing Quantity: {pr.missing_quantity_kg} kg (Discrepancy: {pr.discrepancy_kg} kg) — Supporting information required.
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                {/* Chronological Chain of Custody */}
                <div className="space-y-2">
                  <h3 className="text-xs font-semibold uppercase text-slate-500">Chain of Custody Timeline</h3>
                  {selectedDetail.events.map((ev) => (
                    <div key={ev.id} className="border border-slate-200 rounded-md p-3 text-xs space-y-1">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-slate-800">
                          {ev.previous_status ? `${ev.previous_status} → ` : ""}
                          {ev.new_status} ({ev.quantity_kg} {ev.unit})
                        </span>
                        <span className={`px-2 py-0.5 rounded ${VERIF_BADGE[ev.verification_status] || ""}`}>
                          {ev.verification_status}
                        </span>
                      </div>
                      <div className="text-slate-500">
                        {orgName(ev.organization_id)} • {new Date(ev.event_timestamp).toLocaleString()}
                      </div>
                      {ev.evidence_reference && (
                        <div className="text-blue-600 truncate">Evidence: {ev.evidence_reference}</div>
                      )}
                      {ev.notes && <div className="text-slate-600">{ev.notes}</div>}
                      {ev.rejection_reason && (
                        <div className="text-rose-700 font-medium">Rejection reason: {ev.rejection_reason}</div>
                      )}

                      {ev.verification_status !== "VERIFIED" && (
                        <div className="pt-2 border-t border-slate-100">
                          {canVerify ? (
                            <div className="flex gap-2 items-center">
                              <input
                                type="text"
                                placeholder="Verification / rejection notes..."
                                value={reviewNotes}
                                onChange={(e) => setReviewNotes(e.target.value)}
                                className="flex-1 border rounded px-2 py-1 text-xs"
                              />
                              <button
                                onClick={() => handleVerify(ev.id, "VERIFIED")}
                                className="bg-emerald-600 text-white px-2.5 py-1 rounded hover:bg-emerald-500"
                              >
                                Verify
                              </button>
                              <button
                                onClick={() => handleVerify(ev.id, "REJECTED")}
                                className="bg-rose-600 text-white px-2.5 py-1 rounded hover:bg-rose-500"
                              >
                                Reject
                              </button>
                            </div>
                          ) : (
                            <div className="text-slate-400 italic">
                              Switch Active Actor to INDEPENDENT_VERIFIER or ADMINISTRATOR to verify.
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  ))}
                </div>

                {/* Stage Actions */}
                <div className="border-t pt-3 space-y-3">
                  <h3 className="text-xs font-semibold uppercase text-slate-500">Advance Chain of Custody</h3>

                  {selectedDetail.status === "REPORTED" && (
                    <div className="flex gap-2 items-center text-xs">
                      <input
                        type="number"
                        step="0.1"
                        value={collectQty}
                        onChange={(e) => setCollectQty(e.target.value)}
                        className="w-24 border rounded px-2 py-1"
                      />
                      <button
                        onClick={handleCollect}
                        className="bg-sky-600 text-white px-3 py-1.5 rounded hover:bg-sky-500 font-medium"
                      >
                        Record Collection
                      </button>
                    </div>
                  )}

                  {["REPORTED", "COLLECTED", "TRANSFERRED"].includes(selectedDetail.status) && (
                    <div className="bg-slate-50 p-2.5 rounded border space-y-2 text-xs">
                      <div className="font-medium text-slate-700">Record Transfer</div>
                      <div className="flex gap-2">
                        <select
                          value={transferReceiver}
                          onChange={(e) => setTransferReceiver(e.target.value)}
                          className="flex-1 border rounded px-2 py-1"
                        >
                          {orgs.map((o) => (
                            <option key={o.id} value={o.id}>{o.name}</option>
                          ))}
                        </select>
                        <input
                          type="number"
                          step="0.1"
                          value={transferQty}
                          onChange={(e) => setTransferQty(e.target.value)}
                          className="w-20 border rounded px-2 py-1"
                        />
                        <button
                          onClick={handleTransfer}
                          className="bg-amber-600 text-white px-3 py-1 rounded hover:bg-amber-500"
                        >
                          Transfer
                        </button>
                      </div>
                    </div>
                  )}

                  {["COLLECTED", "TRANSFERRED", "RECEIVED_AT_FACILITY"].includes(selectedDetail.status) && (
                    <div className="bg-slate-50 p-2.5 rounded border space-y-2 text-xs">
                      <div className="font-medium text-slate-700">Record Processing &amp; Mass Balance</div>
                      <select
                        value={procFacility}
                        onChange={(e) => setProcFacility(e.target.value)}
                        className="w-full border rounded px-2 py-1"
                      >
                        {orgs.map((o) => (
                          <option key={o.id} value={o.id}>{o.name}</option>
                        ))}
                      </select>
                      <div className="grid grid-cols-4 gap-1.5">
                        <div>
                          <label className="text-[10px] text-slate-500">Input kg</label>
                          <input type="number" step="0.1" value={procInput} onChange={(e) => setProcInput(e.target.value)} className="w-full border rounded px-1.5 py-1" />
                        </div>
                        <div>
                          <label className="text-[10px] text-slate-500">Recovered</label>
                          <input type="number" step="0.1" value={procRecovered} onChange={(e) => setProcRecovered(e.target.value)} className="w-full border rounded px-1.5 py-1" />
                        </div>
                        <div>
                          <label className="text-[10px] text-slate-500">Residual</label>
                          <input type="number" step="0.1" value={procResidual} onChange={(e) => setProcResidual(e.target.value)} className="w-full border rounded px-1.5 py-1" />
                        </div>
                        <div>
                          <label className="text-[10px] text-slate-500">Loss</label>
                          <input type="number" step="0.1" value={procLoss} onChange={(e) => setProcLoss(e.target.value)} className="w-full border rounded px-1.5 py-1" />
                        </div>
                      </div>
                      <button
                        onClick={handleProcess}
                        className="w-full bg-purple-600 text-white py-1.5 rounded hover:bg-purple-500 font-medium"
                      >
                        Validate &amp; Record Processing
                      </button>
                    </div>
                  )}

                  {selectedDetail.status === "PROCESSED" && (
                    <button
                      onClick={handleRecycle}
                      className="w-full bg-emerald-600 text-white py-1.5 rounded hover:bg-emerald-500 text-xs font-medium"
                    >
                      Mark Final Disposition: RECYCLED
                    </button>
                  )}
                </div>

                {/* Immutable Audit Trail */}
                <div className="border-t pt-3 space-y-1.5">
                  <h3 className="text-xs font-semibold uppercase text-slate-500">Audit Trail</h3>
                  <div className="max-h-36 overflow-y-auto space-y-1">
                    {auditLogs.map((a) => (
                      <div key={a.id} className="text-xs bg-slate-50 px-2.5 py-1.5 rounded border border-slate-100">
                        <span className="font-semibold text-slate-700">{a.action}</span> — {a.details}
                        <div className="text-[10px] text-slate-400">{new Date(a.timestamp).toLocaleString()}</div>
                      </div>
                    ))}
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      </main>

      {showRegister && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center p-4 z-50">
          <form onSubmit={handleRegister} className="bg-white rounded-lg shadow-xl max-w-md w-full p-5 space-y-3">
            <h2 className="text-lg font-semibold text-slate-800">Register Plastic Waste Batch</h2>
            <div className="space-y-2 text-sm">
              <div>
                <label className="block text-xs text-slate-500">Reporting Organization</label>
                <select
                  value={regForm.organization_id}
                  onChange={(e) => setRegForm({ ...regForm, organization_id: e.target.value })}
                  className="w-full border rounded px-2.5 py-1.5"
                >
                  {orgs.map((o) => (
                    <option key={o.id} value={o.id}>{o.name}</option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs text-slate-500">Material Type</label>
                  <select
                    value={regForm.material_type}
                    onChange={(e) => setRegForm({ ...regForm, material_type: e.target.value })}
                    className="w-full border rounded px-2.5 py-1.5"
                  >
                    {["PET", "HDPE", "LDPE", "PP", "PS", "PVC", "OTHER"].map((m) => (
                      <option key={m} value={m}>{m}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs text-slate-500">Weight (kg)</label>
                  <input
                    type="number"
                    step="0.1"
                    min="0.1"
                    required
                    value={regForm.reported_weight_kg}
                    onChange={(e) => setRegForm({ ...regForm, reported_weight_kg: e.target.value })}
                    className="w-full border rounded px-2.5 py-1.5"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs text-slate-500">Waste Category</label>
                <input
                  type="text"
                  required
                  value={regForm.waste_category}
                  onChange={(e) => setRegForm({ ...regForm, waste_category: e.target.value })}
                  className="w-full border rounded px-2.5 py-1.5"
                />
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-xs text-slate-500">Date</label>
                  <input
                    type="date"
                    required
                    value={regForm.collection_date}
                    onChange={(e) => setRegForm({ ...regForm, collection_date: e.target.value })}
                    className="w-full border rounded px-2 py-1.5 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-500">Latitude</label>
                  <input
                    type="number"
                    step="0.0001"
                    required
                    value={regForm.latitude}
                    onChange={(e) => setRegForm({ ...regForm, latitude: e.target.value })}
                    className="w-full border rounded px-2 py-1.5 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-500">Longitude</label>
                  <input
                    type="number"
                    step="0.0001"
                    required
                    value={regForm.longitude}
                    onChange={(e) => setRegForm({ ...regForm, longitude: e.target.value })}
                    className="w-full border rounded px-2 py-1.5 text-xs"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs text-slate-500">Evidence Reference (optional)</label>
                <input
                  type="text"
                  placeholder="e.g. photo://bale_01.jpg"
                  value={regForm.evidence_reference}
                  onChange={(e) => setRegForm({ ...regForm, evidence_reference: e.target.value })}
                  className="w-full border rounded px-2.5 py-1.5"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowRegister(false)}
                className="px-3 py-1.5 text-sm text-slate-600 hover:bg-slate-100 rounded"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 text-sm bg-emerald-600 text-white rounded hover:bg-emerald-500 font-medium"
              >
                Submit
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

function MetricCard({
  label,
  value,
  sub,
  accent = "slate",
}: {
  label: string;
  value: string;
  sub: string;
  accent?: string;
}) {
  const borderMap: Record<string, string> = {
    slate: "border-l-slate-400",
    sky: "border-l-sky-500",
    amber: "border-l-amber-500",
    purple: "border-l-purple-500",
    emerald: "border-l-emerald-500",
    rose: "border-l-rose-500",
  };
  return (
    <div className={`bg-white rounded-lg border border-slate-200 border-l-4 ${borderMap[accent]} p-3 shadow-sm`}>
      <div className="text-xs text-slate-500 font-medium">{label}</div>
      <div className="text-lg font-bold text-slate-800 mt-0.5">{value}</div>
      <div className="text-[11px] text-slate-400">{sub}</div>
    </div>
  );
}
