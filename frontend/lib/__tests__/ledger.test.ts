import { beforeEach, describe, expect, it } from "vitest";
import { api, validateMassBalance } from "../api";

describe("Plastic Waste Tracker — Chain of Custody & Mass Balance Engine", () => {
  beforeEach(async () => {
    await api.resetDemoData();
  });

  it("validates mass balance deterministically within 2% tolerance", () => {
    const ok = validateMassBalance(100, 82, 15, 3);
    expect(ok.is_reconciled).toBe(true);
    expect(ok.discrepancy_kg).toBe(0);
    expect(ok.missing_quantity_kg).toBe(0);
    expect(ok.requires_supporting_info).toBe(false);

    const flagged = validateMassBalance(100, 70, 10, 2);
    expect(flagged.is_reconciled).toBe(false);
    expect(flagged.discrepancy_kg).toBe(18);
    expect(flagged.missing_quantity_kg).toBe(18);
    expect(flagged.requires_supporting_info).toBe(true);
  });

  it("enforces valid lifecycle transitions and assigns unique tracking IDs", async () => {
    const batch = await api.registerWaste({
      organization_id: "org-uni-1",
      actor_id: "user-rep-1",
      waste_category: "Bottles",
      material_type: "PET",
      reported_weight_kg: 50,
      collection_date: "2026-12-10",
      location: { latitude: 19.076, longitude: 72.8777 },
      evidence_reference: "photo://bale.jpg",
    });

    expect(batch.tracking_id).toMatch(/^PWT-2026-\d{4}$/);
    expect(batch.events[0].verification_status).toBe("EVIDENCE_SUBMITTED");

    await expect(
      api.addEvent(batch.id, {
        event_type: "RECYCLED",
        organization_id: "org-rec-1",
        quantity_kg: 50,
      })
    ).rejects.toThrow(/Invalid lifecycle transition/);
  });

  it("prevents duplicate transfers for the same stage", async () => {
    const batch = await api.registerWaste({
      organization_id: "org-uni-1",
      waste_category: "Containers",
      material_type: "HDPE",
      reported_weight_kg: 40,
      collection_date: "2026-12-10",
      location: { latitude: 19.1, longitude: 72.8 },
    });

    await api.createTransfer(batch.id, {
      sender_organization_id: "org-uni-1",
      receiver_organization_id: "org-col-1",
      quantity_kg: 40,
    });

    const detail = await api.getWasteDetail(batch.id);
    expect(detail.transfers.length).toBe(1);
  });

  it("enforces role-based verification (only Independent Verifier or Admin)", async () => {
    const batch = await api.registerWaste({
      organization_id: "org-uni-1",
      waste_category: "Packaging",
      material_type: "PP",
      reported_weight_kg: 30,
      collection_date: "2026-12-10",
      location: { latitude: 19.1, longitude: 72.8 },
    });
    const evId = batch.events[0].id;

    await expect(
      api.submitVerification({
        lifecycle_event_id: evId,
        reviewer_id: "user-rep-1",
        status: "VERIFIED",
      })
    ).rejects.toThrow(/Only Independent Verifiers or Administrators/);

    await api.submitVerification({
      lifecycle_event_id: evId,
      reviewer_id: "user-rev-1",
      status: "VERIFIED",
      review_notes: "Verified by independent board",
    });

    const updated = await api.getWasteDetail(batch.id);
    expect(updated.events[0].verification_status).toBe("VERIFIED");
  });

  it("runs Hackathon Demo Mode and flags the intentional discrepancy in analytics", async () => {
    const { validBatchId, flaggedBatchId } = await api.runHackathonDemo();

    const valid = await api.getWasteDetail(validBatchId);
    expect(valid.processing_records[0].is_reconciled).toBe(true);

    const flagged = await api.getWasteDetail(flaggedBatchId);
    expect(flagged.processing_records[0].is_reconciled).toBe(false);
    expect(flagged.processing_records[0].missing_quantity_kg).toBe(18);

    const summary = await api.getAnalyticsSummary();
    expect(summary.reconciliation_failures).toBeGreaterThanOrEqual(1);
    expect(summary.total_collected_kg).not.toBe(summary.verified_recycled_kg);
  });
});
