export type UserRole =
  | "REPORTER"
  | "COLLECTOR"
  | "TRANSPORTER"
  | "RECYCLING_FACILITY"
  | "INDEPENDENT_VERIFIER"
  | "ADMINISTRATOR";

export type LifecycleStatus =
  | "REPORTED"
  | "COLLECTED"
  | "TRANSFERRED"
  | "RECEIVED_AT_FACILITY"
  | "PROCESSED"
  | "RECYCLED"
  | "RESIDUAL_RECORDED";

export type VerificationStatus =
  | "REPORTED"
  | "EVIDENCE_SUBMITTED"
  | "UNDER_REVIEW"
  | "VERIFIED"
  | "REJECTED";

export interface Organization {
  id: string;
  name: string;
  organization_type: "GENERATOR" | "COLLECTOR" | "TRANSPORTER" | "RECYCLER" | "REVIEW_BODY";
  address?: string;
  latitude: number;
  longitude: number;
  verification_status: string;
}

export interface User {
  id: string;
  organization_id: string;
  name: string;
  email: string;
  role: UserRole;
}

export interface LifecycleEvent {
  id: string;
  waste_record_id: string;
  event_type: LifecycleStatus;
  previous_status: LifecycleStatus | null;
  new_status: LifecycleStatus;
  organization_id: string;
  actor_id?: string;
  quantity_kg: number;
  unit: "kg";
  event_timestamp: string;
  evidence_reference?: string;
  notes?: string;
  verification_status: VerificationStatus;
  reviewer_id?: string;
  reviewed_at?: string;
  rejection_reason?: string;
}

export interface Transfer {
  id: string;
  waste_record_id: string;
  previous_event_id: string;
  sender_organization_id: string;
  receiver_organization_id: string;
  quantity_kg: number;
  transfer_status: "COMPLETED";
  created_at: string;
}

export interface ProcessingRecord {
  id: string;
  waste_record_id: string;
  processing_event_id: string;
  facility_id: string;
  input_weight_kg: number;
  recovered_weight_kg: number;
  residual_weight_kg: number;
  process_loss_kg: number;
  discrepancy_kg: number;
  missing_quantity_kg: number;
  is_reconciled: boolean;
  requires_supporting_info: boolean;
  processing_date: string;
}

export interface WasteRecord {
  id: string;
  tracking_id: string;
  organization_id: string;
  waste_category: string;
  material_type: string;
  reported_weight_kg: number;
  latitude: number;
  longitude: number;
  collection_date: string;
  status: LifecycleStatus;
  is_sample?: boolean;
  created_at: string;
}

export interface WasteRecordDetail extends WasteRecord {
  events: LifecycleEvent[];
  transfers: Transfer[];
  processing_records: ProcessingRecord[];
}

export interface AnalyticsSummary {
  total_records: number;
  total_reported_kg: number;
  total_collected_kg: number;
  total_transferred_kg: number;
  total_processed_kg: number;
  verified_recycled_kg: number;
  unverified_kg: number;
  total_residuals_kg: number;
  reconciliation_failures: number;
  material_recovery_rate_pct: number;
  by_material: Record<string, number>;
  by_status: Record<string, number>;
}

export interface Hotspot {
  latitude: number;
  longitude: number;
  record_count: number;
  total_reported_kg: number;
  materials: string[];
  records: { id: string; tracking_id: string; material_type: string; status: LifecycleStatus; reported_weight_kg: number }[];
}

export interface AuditLog {
  id: string;
  actor_id?: string;
  entity_type: string;
  entity_id: string;
  action: string;
  details?: string;
  timestamp: string;
}

interface LedgerStore {
  organizations: Organization[];
  users: User[];
  waste_records: WasteRecordDetail[];
  audit_logs: AuditLog[];
  sequence: number;
}

const STORAGE_KEY = "pwt_ledger_v2";
export const RECONCILIATION_TOLERANCE_RATIO = 0.02;

export const ALLOWED_TRANSITIONS: Record<LifecycleStatus, LifecycleStatus[]> = {
  REPORTED: ["COLLECTED", "TRANSFERRED"],
  COLLECTED: ["TRANSFERRED", "RECEIVED_AT_FACILITY", "PROCESSED"],
  TRANSFERRED: ["TRANSFERRED", "RECEIVED_AT_FACILITY", "PROCESSED"],
  RECEIVED_AT_FACILITY: ["PROCESSED"],
  PROCESSED: ["RECYCLED", "RESIDUAL_RECORDED"],
  RECYCLED: ["RESIDUAL_RECORDED"],
  RESIDUAL_RECORDED: [],
};

