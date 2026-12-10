"use client";

import React, { useEffect, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { Hotspot, Organization } from "@/lib/api";

interface LifecycleMapProps {
  hotspots: Hotspot[];
  organizations: Organization[];
  onSelectRecord: (id: string) => void;
}

export default function LifecycleMap({
  hotspots,
  organizations,
  onSelectRecord,
}: LifecycleMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);

  useEffect(() => {
    if (!containerRef.current) return;

    if (!mapRef.current) {
      mapRef.current = L.map(containerRef.current).setView([19.1, 72.92], 11);
      L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        attribution: "&copy; OpenStreetMap contributors",
      }).addTo(mapRef.current);
    }

    const map = mapRef.current;
    // Clear existing circleMarkers / markers
    map.eachLayer((layer) => {
      if (layer instanceof L.CircleMarker || layer instanceof L.Marker) {
        map.removeLayer(layer);
      }
    });

    // Plot organizations (facilities, collectors, generators)
    organizations.forEach((org) => {
      const color =
        org.organization_type === "RECYCLER"
          ? "#059669"
          : org.organization_type === "TRANSPORTER"
          ? "#d97706"
          : "#0284c7";

      L.circleMarker([org.latitude, org.longitude], {
        radius: 7,
        color,
        fillColor: color,
        fillOpacity: 0.85,
        weight: 2,
      })
        .bindPopup(
          `<div style="font-size:12px;">
            <strong>${org.name}</strong><br/>
            <span>Type: ${org.organization_type}</span><br/>
            <span>${org.address || ""}</span>
          </div>`
        )
        .addTo(map);
    });

    // Plot collection hotspots
    hotspots.forEach((h) => {
      const radius = Math.min(24, Math.max(9, Math.sqrt(h.total_reported_kg) * 1.1));
      const marker = L.circleMarker([h.latitude, h.longitude], {
        radius,
        color: "#064e3b",
        fillColor: "#10b981",
        fillOpacity: 0.45,
        weight: 2,
      }).addTo(map);

      const recordsHtml = h.records
        .map(
          (r) =>
            `<div style="margin-top:4px;padding-top:4px;border-top:1px solid #e2e8f0;">
              <strong>${r.tracking_id}</strong> (${r.material_type}) — ${r.reported_weight_kg} kg
              <span style="color:#047857;font-weight:600;">[${r.status}]</span>
            </div>`
        )
        .join("");

      marker.bindPopup(
        `<div style="font-size:12px;min-width:190px;">
          <strong>Collection Hotspot</strong><br/>
          <span>Total: ${h.total_reported_kg} kg (${h.record_count} batches)</span><br/>
          <span>Materials: ${h.materials.join(", ")}</span>
          ${recordsHtml}
        </div>`
      );

      marker.on("click", () => {
        if (h.records.length > 0) {
          onSelectRecord(h.records[0].id);
        }
      });
    });

    return () => {};
  }, [hotspots, organizations, onSelectRecord]);

  return (
    <div
      ref={containerRef}
      className="w-full h-72 rounded-lg border border-slate-200 z-0"
      aria-label="Interactive Geographic Tracking Map"
    />
  );
}
