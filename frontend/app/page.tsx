"use client";

import React, { useEffect, useState, useCallback, useMemo } from "react";
import dynamic from "next/dynamic";
import {
  api,
  AnalyticsSummary,
  AuditLog,
  Hotspot,
  LifecycleEvent,
  Organization,
  User,
  WasteRecord,
  WasteRecordDetail,
} from "@/lib/api";

const LifecycleMap = dynamic(() => import("@/components/LifecycleMap"), {
  ssr: false,
  loading: () => (
    <div className="w-full h-96 rounded-lg border border-slate-200 bg-slate-100 flex items-center justify-center text-xs text-slate-500">
      Loading interactive map...
    </div>
  ),
});

type TabKey = "overview" | "tracking" | "map" | "verification" | "analytics";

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
  const [activeTab, setActiveTab] = useState<TabKey>("overview");
  const [orgs, setOrgs] = useState<Organization[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [activeUserId, setActiveUserId] = useState<string>("");
  const [records, setRecords] = useState<WasteRecord[]>([]);
  const [allDetails, setAllDetails] = useState<WasteRecordDetail[]>([]);
  const [summary, setSummary] = useState<AnalyticsSummary | null>(null);
  const [hotspots, setHotspots] = useState<Hotspot[]>([]);
  const [selectedDetail, setSelectedDetail] = useState<WasteRecordDetail | null>(null);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);

  const [searchQuery, setSearchQuery] = useState("");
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
  const canVerify = activeUser?.role === "INDEPENDENT_VERIFIER" || activeUser?.role === "ADMINISTRATOR";
  const orgName = useCallback((id: string) => orgs.find((o) => o.id === id)?.name || id, [orgs]);

  const loadAll = useCallback(async () => {
    try {
      const [o, u, r, s, h] = await Promise.all([
        api.getOrganizations(),
        api.getUsers(),
        api.getWasteRecords(statusFilter || undefined, materialFilter || undefined),
        api.getAnalyticsSummary(),
        api.getHotspots(),
      ]);
      const details = await Promise.all(r.map((rec) => api.getWasteDetail(rec.id)));
      setOrgs(o);
      setUsers(u);
      setRecords(r);
      setAllDetails(details);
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

  const openRecord = useCallback(async (id: string, switchToTracking = false) => {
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
      if (switchToTracking) setActiveTab("tracking");
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Failed to load record details");
    }
  }, []);

  const filteredRecords = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return records;
    return records.filter(
      (r) =>
        r.tracking_id.toLowerCase().includes(q) ||
        r.material_type.toLowerCase().includes(q) ||
        r.waste_category.toLowerCase().includes(q) ||
        orgName(r.organization_id).toLowerCase().includes(q)
    );
  }, [records, searchQuery, orgName]);

  const pendingVerificationItems = useMemo(() => {
    const items: { record: WasteRecordDetail; event: LifecycleEvent }[] = [];
    for (const d of allDetails) {
      for (const ev of d.events) {
        if (ev.verification_status !== "VERIFIED" && ev.verification_status !== "REJECTED") {
          items.push({ record: d, event: ev });
        }
      }
    }
    return items;
  }, [allDetails]);

  const handleRunDemo = async () => {
    setError("");
    setNotice("");
    try {
      const { flaggedBatchId } = await api.runHackathonDemo();
      await loadAll();
      await openRecord(flaggedBatchId, true);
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
      await openRecord(created.id, true);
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
          ? "Mass balance PASS: Input reconciled with outputs within 2% tolerance."
          : `Mass balance DISCREPANCY: Missing ${res.missing_quantity_kg} kg. Supporting information required.`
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

  const handleVerify = async (eventId: string, status: "VERIFIED" | "REJECTED", batchId?: string) => {
    const targetBatchId = batchId || selectedDetail?.id;
    if (!targetBatchId || !activeUserId) return;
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
      if (selectedDetail?.id === targetBatchId) {
        await openRecord(targetBatchId);
      }
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Verification failed");
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Top Header */}
      <header className="bg-emerald-950 text-white border-b border-emerald-900">
        <div className="max-w-7xl mx-auto px-4 py-3.5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div>
            <h1 className="text-lg font-bold tracking-tight">Plastic Waste Tracker</h1>
            <p className="text-emerald-300 text-xs">
              Verifiable Digital Chain of Custody &amp; Mass Balance Validation
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={activeUserId}
              onChange={(e) => setActiveUserId(e.target.value)}
              className="bg-emerald-900 border border-emerald-700 text-white text-xs rounded-md px-2.5 py-1.5"
              aria-label="Active Actor"
              title="Switch active role to test permissions"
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
              title="Run reproducible 100 kg valid + 100 kg discrepancy demo"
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

        {/* 5-Tab Navigation */}
        <nav className="max-w-7xl mx-auto px-4 flex gap-1 overflow-x-auto border-t border-emerald-900/80">
          {(
            [
              { key: "overview", label: "Overview" },
              { key: "tracking", label: "Batch Tracking" },
              { key: "map", label: "Geographic Map" },
              { key: "verification", label: `Verification Centre (${pendingVerificationItems.length})` },
              { key: "analytics", label: "Analytics" },
            ] as { key: TabKey; label: string }[]
          ).map((tab) => (
            <button
              key={tab.key}
              onClick={() => setActiveTab(tab.key)}
              className={`px-4 py-2.5 text-xs font-medium whitespace-nowrap border-b-2 transition ${
                activeTab === tab.key
                  ? "border-emerald-400 text-white"
                  : "border-transparent text-emerald-300 hover:text-white"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </nav>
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

        {/* TAB 1: OVERVIEW */}
        {activeTab === "overview" && (
          <div className="space-y-6">
            {/* 10-Second Value Proposition Banner */}
            <section className="bg-white rounded-lg border border-slate-200 p-5 shadow-sm space-y-4">
              <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
                <div>
                  <h2 className="text-base font-bold text-slate-900">
                    Can we prove where collected plastic goes and how much is actually recycled?
                  </h2>
                  <p className="text-xs text-slate-600 mt-1">
                    Collection is not recycling. Every batch is tracked from pickup to final recovery using a{" "}
                    <span className="font-semibold text-emerald-800">Digital Chain of Custody</span> and{" "}
                    <span className="font-semibold text-emerald-800">Mass Balance Validation Engine</span>.
                  </p>
                </div>
                <button
                  onClick={() => setActiveTab("tracking")}
                  className="self-start bg-emerald-800 hover:bg-emerald-700 text-white text-xs font-medium px-4 py-2 rounded-md transition"
                >
                  Inspect Batch Ledger →
                </button>
              </div>

              {/* Visual Lifecycle Progression */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3 pt-2">
                {[
                  { step: "1. Register & Collect", desc: "Log material, weight, GPS & weighbridge slip" },
                  { step: "2. Transfer Custody", desc: "Handover between collectors, transporters & recyclers" },
                  { step: "3. Mass Balance Check", desc: "Validate Input = Recovered + Residual + Loss" },
                  { step: "4. Independent Verify", desc: "Only authorized verifiers approve recycled output" },
                ].map((s) => (
                  <div key={s.step} className="bg-emerald-50/60 border border-emerald-200 rounded-md p-3">
                    <div className="text-xs font-bold text-emerald-900">{s.step}</div>
                    <div className="text-[11px] text-slate-600 mt-0.5">{s.desc}</div>
                  </div>
                ))}
              </div>
            </section>

            {/* Key Metrics */}
            {summary && (
              <section className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
                <MetricCard label="Total Reported" value={`${summary.total_reported_kg} kg`} sub={`${summary.total_records} batches`} />
                <MetricCard label="Total Collected" value={`${summary.total_collected_kg} kg`} sub="Picked up from source" accent="sky" />
                <MetricCard label="Total Transferred" value={`${summary.total_transferred_kg} kg`} sub="Chain of custody" accent="amber" />
                <MetricCard label="Total Processed" value={`${summary.total_processed_kg} kg`} sub={`Residuals: ${summary.total_residuals_kg} kg`} accent="purple" />
                <MetricCard label="Verified Recycled" value={`${summary.verified_recycled_kg} kg`} sub={`Recovery: ${summary.material_recovery_rate_pct}%`} accent="emerald" />
                <MetricCard label="Pending Verification" value={`${summary.unverified_kg} kg`} sub={`${summary.reconciliation_failures} mass-balance flags`} accent="rose" />
              </section>
            )}

            {/* Recent Batches Quick View */}
            <section className="bg-white rounded-lg border border-slate-200 p-4 shadow-sm space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-slate-800">Recent Plastic Batches</h3>
                <button
                  onClick={() => setActiveTab("tracking")}
                  className="text-xs text-emerald-700 hover:underline font-medium"
                >
                  View all {records.length} batches →
                </button>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {records.slice(0, 3).map((r) => (
                  <div
                    key={r.id}
                    onClick={() => openRecord(r.id, true)}
                    className="border border-slate-200 rounded-md p-3 hover:border-emerald-400 cursor-pointer transition"
                  >
                    <div className="flex justify-between items-center">
                      <span className="font-mono text-xs font-bold text-emerald-900">{r.tracking_id}</span>
                      <span className={`text-[10px] px-2 py-0.5 rounded-full border ${STATUS_BADGE[r.status] || ""}`}>
                        {r.status}
                      </span>
                    </div>
                    <div className="text-sm font-semibold mt-1">
                      {r.material_type} — {r.reported_weight_kg} kg
                    </div>
                    <div className="text-xs text-slate-500">{orgName(r.organization_id)}</div>
                  </div>
                ))}
              </div>
            </section>
          </div>
        )}

        {/* TAB 2: BATCH TRACKING */}
        {activeTab === "tracking" && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-5 bg-white rounded-lg border border-slate-200 shadow-sm p-4 space-y-3">
              <h2 className="font-semibold text-slate-800 text-sm">Searchable Batch Ledger</h2>
              <input
                type="text"
                placeholder="Search by Tracking ID, material, or organization..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full border border-slate-300 rounded-md px-3 py-1.5 text-xs"
              />
              <div className="flex gap-2">
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="flex-1 border border-slate-300 rounded px-2 py-1 text-xs"
                >
                  <option value="">All Statuses</option>
                  {["REPORTED", "COLLECTED", "TRANSFERRED", "RECEIVED_AT_FACILITY", "PROCESSED", "RECYCLED", "RESIDUAL_RECORDED"].map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
                <select
                  value={materialFilter}
                  onChange={(e) => setMaterialFilter(e.target.value)}
                  className="flex-1 border border-slate-300 rounded px-2 py-1 text-xs"
                >
                  <option value="">All Materials</option>
                  {["PET", "HDPE", "LDPE", "PP", "PS", "PVC", "OTHER"].map((m) => (
                    <option key={m} value={m}>{m}</option>
                  ))}
                </select>
              </div>

              <div className="divide-y divide-slate-100 max-h-[560px] overflow-y-auto">
                {filteredRecords.map((r) => (
                  <div
                    key={r.id}
                    onClick={() => openRecord(r.id)}
                    className={`py-2.5 px-2 cursor-pointer hover:bg-emerald-50/50 rounded transition ${
                      selectedDetail?.id === r.id ? "bg-emerald-50 border-l-2 border-emerald-600" : ""
                    }`}
                  >
                    <div className="flex justify-between items-center">
                      <span className="font-mono text-xs font-bold text-emerald-900">{r.tracking_id}</span>
                      <span className={`text-[10px] px-2 py-0.5 rounded-full border ${STATUS_BADGE[r.status] || ""}`}>
                        {r.status}
                      </span>
                    </div>
                    <div className="text-xs font-medium mt-0.5">
                      {r.material_type} • {r.reported_weight_kg} kg
                    </div>
                    <div className="text-[11px] text-slate-500">{orgName(r.organization_id)}</div>
                  </div>
                ))}
                {filteredRecords.length === 0 && (
                  <div className="py-10 text-center text-xs text-slate-400">
                    No batches match your search. Try clearing filters or registering a new batch.
                  </div>
                )}
              </div>
            </div>

            <div className="lg:col-span-7 bg-white rounded-lg border border-slate-200 shadow-sm p-4 space-y-4">
              {!selectedDetail ? (
                <div className="text-center py-20 text-slate-400 text-sm">
                  Select a batch from the ledger to inspect its Chain of Custody, Mass Balance Validation, and Audit Trail.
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
                        {selectedDetail.waste_category} • {orgName(selectedDetail.organization_id)} • GPS ({selectedDetail.latitude}, {selectedDetail.longitude})
                      </p>
                    </div>
                    <span className={`text-xs px-2.5 py-1 rounded-full border ${STATUS_BADGE[selectedDetail.status] || ""}`}>
                      {selectedDetail.status}
                    </span>
                  </div>

                  {/* Signature Mass Balance Validation Card */}
                  {selectedDetail.processing_records.length > 0 && (
                    <div className="space-y-2">
                      <h3 className="text-xs font-semibold uppercase text-slate-500">Mass Balance Validation</h3>
                      {selectedDetail.processing_records.map((pr) => {
                        const state = pr.is_reconciled
                          ? Math.abs(pr.discrepancy_kg) > 0
                            ? "WARNING"
                            : "PASS"
                          : "DISCREPANCY";
                        const styleMap = {
                          PASS: "bg-emerald-50 border-emerald-300 text-emerald-900",
                          WARNING: "bg-amber-50 border-amber-300 text-amber-900",
                          DISCREPANCY: "bg-rose-50 border-rose-300 text-rose-900",
                        };
                        return (
                          <div key={pr.id} className={`p-3.5 rounded-md border text-xs space-y-1.5 ${styleMap[state]}`}>
                            <div className="flex justify-between items-center">
                              <span className="font-bold">
                                {state === "PASS" && "PASS — Mass Balance Reconciled"}
                                {state === "WARNING" && "WARNING — Minor Tolerance Variance"}
                                {state === "DISCREPANCY" && "DISCREPANCY — Unaccounted Material"}
                              </span>
                              <span className="font-mono text-[11px]">Event {pr.processing_event_id.slice(0, 8)}</span>
                            </div>
                            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 pt-1 text-[11px]">
                              <div>Input: <strong>{pr.input_weight_kg} kg</strong></div>
                              <div>Recovered: <strong>{pr.recovered_weight_kg} kg</strong></div>
                              <div>Residual: <strong>{pr.residual_weight_kg} kg</strong></div>
                              <div>Loss: <strong>{pr.process_loss_kg} kg</strong></div>
                              <div>Diff: <strong>{pr.discrepancy_kg} kg</strong></div>
                            </div>
                            {!pr.is_reconciled && (
                              <p className="text-rose-800 pt-1">
                                Plain-language explanation: {pr.input_weight_kg} kg entered processing, but only{" "}
                                {pr.recovered_weight_kg + pr.residual_weight_kg + pr.process_loss_kg} kg was accounted for.{" "}
                                <strong>{pr.missing_quantity_kg} kg is missing</strong> and cannot be marked reconciled without supporting evidence.
                              </p>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* Chronological Timeline */}
                  <div className="space-y-2">
                    <h3 className="text-xs font-semibold uppercase text-slate-500">Lifecycle Timeline</h3>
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
                      </div>
                    ))}
                  </div>

                  {/* Advance Chain of Custody */}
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

                  {/* Audit Trail */}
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
        )}

        {/* TAB 3: GEOGRAPHIC MAP */}
        {activeTab === "map" && (
          <section className="bg-white rounded-lg border border-slate-200 shadow-sm p-4 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-semibold text-slate-800 text-sm">Geographic Collection &amp; Facility Map</h2>
                <p className="text-xs text-slate-500">
                  Real locations from registered batches and facilities. Click any hotspot to open its batch in Batch Tracking.
                </p>
              </div>
              <span className="text-xs text-slate-500">{hotspots.length} active locations</span>
            </div>
            <LifecycleMap hotspots={hotspots} organizations={orgs} onSelectRecord={(id) => openRecord(id, true)} />
          </section>
        )}

        {/* TAB 4: VERIFICATION CENTRE */}
        {activeTab === "verification" && (
          <section className="bg-white rounded-lg border border-slate-200 shadow-sm p-4 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 border-b pb-3">
              <div>
                <h2 className="font-semibold text-slate-800 text-sm">Verification Centre</h2>
                <p className="text-xs text-slate-500">
                  Only Independent Verifiers or Administrators can approve or reject lifecycle events.
                </p>
              </div>
              {!canVerify && (
                <span className="text-xs bg-amber-50 border border-amber-200 text-amber-800 px-3 py-1 rounded">
                  Current role ({activeUser?.role}) is read-only. Switch to INDEPENDENT_VERIFIER to approve.
                </span>
              )}
            </div>

            {pendingVerificationItems.length === 0 ? (
              <div className="py-12 text-center text-sm text-slate-400">
                All lifecycle events have been reviewed.
              </div>
            ) : (
              <div className="space-y-3">
                {pendingVerificationItems.map(({ record, event }) => (
                  <div key={event.id} className="border border-slate-200 rounded-md p-3.5 text-xs flex flex-col md:flex-row md:items-center md:justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-bold text-emerald-900">{record.tracking_id}</span>
                        <span className="font-semibold text-slate-800">
                          {event.event_type} ({event.quantity_kg} kg {record.material_type})
                        </span>
                        <span className={`px-2 py-0.5 rounded ${VERIF_BADGE[event.verification_status] || ""}`}>
                          {event.verification_status}
                        </span>
                      </div>
                      <div className="text-slate-500">
                        {orgName(event.organization_id)} • {new Date(event.event_timestamp).toLocaleString()}
                      </div>
                      {event.evidence_reference && (
                        <div className="text-blue-600">Evidence: {event.evidence_reference}</div>
                      )}
                    </div>

                    {canVerify && (
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          placeholder="Review notes..."
                          value={reviewNotes}
                          onChange={(e) => setReviewNotes(e.target.value)}
                          className="border rounded px-2 py-1 text-xs w-44"
                        />
                        <button
                          onClick={() => handleVerify(event.id, "VERIFIED", record.id)}
                          className="bg-emerald-600 text-white px-3 py-1 rounded hover:bg-emerald-500 font-medium"
                        >
                          Verify
                        </button>
                        <button
                          onClick={() => handleVerify(event.id, "REJECTED", record.id)}
                          className="bg-rose-600 text-white px-3 py-1 rounded hover:bg-rose-500 font-medium"
                        >
                          Reject
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {/* TAB 5: ANALYTICS */}
        {activeTab === "analytics" && summary && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <section className="bg-white rounded-lg border border-slate-200 shadow-sm p-4 space-y-3">
              <h2 className="font-semibold text-slate-800 text-sm">Material Breakdown (kg)</h2>
              <div className="space-y-2.5">
                {Object.entries(summary.by_material).map(([mat, kg]) => {
                  const pct = summary.total_reported_kg > 0 ? Math.round((kg / summary.total_reported_kg) * 100) : 0;
                  return (
                    <div key={mat} className="space-y-1 text-xs">
                      <div className="flex justify-between">
                        <span className="font-medium text-slate-700">{mat}</span>
                        <span className="text-slate-600">{kg} kg ({pct}%)</span>
                      </div>
                      <div className="w-full bg-slate-100 h-2 rounded-full overflow-hidden">
                        <div className="bg-emerald-600 h-2 rounded-full" style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            <section className="bg-white rounded-lg border border-slate-200 shadow-sm p-4 space-y-3">
              <h2 className="font-semibold text-slate-800 text-sm">Recovery &amp; Reconciliation Integrity</h2>
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="bg-emerald-50 border border-emerald-200 rounded p-3">
                  <div className="text-emerald-800 font-medium">Material Recovery Rate</div>
                  <div className="text-2xl font-bold text-emerald-950 mt-1">{summary.material_recovery_rate_pct}%</div>
                  <div className="text-[11px] text-emerald-700">Verified recycled / processed</div>
                </div>
                <div className="bg-rose-50 border border-rose-200 rounded p-3">
                  <div className="text-rose-800 font-medium">Reconciliation Failures</div>
                  <div className="text-2xl font-bold text-rose-950 mt-1">{summary.reconciliation_failures}</div>
                  <div className="text-[11px] text-rose-700">Flagged mass-balance discrepancies</div>
                </div>
              </div>
              <div className="text-xs text-slate-600 pt-2">
                <strong>Anti-double-counting guarantee:</strong> Each batch contributes at most once per lifecycle stage, and collected plastic is never counted as verified recycled until an Independent Verifier approves the final recovery event.
              </div>
            </section>
          </div>
        )}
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
