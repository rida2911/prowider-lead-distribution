import Link from "next/link";

export default function Home() {
  return (
    <>
      <nav>
        <Link href="/" className="brand">Prowider</Link>
        <Link href="/request-service">Request Service</Link>
        <Link href="/dashboard">Dashboard</Link>
        <Link href="/test-tools">Test Tools</Link>
      </nav>
      <div className="container" style={{ maxWidth: 640, paddingTop: "4rem" }}>
        <h1>Mini Lead Distribution System</h1>
        <p className="subtitle">
          A simplified lead generation and distribution platform.
        </p>
        <div style={{ display: "flex", flexDirection: "column", gap: "1rem", marginTop: "2rem" }}>
          <Link href="/request-service" style={{ textDecoration: "none" }}>
            <div className="card" style={{ cursor: "pointer", borderLeft: "3px solid #1a3c5e" }}>
              <h3>→ Submit a Service Request</h3>
              <p style={{ color: "var(--muted)", fontSize: "0.875rem", margin: "0.25rem 0 0" }}>
                Customer form to create a new lead
              </p>
            </div>
          </Link>
          <Link href="/dashboard" style={{ textDecoration: "none" }}>
            <div className="card" style={{ cursor: "pointer", borderLeft: "3px solid #166534" }}>
              <h3>→ Provider Dashboard</h3>
              <p style={{ color: "var(--muted)", fontSize: "0.875rem", margin: "0.25rem 0 0" }}>
                Real-time view of provider assignments and quotas
              </p>
            </div>
          </Link>
          <Link href="/test-tools" style={{ textDecoration: "none" }}>
            <div className="card" style={{ cursor: "pointer", borderLeft: "3px solid #92400e" }}>
              <h3>→ Test Tools</h3>
              <p style={{ color: "var(--muted)", fontSize: "0.875rem", margin: "0.25rem 0 0" }}>
                Webhook simulation, concurrency testing, quota reset
              </p>
            </div>
          </Link>
        </div>
      </div>
    </>
  );
}
