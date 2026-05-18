"use client";

import { useState, useEffect, useCallback } from "react";
import Link from "next/link";

interface Lead {
  id: number;
  name: string;
  phone: string;
  city: string;
  description: string;
  createdAt: string;
  service: { name: string };
}

interface Assignment {
  id: number;
  createdAt: string;
  lead: Lead;
}

interface Provider {
  id: number;
  name: string;
  monthlyQuota: number;
  leadsReceived: number;
  assignments: Assignment[];
}

export default function DashboardPage() {
  const [providers, setProviders] = useState<Provider[]>([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<number | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [sseConnected, setSseConnected] = useState(false);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 4000);
  };

  const fetchProviders = useCallback(async () => {
    const res = await fetch("/api/providers");
    const data = await res.json();
    setProviders(data);
    setLoading(false);
  }, []);

  useEffect(() => {
    fetchProviders();
  }, [fetchProviders]);

  // Real-time SSE subscription
  useEffect(() => {
    const es = new EventSource("/api/sse");

    es.onopen = () => setSseConnected(true);

    es.addEventListener("new-lead", (e: MessageEvent) => {
      const data = JSON.parse(e.data);
      showToast(`New lead: ${data.leadName} (${data.service}) → ${data.providers.map((p: { name: string }) => p.name).join(", ")}`);
      fetchProviders(); // Refresh data
    });

    es.addEventListener("quota-reset", () => {
      showToast("Provider quotas have been reset!");
      fetchProviders();
    });

    es.onerror = () => setSseConnected(false);

    return () => es.close();
  }, [fetchProviders]);

  const selectedProvider = providers.find((p) => p.id === selected) || providers[0];

  if (loading) {
    return (
      <>
        <nav>
          <Link href="/" className="brand">Prowider</Link>
          <Link href="/request-service">Request Service</Link>
          <Link href="/dashboard">Dashboard</Link>
          <Link href="/test-tools">Test Tools</Link>
        </nav>
        <div className="container">
          <p style={{ color: "var(--muted)" }}>Loading dashboard...</p>
        </div>
      </>
    );
  }

  return (
    <>
      <nav>
        <Link href="/" className="brand">Prowider</Link>
        <Link href="/request-service">Request Service</Link>
        <Link href="/dashboard">Dashboard</Link>
        <Link href="/test-tools">Test Tools</Link>
      </nav>

      <div className="container" style={{ maxWidth: 1100 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.5rem" }}>
          <h1>Provider Dashboard</h1>
          <span style={{ display: "flex", alignItems: "center", gap: "0.5rem", fontSize: "0.8rem", color: "var(--muted)" }}>
            <span className="live-dot" />
            {sseConnected ? "Live" : "Reconnecting..."}
          </span>
        </div>
        <p className="subtitle">Real-time lead assignments and provider quotas.</p>

        {/* Overview cards */}
        <div className="grid-4" style={{ marginBottom: "2rem" }}>
          {providers.map((p) => {
            const used = p.leadsReceived;
            const remaining = p.monthlyQuota - used;
            const pct = Math.round((used / p.monthlyQuota) * 100);
            const barClass = remaining === 0 ? "danger" : pct >= 70 ? "warning" : "";

            return (
              <div
                key={p.id}
                className="stat-card"
                onClick={() => setSelected(p.id)}
                style={{
                  cursor: "pointer",
                  borderColor: selected === p.id ? "var(--accent)" : undefined,
                  borderWidth: selected === p.id ? 2 : 1,
                  transition: "border-color 0.15s",
                }}
              >
                <div className="stat-label">{p.name}</div>
                <div className="stat-value">{remaining}</div>
                <div style={{ fontSize: "0.75rem", color: "var(--muted)", marginBottom: "0.25rem" }}>
                  leads remaining · {used} assigned
                </div>
                <div className="quota-bar">
                  <div
                    className={`quota-bar-fill ${barClass}`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>

        {/* Detailed view for selected provider */}
        {selectedProvider && (
          <div className="card">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1rem" }}>
              <h2 style={{ margin: 0 }}>{selectedProvider.name} — Assigned Leads</h2>
              <div style={{ display: "flex", gap: "0.5rem", alignItems: "center" }}>
                <span className={`badge ${selectedProvider.leadsReceived >= selectedProvider.monthlyQuota ? "badge-red" : "badge-green"}`}>
                  {selectedProvider.monthlyQuota - selectedProvider.leadsReceived} quota left
                </span>
                <span className="badge badge-blue">{selectedProvider.leadsReceived} leads</span>
              </div>
            </div>

            {selectedProvider.assignments.length === 0 ? (
              <p style={{ color: "var(--muted)", fontSize: "0.9rem" }}>No leads assigned yet.</p>
            ) : (
              <table className="leads-table">
                <thead>
                  <tr>
                    <th>Lead</th>
                    <th>Phone</th>
                    <th>City</th>
                    <th>Service</th>
                    <th>Description</th>
                    <th>Date</th>
                  </tr>
                </thead>
                <tbody>
                  {selectedProvider.assignments.map((a) => (
                    <tr key={a.id}>
                      <td style={{ fontWeight: 500 }}>{a.lead.name}</td>
                      <td style={{ color: "var(--muted)", fontFamily: "monospace" }}>{a.lead.phone}</td>
                      <td>{a.lead.city}</td>
                      <td>
                        <span className="badge badge-blue">{a.lead.service.name}</span>
                      </td>
                      <td style={{ color: "var(--muted)", maxWidth: 200, fontSize: "0.8rem" }}>
                        {a.lead.description.substring(0, 80)}{a.lead.description.length > 80 ? "…" : ""}
                      </td>
                      <td style={{ color: "var(--muted)", fontSize: "0.8rem", whiteSpace: "nowrap" }}>
                        {new Date(a.lead.createdAt).toLocaleDateString("en-IN", {
                          day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit"
                        })}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}

        {/* Provider selector pills */}
        <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap", marginTop: "1rem" }}>
          {providers.map((p) => (
            <button
              key={p.id}
              onClick={() => setSelected(p.id)}
              className={selected === p.id ? "btn-primary" : "btn-secondary"}
              style={{ padding: "0.4rem 1rem", fontSize: "0.85rem" }}
            >
              {p.name}
            </button>
          ))}
        </div>
      </div>

      {toast && <div className="toast">{toast}</div>}
    </>
  );
}
