"use client";

import { useState, useEffect } from "react";
import Link from "next/link";

interface Service {
  id: number;
  name: string;
}

export default function RequestServicePage() {
  const [services, setServices] = useState<Service[]>([]);
  const [form, setForm] = useState({
    name: "",
    phone: "",
    city: "",
    serviceId: "",
    description: "",
  });
  const [status, setStatus] = useState<{
    type: "success" | "error" | null;
    message: string;
    providers?: string[];
  }>({ type: null, message: "" });
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    fetch("/api/services")
      .then((r) => r.json())
      .then(setServices);
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setStatus({ type: null, message: "" });

    try {
      const res = await fetch("/api/leads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await res.json();

      if (res.ok) {
        setStatus({
          type: "success",
          message: "Your service request has been submitted successfully!",
          providers: data.assignedProviders,
        });
        setForm({ name: "", phone: "", city: "", serviceId: "", description: "" });
      } else {
        setStatus({ type: "error", message: data.error });
      }
    } catch {
      setStatus({ type: "error", message: "Network error. Please try again." });
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <nav>
        <Link href="/" className="brand">Prowider</Link>
        <Link href="/request-service">Request Service</Link>
        <Link href="/dashboard">Dashboard</Link>
        <Link href="/test-tools">Test Tools</Link>
      </nav>
      <div className="container" style={{ maxWidth: 560 }}>
        <h1>Request a Service</h1>
        <p className="subtitle">
          Fill in your details and a service type. Providers will be notified automatically.
        </p>

        {status.type === "success" && (
          <div className="alert alert-success">
            <strong>✓ {status.message}</strong>
            {status.providers && (
              <p style={{ margin: "0.5rem 0 0", fontSize: "0.875rem" }}>
                Assigned providers: {status.providers.join(", ")}
              </p>
            )}
          </div>
        )}
        {status.type === "error" && (
          <div className="alert alert-error">✕ {status.message}</div>
        )}

        <div className="card">
          <form onSubmit={handleSubmit}>
            <div className="grid-2">
              <div className="form-group">
                <label>Full Name</label>
                <input
                  type="text"
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="Jane Smith"
                />
              </div>
              <div className="form-group">
                <label>Phone Number</label>
                <input
                  type="tel"
                  required
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  placeholder="9999999999"
                />
              </div>
            </div>

            <div className="grid-2">
              <div className="form-group">
                <label>City</label>
                <input
                  type="text"
                  required
                  value={form.city}
                  onChange={(e) => setForm({ ...form, city: e.target.value })}
                  placeholder="Mumbai"
                />
              </div>
              <div className="form-group">
                <label>Service Type</label>
                <select
                  required
                  value={form.serviceId}
                  onChange={(e) => setForm({ ...form, serviceId: e.target.value })}
                >
                  <option value="">Select a service...</option>
                  {services.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="form-group">
              <label>Description</label>
              <textarea
                required
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                placeholder="Describe your service requirement..."
              />
            </div>

            <button type="submit" className="btn-primary" disabled={loading} style={{ width: "100%" }}>
              {loading ? "Submitting..." : "Submit Request"}
            </button>
          </form>
        </div>

        <p style={{ fontSize: "0.8rem", color: "var(--muted)", marginTop: "1rem" }}>
          Note: The same phone number cannot submit a request for the same service twice.
        </p>
      </div>
    </>
  );
}
