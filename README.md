# Plastic Waste Tracker

> **Don't just track plastic collected. Track where it goes.**

A **Next.js + React + Tailwind CSS** application with a browser `localStorage`-backed Plastic Lifecycle Ledger.

## Features Implemented
- **Waste Registration**: Records material type (`PET`, `HDPE`, `LDPE`, `PP`, `PS`, `PVC`, `OTHER`), weight, collection date, coordinates, organization, and evidence reference.
- **Lifecycle Events**: Enforces valid state transitions (`REPORTED` → `COLLECTED` → `TRANSFERRED` → `PROCESSED` → `RECYCLED` / `DISPOSED`).
- **Transfer Tracking**: Links every transfer to the previous recorded stage and prevents duplicate transfers.
- **Processing & Mass-Balance Reconciliation**: Reconciles `Input = Recovered + Residual + Process Loss` within a 2% tolerance and flags discrepancies outside tolerance.
- **Verification Workflow**: Only `REVIEWER` or `ADMIN` users can mark events `VERIFIED` or `REJECTED` (evidence alone sets `EVIDENCE_SUBMITTED`).
- **Environmental Analytics & Hotspots**: Separates collected quantities from verified recycled quantities without double-counting across stages.
- **Audit Trail**: Records every mutation with actor, action, details, and timestamp in `localStorage` (`pwt_ledger_v1`).

## Running Locally

```powershell
npm --prefix frontend run dev
```

Open `http://localhost:3000`.