function uuid(): string {
  if (typeof crypto !== "undefined" && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return "id-" + Math.random().toString(36).slice(2, 11) + Date.now().toString(36);
}

function nowIso(): string {
  return new Date().toISOString();
}

function initialVerifStatus(evidence?: string): VerificationStatus {
  return evidence && evidence.trim().length > 0 ? "EVIDENCE_SUBMITTED" : "REPORTED";
}

export function validateMassBalance(
  inputKg: number,
  recoveredKg: number,
  residualKg: number,
  processLossKg: number,
  toleranceRatio = RECONCILIATION_TOLERANCE_RATIO
) {
  const totalOut = recoveredKg + residualKg + processLossKg;
  const discrepancy = Math.round((inputKg - totalOut) * 10000) / 10000;
  const missing = discrepancy > 0 ? discrepancy : 0;
  const isReconciled = Math.abs(discrepancy) <= inputKg * toleranceRatio;
  return {
    discrepancy_kg: discrepancy,
    missing_quantity_kg: missing,
    is_reconciled: isReconciled,
    requires_supporting_info: !isReconciled,
  };
}

function createSeedStore(): LedgerStore {
  const organizations: Organization[] = [
    {
      id: "org-uni-1",
      name: "Greenfield University",
      organization_type: "GENERATOR",
      address: "120 Campus Way, Mumbai",
      latitude: 19.076,
      longitude: 72.8777,
      verification_status: "VERIFIED",
    },
    {
      id: "org-col-1",
      name: "Metro Clean Collectors",
      organization_type: "COLLECTOR",
      address: "45 Harbor Rd, Mumbai",
      latitude: 19.1136,
      longitude: 72.8697,
      verification_status: "VERIFIED",
    },
    {
      id: "org-trn-1",
      name: "EcoFreight Logistics",
      organization_type: "TRANSPORTER",
      address: "88 Industrial Estate, Navi Mumbai",
      latitude: 19.033,
      longitude: 73.0297,
      verification_status: "VERIFIED",
    },
    {
      id: "org-rec-1",
      name: "CircularPoly Recycling Facility",
      organization_type: "RECYCLER",
      address: "14 Eco Park, Thane",
      latitude: 19.2183,
      longitude: 72.9781,
      verification_status: "VERIFIED",
    },
    {
      id: "org-rev-1",
      name: "Independent Environmental Audit Board",
      organization_type: "REVIEW_BODY",
      address: "1 Civic Center, Mumbai",
      latitude: 19.0176,
      longitude: 72.8562,
      verification_status: "VERIFIED",
    },
  ];

  const users: User[] = [
    { id: "user-rep-1", organization_id: "org-uni-1", name: "Asha Nair", email: "asha@greenfield.edu", role: "REPORTER" },
    { id: "user-col-1", organization_id: "org-col-1", name: "Rohan Mehta", email: "rohan@metroclean.org", role: "COLLECTOR" },
    { id: "user-trn-1", organization_id: "org-trn-1", name: "Karan Verma", email: "karan@ecofreight.io", role: "TRANSPORTER" },
    { id: "user-op-1", organization_id: "org-rec-1", name: "Vikram Joshi", email: "vikram@circularpoly.io", role: "RECYCLING_FACILITY" },
    { id: "user-rev-1", organization_id: "org-rev-1", name: "Dr. Meera Kulkarni", email: "meera@auditboard.org", role: "INDEPENDENT_VERIFIER" },
    { id: "user-adm-1", organization_id: "org-rev-1", name: "System Admin", email: "admin@wastetracker.org", role: "ADMINISTRATOR" },
  ];

  const t1 = new Date(Date.now() - 5 * 86400000).toISOString();
  const t2 = new Date(Date.now() - 2 * 86400000).toISOString();
  const t3 = nowIso();

  const w1Id = "waste-pet-001";
  const w2Id = "waste-hdpe-002";

  const waste_records: WasteRecordDetail[] = [
    {
      id: w1Id,
      tracking_id: "PWT-2026-0001",
      organization_id: "org-uni-1",
      waste_category: "Campus Beverage Bottles (Sample)",
      material_type: "PET",
      reported_weight_kg: 120.0,
      latitude: 19.076,
      longitude: 72.8777,
      collection_date: t1.slice(0, 10),
      status: "RECYCLED",
      is_sample: true,
      created_at: t1,
      events: [
        {
          id: "ev-1-1",
          waste_record_id: w1Id,
          event_type: "REPORTED",
          previous_status: null,
          new_status: "REPORTED",
          organization_id: "org-uni-1",
          actor_id: "user-rep-1",
          quantity_kg: 120.0,
          unit: "kg",
          event_timestamp: t1,
          evidence_reference: "photo://campus_bale_001.jpg",
          notes: "Sample batch registration",
          verification_status: "EVIDENCE_SUBMITTED",
        },
        {
          id: "ev-1-2",
          waste_record_id: w1Id,
          event_type: "COLLECTED",
          previous_status: "REPORTED",
          new_status: "COLLECTED",
          organization_id: "org-col-1",
          actor_id: "user-col-1",
          quantity_kg: 118.5,
          unit: "kg",
          event_timestamp: t1,
          evidence_reference: "weighbridge://slip_882.pdf",
          verification_status: "EVIDENCE_SUBMITTED",
        },
        {
          id: "ev-1-3",
          waste_record_id: w1Id,
          event_type: "TRANSFERRED",
          previous_status: "COLLECTED",
          new_status: "TRANSFERRED",
          organization_id: "org-rec-1",
          actor_id: "user-trn-1",
          quantity_kg: 118.5,
          unit: "kg",
          event_timestamp: t2,
          evidence_reference: "manifest://tr_401.pdf",
          notes: "Transferred from Metro Clean Collectors to CircularPoly Recycling Facility",
          verification_status: "EVIDENCE_SUBMITTED",
        },
        {
          id: "ev-1-4",
          waste_record_id: w1Id,
          event_type: "PROCESSED",
          previous_status: "TRANSFERRED",
          new_status: "PROCESSED",
          organization_id: "org-rec-1",
          actor_id: "user-op-1",
          quantity_kg: 118.5,
          unit: "kg",
          event_timestamp: t2,
          evidence_reference: "batch://cp_901_output.pdf",
          notes: "Processed 118.5 kg -> Recovered 104 kg, Residual 12.5 kg, Loss 2 kg (Reconciled)",
          verification_status: "EVIDENCE_SUBMITTED",
        },
        {
          id: "ev-1-5",
          waste_record_id: w1Id,
          event_type: "RECYCLED",
          previous_status: "PROCESSED",
          new_status: "RECYCLED",
          organization_id: "org-rec-1",
          actor_id: "user-op-1",
          quantity_kg: 104.0,
          unit: "kg",
          event_timestamp: t2,
          evidence_reference: "cert://recycled_pellet_901.pdf",
          verification_status: "VERIFIED",
          reviewer_id: "user-rev-1",
          reviewed_at: t2,
        },
      ],
      transfers: [
        {
          id: "tr-1-1",
          waste_record_id: w1Id,
          previous_event_id: "ev-1-2",
          sender_organization_id: "org-col-1",
          receiver_organization_id: "org-rec-1",
          quantity_kg: 118.5,
          transfer_status: "COMPLETED",
          created_at: t2,
        },
      ],
      processing_records: [
        {
          id: "pr-1-1",
          waste_record_id: w1Id,
          processing_event_id: "ev-1-4",
          facility_id: "org-rec-1",
          input_weight_kg: 118.5,
          recovered_weight_kg: 104.0,
          residual_weight_kg: 12.5,
          process_loss_kg: 2.0,
          discrepancy_kg: 0.0,
          missing_quantity_kg: 0.0,
          is_reconciled: true,
          requires_supporting_info: false,
          processing_date: t2.slice(0, 10),
        },
      ],
    },
    {
      id: w2Id,
      tracking_id: "PWT-2026-0002",
      organization_id: "org-uni-1",
      waste_category: "Lab & Cafeteria Containers (Sample)",
      material_type: "HDPE",
      reported_weight_kg: 65.0,
      latitude: 19.1136,
      longitude: 72.8697,
      collection_date: t3.slice(0, 10),
      status: "COLLECTED",
      is_sample: true,
      created_at: t3,
      events: [
        {
          id: "ev-2-1",
          waste_record_id: w2Id,
          event_type: "REPORTED",
          previous_status: null,
          new_status: "REPORTED",
          organization_id: "org-uni-1",
          actor_id: "user-rep-1",
          quantity_kg: 65.0,
          unit: "kg",
          event_timestamp: t3,
          evidence_reference: "photo://hdpe_crates_02.jpg",
          notes: "Sample batch registration",
          verification_status: "EVIDENCE_SUBMITTED",
        },
        {
          id: "ev-2-2",
          waste_record_id: w2Id,
          event_type: "COLLECTED",
          previous_status: "REPORTED",
          new_status: "COLLECTED",
          organization_id: "org-col-1",
          actor_id: "user-col-1",
          quantity_kg: 64.0,
          unit: "kg",
          event_timestamp: t3,
          verification_status: "REPORTED",
        },
      ],
      transfers: [],
      processing_records: [],
    },
  ];

  const audit_logs: AuditLog[] = [
    {
      id: "aud-1",
      actor_id: "user-rep-1",
      entity_type: "waste_record",
      entity_id: w1Id,
      action: "REGISTERED",
      details: "Registered PWT-2026-0001 (120 kg PET)",
      timestamp: t1,
    },
    {
      id: "aud-2",
      actor_id: "user-rev-1",
      entity_type: "waste_record",
      entity_id: w1Id,
      action: "VERIFICATION_VERIFIED",
      details: "Event RECYCLED (ev-1-5) marked VERIFIED by Dr. Meera Kulkarni",
      timestamp: t2,
    },
  ];

  return { organizations, users, waste_records, audit_logs, sequence: 3 };
}

let memoryFallbackStore: LedgerStore | null = null;

function loadStore(): LedgerStore {
  if (typeof window === "undefined" || typeof window.localStorage === "undefined") {
    if (!memoryFallbackStore) memoryFallbackStore = createSeedStore();
    return memoryFallbackStore;
  }
  const raw = window.localStorage.getItem(STORAGE_KEY);
  if (!raw) {
    const seeded = createSeedStore();
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(seeded));
    return seeded;
  }
  try {
    return JSON.parse(raw) as LedgerStore;
  } catch {
    const seeded = createSeedStore();
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(seeded));
    return seeded;
  }
}

