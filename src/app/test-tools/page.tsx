"use client";

import { useState } from "react";
import Link from "next/link";

function LogEntry({ msg, type }: { msg: string; type: "info" | "success" | "error" | "warn" }) {
  const colors = {
    info: "var(--muted)",
    success: "var(--green)",
    error: "var(--red)",
    warn: "var(--amber)",
  };
  return (
    <div style={{ fontSize: "0.8rem", fontFamily: "monospace", color: colors[type], padding: "0.2rem 0", borderBottom: "1px solid var(--border)" }}>
      [{new Date().toLocaleTimeString()}] {msg}
    </div>
  );
}

type LogItem = { id: number; msg: string; type: "info" | "success" | "error" | "warn" };

export default function TestToolsPage() {
  const [logs, setLogs] = useState<LogItem[]>([]);
  const [loading, setLoading] = useState<string | null>(null);

  const log = (msg: string, type: LogItem["type"] = "info") => {
    setLogs((prev) => [{ id: Date.now() + Math.random(), msg, type }, ...prev].slice(0, 80));
  };

  // Webhook: reset all provider quotas
  // Each call uses the SAME eventId to test idempotency
  const idempotencyEventId = "payment-cycle-2024-01";

  const callWebhook = async (times: number) => {
    setLoading("webhook");
    log(`Calling webhook ${times} time(s) with eventId: "${idempotencyEventId}"`, "info");

    for (let i = 0; i < times; i++) {
      try {
        const res = await fetch("/api/webhook", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            eventId: idempotencyEventId,
            eventType: "subscription.payment.succeeded",
          }),
        });
        const data = await res.json();
        if (data.message?.includes("already processed")) {
          log(`Call ${i + 1}: Already processed (idempotent) ✓`, "warn");
        } else {
          log(`Call ${i + 1}: ${data.message} — action: ${data.action}`, "success");
        }
      } catch {
        log(`Call ${i + 1}: Network error`, "error");
      }
    }
    setLoading(null);
  };

  const resetWithNewEvent = async () => {
    setLoading("reset");
    const newEventId = `payment-reset-${Date.now()}`;
    log(`Resetting quotas with new eventId: "${newEventId}"`, "info");
    try {
      const res = await fetch("/api/webhook", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          eventId: newEventId,
          eventType: "subscription.payment.succeeded",
        }),
      });
      const data = await res.json();
      log(`Result: ${data.message}`, "success");
    } catch {
      log("Network error", "error");
    }
    setLoading(null);
  };

  // Generate N leads concurrently to test concurrency
  const generateLeads = async (count: number) => {
    setLoading("leads");
    log(`Generating ${count} leads concurrently...`, "info");

    const services = [1, 2, 3];
    const cities = ["Mumbai", "Delhi", "Bangalore", "Chennai", "Hyderabad", "Pune"];

    const requests = Array.from({ length: count }, (_, i) => {
      const phone = `900000${String(i + 1).padStart(4, "0")}`;
      const serviceId = services[i % 3];
      const city = cities[i % cities.length];

      return fetch("/api/leads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: `Test Customer ${i + 1}`,
          phone,
          city,
          serviceId: String(serviceId),
          description: `Auto-generated test lead #${i + 1} for concurrency testing`,
        }),
      }).then(async (res) => {
        const data = await res.json();
        if (res.ok) {
          log(`Lead ${i + 1} ✓ → assigned: ${data.assignedProviders?.join(", ")}`, "success");
        } else {
          log(`Lead ${i + 1} ✗ → ${data.error}`, "error");
        }
        return data;
      });
    });

    try {
      await Promise.all(requests);
      log(`All ${count} requests completed.`, "info");
    } catch {
      log("Some requests failed", "error");
    }
    setLoading(null);
  };

  // Clear all logs
  const clearLogs = () => setLogs([]);

  return (
    <>
      <nav>
        <Link href="/" className="brand">Prowider</Link>
        <Link href="/request-service">Request Service</Link>
        <Link href="/dashboard">Dashboard</Link>
        <Link href="/test-tools">Test Tools</Link>
      </nav>

      <div className="container" style={{ maxWidth: 900 }}>
        <h1>Test Tools</h1>
        <p className="subtitle">
          Internal testing panel — webhook simulation, idempotency testing, concurrency stress tests.
        </p>

        <div className="grid-2" style={{ marginBottom: "1.5rem" }}>
          {/* Webhook / Quota Reset */}
          <div className="card">
            <h2>Webhook: Quota Reset</h2>
            <p style={{ fontSize: "0.875rem", color: "var(--muted)", marginBottom: "1rem" }}>
              Simulates a payment gateway confirming subscription renewal. Resets all provider quotas to 10.
              Quota reset is <strong>only</strong> possible via this webhook.
            </p>

            <div style={{ marginBottom: "1rem", padding: "0.75rem", background: "var(--bg)", borderRadius: 8, fontSize: "0.8rem", fontFamily: "monospace", color: "var(--muted)" }}>
              eventId: <strong style={{ color: "var(--text)" }}>{idempotencyEventId}</strong>
              <br />
              <span style={{ fontSize: "0.75rem" }}>
                Calling with the same eventId tests idempotency.
              </span>
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: "0.5rem" }}>
              <button
                className="btn-primary"
                onClick={() => callWebhook(1)}
                disabled={!!loading}
              >
                Call Webhook Once (reset quota)
              </button>
              <button
                className="btn-secondary"
                onClick={() => callWebhook(5)}
                disabled={!!loading}
              >
                Call Webhook 5× Same eventId (idempotency test)
              </button>
              <button
                className="btn-secondary"
                onClick={resetWithNewEvent}
                disabled={!!loading}
              >
                Reset with New eventId (fresh reset)
              </button>
            </div>
          </div>

          {/* Concurrency test */}
          <div className="card">
            <h2>Concurrency: Bulk Lead Creation</h2>
            <p style={{ fontSize: "0.875rem", color: "var(--muted)", marginBottom: "1rem" }}>
              Fires multiple lead creation requests simultaneously to test that allocation remains
              correct, quotas are respected, and no double-assignment occurs.
            </p>
            <div style={{ display: "flex", flexDirection: "column", gap: "0.5rem" }}>
              <button
                className="btn-secondary"
                onClick={() => generateLeads(3)}
                disabled={!!loading}
              >
                Generate 3 Leads (quick test)
              </button>
              <button
                className="btn-secondary"
                onClick={() => generateLeads(5)}
                disabled={!!loading}
              >
                Generate 5 Leads
              </button>
              <button
                className="btn-danger"
                onClick={() => generateLeads(10)}
                disabled={!!loading}
              >
                Generate 10 Leads (stress test)
              </button>
            </div>

            {loading === "leads" && (
              <p style={{ fontSize: "0.8rem", color: "var(--muted)", marginTop: "1rem" }}>
                ⏳ Running concurrent requests…
              </p>
            )}
          </div>
        </div>

        {/* Log panel */}
        <div className="card">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.75rem" }}>
            <h2 style={{ margin: 0 }}>Activity Log</h2>
            <button className="btn-secondary" onClick={clearLogs} style={{ padding: "0.3rem 0.75rem", fontSize: "0.8rem" }}>
              Clear
            </button>
          </div>
          <div style={{ maxHeight: 400, overflowY: "auto", background: "var(--bg)", borderRadius: 8, padding: "0.5rem 0.75rem" }}>
            {logs.length === 0 ? (
              <p style={{ color: "var(--muted)", fontSize: "0.8rem", fontFamily: "monospace" }}>
                No activity yet. Use the buttons above.
              </p>
            ) : (
              logs.map((l) => <LogEntry key={l.id} msg={l.msg} type={l.type} />)
            )}
          </div>
        </div>

        <div className="card" style={{ marginTop: "1.5rem", background: "var(--amber-bg)", borderColor: "#fcd34d" }}>
          <h3 style={{ color: "var(--amber)" }}>⚠️ Idempotency Note</h3>
          <p style={{ fontSize: "0.875rem", color: "var(--amber)", margin: "0.5rem 0 0" }}>
            Calling the webhook multiple times with the <strong>same eventId</strong> will only reset quotas once.
            Subsequent calls are rejected as already-processed. To reset quotas again, use "Reset with New eventId"
            which generates a new unique event identifier.
          </p>
        </div>
      </div>
    </>
  );
}