function saveStore(store: LedgerStore): void {
  if (typeof window === "undefined" || typeof window.localStorage === "undefined") {
    memoryFallbackStore = store;
    return;
  }
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
}

export const api = {
  resetDemoData: async (): Promise<void> => {
    const seeded = createSeedStore();
    saveStore(seeded);
  },

  getOrganizations: async (): Promise<Organization[]> => loadStore().organizations,

  getUsers: async (): Promise<User[]> => loadStore().users,

  getWasteRecords: async (status?: string, material?: string): Promise<WasteRecord[]> => {
    let list = [...loadStore().waste_records];
    if (status) list = list.filter((r) => r.status === status);
    if (material) list = list.filter((r) => r.material_type === material);
    return list.sort((a, b) => b.created_at.localeCompare(a.created_at));
  },

  getWasteDetail: async (id: string): Promise<WasteRecordDetail> => {
    const rec = loadStore().waste_records.find((r) => r.id === id);
    if (!rec) throw new Error("Waste record not found.");
    return rec;
  },

  registerWaste: async (body: {
    organization_id: string;
    actor_id?: string;
    waste_category: string;
    material_type: string;
    reported_weight_kg: number;
    collection_date: string;
    location: { latitude: number; longitude: number };
    evidence_reference?: string;
  }): Promise<WasteRecordDetail> => {
    if (body.reported_weight_kg <= 0) throw new Error("Weight must be greater than 0.");
    const store = loadStore();
    const id = uuid();
    const ts = nowIso();
    const seq = store.sequence++;
    const tracking_id = `PWT-2026-${String(seq).padStart(4, "0")}`;

    const record: WasteRecordDetail = {
      id,
      tracking_id,
      organization_id: body.organization_id,
      waste_category: body.waste_category,
      material_type: body.material_type,
      reported_weight_kg: body.reported_weight_kg,
      latitude: body.location.latitude,
      longitude: body.location.longitude,
      collection_date: body.collection_date,
      status: "REPORTED",
      created_at: ts,
      events: [
        {
          id: uuid(),
          waste_record_id: id,
          event_type: "REPORTED",
          previous_status: null,
          new_status: "REPORTED",
          organization_id: body.organization_id,
          actor_id: body.actor_id,
          quantity_kg: body.reported_weight_kg,
          unit: "kg",
          event_timestamp: ts,
          evidence_reference: body.evidence_reference,
          notes: "Initial waste batch registration",
          verification_status: initialVerifStatus(body.evidence_reference),
        },
      ],
      transfers: [],
      processing_records: [],
    };
    store.waste_records.unshift(record);
    store.audit_logs.unshift({
      id: uuid(),
      actor_id: body.actor_id,
      entity_type: "waste_record",
      entity_id: id,
      action: "REGISTERED",
      details: `Registered ${tracking_id} (${body.reported_weight_kg} kg ${body.material_type})`,
      timestamp: ts,
    });
    saveStore(store);
    return record;
  },

  addEvent: async (
    wasteId: string,
    body: {
      event_type: LifecycleStatus;
      organization_id: string;
      actor_id?: string;
      quantity_kg: number;
      evidence_reference?: string;
      notes?: string;
    }
  ): Promise<LifecycleEvent> => {
    const store = loadStore();
    const record = store.waste_records.find((r) => r.id === wasteId);
    if (!record) throw new Error("Waste record not found.");
    const allowed = ALLOWED_TRANSITIONS[record.status] || [];
    if (!allowed.includes(body.event_type)) {
      throw new Error(`Invalid lifecycle transition from ${record.status} to ${body.event_type}.`);
    }
    const org = store.organizations.find((o) => o.id === body.organization_id);
    const ts = nowIso();
    const ev: LifecycleEvent = {
      id: uuid(),
      waste_record_id: wasteId,
      event_type: body.event_type,
      previous_status: record.status,
      new_status: body.event_type,
      organization_id: body.organization_id,
      actor_id: body.actor_id,
      quantity_kg: body.quantity_kg,
      unit: "kg",
      event_timestamp: ts,
      evidence_reference: body.evidence_reference,
      notes: body.notes,
      verification_status: initialVerifStatus(body.evidence_reference),
    };
    record.events.push(ev);
    record.status = body.event_type;
    store.audit_logs.unshift({
      id: uuid(),
      actor_id: body.actor_id,
      entity_type: "waste_record",
      entity_id: wasteId,
      action: `EVENT_${body.event_type}`,
      details: `${record.tracking_id}: ${ev.previous_status} -> ${ev.new_status} (${body.quantity_kg} kg by ${org?.name || body.organization_id})`,
      timestamp: ts,
    });
    saveStore(store);
    return ev;
  },

  createTransfer: async (
    wasteId: string,
    body: {
      sender_organization_id: string;
      receiver_organization_id: string;
      actor_id?: string;
      quantity_kg: number;
      evidence_reference?: string;
    }
  ): Promise<Transfer> => {
    if (body.sender_organization_id === body.receiver_organization_id) {
      throw new Error("Sender and receiver organizations must be different.");
    }
    const store = loadStore();
    const record = store.waste_records.find((r) => r.id === wasteId);
    if (!record) throw new Error("Waste record not found.");
    if (!(ALLOWED_TRANSITIONS[record.status] || []).includes("TRANSFERRED")) {
      throw new Error(`Cannot record transfer when waste record is in status ${record.status}.`);
    }
    const prevEvent = record.events[record.events.length - 1];
    if (!prevEvent) throw new Error("Transfer must reference a previous recorded lifecycle stage.");

    const duplicate = record.transfers.find(
      (t) =>
        t.previous_event_id === prevEvent.id &&
        t.sender_organization_id === body.sender_organization_id &&
        t.receiver_organization_id === body.receiver_organization_id &&
        t.quantity_kg === body.quantity_kg
    );
    if (duplicate) {
      throw new Error("Duplicate transfer detected for the same stage, sender, receiver, and quantity.");
    }
    if (body.quantity_kg > record.reported_weight_kg * 1.05) {
      throw new Error(`Transfer quantity (${body.quantity_kg} kg) exceeds reported weight (${record.reported_weight_kg} kg).`);
    }

    const sender = store.organizations.find((o) => o.id === body.sender_organization_id);
    const receiver = store.organizations.find((o) => o.id === body.receiver_organization_id);
    const ts = nowIso();
    const transfer: Transfer = {
      id: uuid(),
      waste_record_id: wasteId,
      previous_event_id: prevEvent.id,
      sender_organization_id: body.sender_organization_id,
      receiver_organization_id: body.receiver_organization_id,
      quantity_kg: body.quantity_kg,
      transfer_status: "COMPLETED",
      created_at: ts,
    };
    record.transfers.push(transfer);
    record.events.push({
      id: uuid(),
      waste_record_id: wasteId,
      event_type: "TRANSFERRED",
      previous_status: record.status,
      new_status: "TRANSFERRED",
      organization_id: body.receiver_organization_id,
      actor_id: body.actor_id,
      quantity_kg: body.quantity_kg,
      unit: "kg",
      event_timestamp: ts,
      evidence_reference: body.evidence_reference,
      notes: `Transferred from ${sender?.name || body.sender_organization_id} to ${receiver?.name || body.receiver_organization_id}`,
      verification_status: initialVerifStatus(body.evidence_reference),
    });
    record.status = "TRANSFERRED";
    store.audit_logs.unshift({
      id: uuid(),
      actor_id: body.actor_id,
      entity_type: "waste_record",
      entity_id: wasteId,
      action: "TRANSFERRED",
      details: `${record.tracking_id}: Transferred ${body.quantity_kg} kg from ${sender?.name} to ${receiver?.name}`,
      timestamp: ts,
    });
    saveStore(store);
    return transfer;
  },

  recordProcessing: async (
    wasteId: string,
    body: {
      facility_id: string;
      actor_id?: string;
      input_weight_kg: number;
      recovered_weight_kg: number;
      residual_weight_kg: number;
      process_loss_kg: number;
      evidence_reference?: string;
    }
  ): Promise<ProcessingRecord> => {
    const store = loadStore();
    const record = store.waste_records.find((r) => r.id === wasteId);
    if (!record) throw new Error("Waste record not found.");
    if (!(ALLOWED_TRANSITIONS[record.status] || []).includes("PROCESSED")) {
      throw new Error(`Cannot record processing when waste record is in status ${record.status}.`);
    }
    const facility = store.organizations.find((o) => o.id === body.facility_id);
    const mb = validateMassBalance(
      body.input_weight_kg,
      body.recovered_weight_kg,
      body.residual_weight_kg,
      body.process_loss_kg
    );
    const ts = nowIso();
    const procEventId = uuid();

    const proc: ProcessingRecord = {
      id: uuid(),
      waste_record_id: wasteId,
      processing_event_id: procEventId,
      facility_id: body.facility_id,
      input_weight_kg: body.input_weight_kg,
      recovered_weight_kg: body.recovered_weight_kg,
      residual_weight_kg: body.residual_weight_kg,
      process_loss_kg: body.process_loss_kg,
      discrepancy_kg: mb.discrepancy_kg,
      missing_quantity_kg: mb.missing_quantity_kg,
      is_reconciled: mb.is_reconciled,
      requires_supporting_info: mb.requires_supporting_info,
      processing_date: ts.slice(0, 10),
    };
    record.processing_records.push(proc);
    record.events.push({
      id: procEventId,
      waste_record_id: wasteId,
      event_type: "PROCESSED",
      previous_status: record.status,
      new_status: "PROCESSED",
      organization_id: body.facility_id,
      actor_id: body.actor_id,
      quantity_kg: body.input_weight_kg,
      unit: "kg",
      event_timestamp: ts,
      evidence_reference: body.evidence_reference,
      notes: `Processed ${body.input_weight_kg} kg -> Recovered ${body.recovered_weight_kg} kg, Residual ${body.residual_weight_kg} kg, Loss ${body.process_loss_kg} kg (${
        mb.is_reconciled ? "Reconciled" : `FLAGGED discrepancy: ${mb.discrepancy_kg} kg`
      })`,
      verification_status: initialVerifStatus(body.evidence_reference),
    });
    record.status = "PROCESSED";
    store.audit_logs.unshift({
      id: uuid(),
      actor_id: body.actor_id,
      entity_type: "waste_record",
      entity_id: wasteId,
      action: mb.is_reconciled ? "PROCESSED_RECONCILED" : "PROCESSED_DISCREPANCY_FLAGGED",
      details: `${record.tracking_id} at ${facility?.name || body.facility_id}: input=${body.input_weight_kg}kg, recovered=${body.recovered_weight_kg}kg, discrepancy=${mb.discrepancy_kg}kg`,
      timestamp: ts,
    });
    saveStore(store);
    return proc;
  },

  submitVerification: async (body: {
    lifecycle_event_id: string;
    reviewer_id: string;
    status: "UNDER_REVIEW" | "VERIFIED" | "REJECTED";
    review_notes?: string;
  }): Promise<void> => {
    const store = loadStore();
    const reviewer = store.users.find((u) => u.id === body.reviewer_id);
    if (!reviewer) throw new Error("Reviewer user not found.");
    if (reviewer.role !== "INDEPENDENT_VERIFIER" && reviewer.role !== "ADMINISTRATOR") {
      throw new Error("Only Independent Verifiers or Administrators can approve or reject verification.");
    }
    let targetRecord: WasteRecordDetail | undefined;
    let targetEvent: LifecycleEvent | undefined;
    for (const r of store.waste_records) {
      const ev = r.events.find((e) => e.id === body.lifecycle_event_id);
      if (ev) {
        targetRecord = r;
        targetEvent = ev;
        break;
      }
    }
    if (!targetRecord || !targetEvent) throw new Error("Lifecycle event not found.");

    const ts = nowIso();
    targetEvent.verification_status = body.status;
    targetEvent.reviewer_id = reviewer.id;
    targetEvent.reviewed_at = ts;
    if (body.status === "REJECTED") {
      targetEvent.rejection_reason = body.review_notes || "Rejected by verifier";
    }
    if (body.review_notes) {
      targetEvent.notes = targetEvent.notes
        ? `${targetEvent.notes} | Review: ${body.review_notes}`
        : `Review: ${body.review_notes}`;
    }
    store.audit_logs.unshift({
      id: uuid(),
      actor_id: reviewer.id,
      entity_type: "waste_record",
      entity_id: targetRecord.id,
      action: `VERIFICATION_${body.status}`,
      details: `${targetRecord.tracking_id} event ${targetEvent.event_type} marked ${body.status} by ${reviewer.name}`,
      timestamp: ts,
    });
    saveStore(store);
  },

  getAnalyticsSummary: async (): Promise<AnalyticsSummary> => {
    const records = loadStore().waste_records;
    let total_reported_kg = 0;
    let total_collected_kg = 0;
    let total_transferred_kg = 0;
    let total_processed_kg = 0;
    let verified_recycled_kg = 0;
    let unverified_kg = 0;
    let total_residuals_kg = 0;
    let reconciliation_failures = 0;
    const by_material: Record<string, number> = {};
    const by_status: Record<string, number> = {};

    for (const r of records) {
      total_reported_kg += r.reported_weight_kg;
      by_material[r.material_type] = Math.round(((by_material[r.material_type] || 0) + r.reported_weight_kg) * 100) / 100;
      by_status[r.status] = (by_status[r.status] || 0) + 1;

      const collected = r.events.filter((e) => e.event_type === "COLLECTED");
      if (collected.length) total_collected_kg += collected[collected.length - 1].quantity_kg;

      const transferred = r.events.filter((e) => e.event_type === "TRANSFERRED");
      if (transferred.length) total_transferred_kg += transferred[transferred.length - 1].quantity_kg;

      const processed = r.events.filter((e) => e.event_type === "PROCESSED");
      if (processed.length) total_processed_kg += processed[processed.length - 1].quantity_kg;

      for (const p of r.processing_records) {
        total_residuals_kg += p.residual_weight_kg;
        if (!p.is_reconciled) reconciliation_failures += 1;
      }

      const verifiedRecycled = r.events.filter((e) => e.event_type === "RECYCLED" && e.verification_status === "VERIFIED");
      if (verifiedRecycled.length) {
        verified_recycled_kg += verifiedRecycled[verifiedRecycled.length - 1].quantity_kg;
      } else {
        unverified_kg += r.reported_weight_kg;
      }
    }

    const material_recovery_rate_pct =
      total_processed_kg > 0 ? Math.round((verified_recycled_kg / total_processed_kg) * 1000) / 10 : 0;

    return {
      total_records: records.length,
      total_reported_kg: Math.round(total_reported_kg * 100) / 100,
      total_collected_kg: Math.round(total_collected_kg * 100) / 100,
      total_transferred_kg: Math.round(total_transferred_kg * 100) / 100,
      total_processed_kg: Math.round(total_processed_kg * 100) / 100,
      verified_recycled_kg: Math.round(verified_recycled_kg * 100) / 100,
      unverified_kg: Math.round(unverified_kg * 100) / 100,
      total_residuals_kg: Math.round(total_residuals_kg * 100) / 100,
      reconciliation_failures,
      material_recovery_rate_pct,
      by_material,
      by_status,
    };
  },

  getHotspots: async (): Promise<Hotspot[]> => {
    const records = loadStore().waste_records;
    const buckets = new Map<
      string,
      {
        latitude: number;
        longitude: number;
        record_count: number;
        total_reported_kg: number;
        materials: Set<string>;
        records: Hotspot["records"];
      }
    >();
    for (const r of records) {
      const lat = Math.round(r.latitude * 100) / 100;
      const lng = Math.round(r.longitude * 100) / 100;
      const key = `${lat},${lng}`;
      if (!buckets.has(key)) {
        buckets.set(key, {
          latitude: lat,
          longitude: lng,
          record_count: 0,
          total_reported_kg: 0,
          materials: new Set(),
          records: [],
        });
      }
      const b = buckets.get(key)!;
      b.record_count += 1;
      b.total_reported_kg += r.reported_weight_kg;
      b.materials.add(r.material_type);
      b.records.push({
        id: r.id,
        tracking_id: r.tracking_id,
        material_type: r.material_type,
        status: r.status,
        reported_weight_kg: r.reported_weight_kg,
      });
    }
    return Array.from(buckets.values()).map((b) => ({
      latitude: b.latitude,
      longitude: b.longitude,
      record_count: b.record_count,
      total_reported_kg: Math.round(b.total_reported_kg * 100) / 100,
      materials: Array.from(b.materials).sort(),
      records: b.records,
    }));
  },

  getAuditHistory: async (entityId: string): Promise<AuditLog[]> => {
    return loadStore().audit_logs.filter((a) => a.entity_id === entityId);
  },

  runHackathonDemo: async (): Promise<{ validBatchId: string; flaggedBatchId: string }> => {
    // 1. Register 100 kg PET batch -> Collect -> Transfer -> Process (valid mass balance: 82 + 15 + 3 = 100) -> Recycle -> Verify
    const valid = await api.registerWaste({
      organization_id: "org-uni-1",
      actor_id: "user-rep-1",
      waste_category: "Demo Batch A (Reconciled)",
      material_type: "PET",
      reported_weight_kg: 100,
      collection_date: nowIso().slice(0, 10),
      location: { latitude: 19.076, longitude: 72.8777 },
      evidence_reference: "photo://demo_batch_a.jpg",
    });
    await api.addEvent(valid.id, {
      event_type: "COLLECTED",
      organization_id: "org-col-1",
      actor_id: "user-col-1",
      quantity_kg: 100,
      evidence_reference: "weighbridge://demo_a.pdf",
    });
    await api.createTransfer(valid.id, {
      sender_organization_id: "org-col-1",
      receiver_organization_id: "org-rec-1",
      actor_id: "user-trn-1",
      quantity_kg: 100,
      evidence_reference: "manifest://demo_a.pdf",
    });
    await api.recordProcessing(valid.id, {
      facility_id: "org-rec-1",
      actor_id: "user-op-1",
      input_weight_kg: 100,
      recovered_weight_kg: 82,
      residual_weight_kg: 15,
      process_loss_kg: 3,
      evidence_reference: "batch://demo_a_proc.pdf",
    });
    const recEv = await api.addEvent(valid.id, {
      event_type: "RECYCLED",
      organization_id: "org-rec-1",
      actor_id: "user-op-1",
      quantity_kg: 82,
      evidence_reference: "cert://demo_a_pellet.pdf",
    });
    await api.submitVerification({
      lifecycle_event_id: recEv.id,
      reviewer_id: "user-rev-1",
      status: "VERIFIED",
      review_notes: "Mass balance 100 = 82 + 15 + 3 reconciled and verified.",
    });

    // 2. Register 100 kg HDPE batch -> Collect -> Transfer -> Process with intentional 18 kg discrepancy (70 + 10 + 2 = 82 != 100)
    const flagged = await api.registerWaste({
      organization_id: "org-uni-1",
      actor_id: "user-rep-1",
      waste_category: "Demo Batch B (Discrepancy Flagged)",
      material_type: "HDPE",
      reported_weight_kg: 100,
      collection_date: nowIso().slice(0, 10),
      location: { latitude: 19.2183, longitude: 72.9781 },
      evidence_reference: "photo://demo_batch_b.jpg",
    });
    await api.addEvent(flagged.id, {
      event_type: "COLLECTED",
      organization_id: "org-col-1",
      actor_id: "user-col-1",
      quantity_kg: 100,
    });
    await api.createTransfer(flagged.id, {
      sender_organization_id: "org-col-1",
      receiver_organization_id: "org-rec-1",
      actor_id: "user-trn-1",
      quantity_kg: 100,
    });
    await api.recordProcessing(flagged.id, {
      facility_id: "org-rec-1",
      actor_id: "user-op-1",
      input_weight_kg: 100,
      recovered_weight_kg: 70,
      residual_weight_kg: 10,
      process_loss_kg: 2,
    });

    return { validBatchId: valid.id, flaggedBatchId: flagged.id };
  },
};
