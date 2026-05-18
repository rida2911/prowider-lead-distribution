# Prowider Mini Lead Distribution System

A full-stack Next.js application implementing a lead generation and distribution system with fair allocation, real-time updates, and webhook idempotency.

## Live Demo

> Deploy to Vercel (instructions below) and add your URL here.

## Quick Start

```bash
# 1. Clone and install
git clone <your-repo>
cd prowider-lead-distribution
npm install

# 2. Configure environment
cp .env.example .env
# Edit .env with your PostgreSQL connection string

# 3. Set up database
npm run setup
# This runs: prisma generate + db push + seed

# 4. Start development server
npm run dev
```

## Pages

| Route | Purpose |
|-------|---------|
| `/request-service` | Customer lead submission form |
| `/dashboard` | Real-time provider dashboard |
| `/test-tools` | Webhook simulation and concurrency testing |

## Database Setup Options

### Option A: Local PostgreSQL
```bash
createdb prowider
DATABASE_URL="postgresql://postgres:postgres@localhost:5432/prowider"
```

### Option B: Supabase (free tier)
1. Create project at supabase.com
2. Go to Settings → Database → Connection String
3. Copy the URI and paste into `.env`

### Option C: Railway / Neon / PlanetScale
Any PostgreSQL-compatible host works.

---

## Architecture

### Allocation Algorithm

**Business rules:**
- Service 1 → Provider 1 mandatory; optional pool: [Provider 2, 3, 4]
- Service 2 → Provider 5 mandatory; optional pool: [Provider 6, 7, 8]
- Service 3 → Provider 1 + Provider 4 mandatory; optional pool: [Provider 2, 3, 5, 6, 7, 8]

**Each lead receives exactly 3 providers:**
1. Assign mandatory providers (if quota available)
2. Fill remaining slots from the optional pool using **persistent round-robin**

**Fair rotation (not random):**
- `AllocationState` table stores a `poolIndex` per service
- On each allocation, we start from `poolIndex` and advance by however many optional slots we filled
- This index is persisted to the database — survives server restarts
- Example: pool=[2,3,4], index=1 → assigns [3,4], index advances to 2; next time picks [4,2], etc.

### Concurrency Handling

The allocation runs inside a PostgreSQL transaction with `SELECT FOR UPDATE`:

```sql
SELECT id, "poolIndex" FROM "AllocationState" WHERE "serviceId" = $1 FOR UPDATE
SELECT id, name, "leadsReceived", "monthlyQuota" FROM "Provider" FOR UPDATE
```

This serializes concurrent allocations — even if 10 leads are created simultaneously:
- Each transaction acquires a row lock
- Quota checks, round-robin advances, and assignments happen atomically
- No two transactions can see the same quota state simultaneously
- Prevents: double allocation to same provider, exceeding quota, incorrect round-robin advancement

### Duplicate Prevention

Enforced at database level via a unique constraint:
```sql
@@unique([phone, serviceId])  -- in Lead model
```

Even if the frontend is bypassed or two simultaneous requests come in with the same phone+service, only one will succeed — the database rejects the second with a P2002 unique constraint error.

### Webhook Idempotency

Every webhook call must include an `eventId`. The handler:
1. Wraps the idempotency check + processing in a **single transaction**
2. Attempts to insert the `eventId` into `WebhookEvent`
3. If already exists → return "already processed" immediately, no quota reset
4. If new → record event + reset quota atomically

This means calling the webhook 100 times with the same `eventId` resets quota exactly once.

### Real-Time Updates

Uses **Server-Sent Events (SSE)**:
- `/api/sse` streams events to all connected dashboard clients
- When a lead is created: allocate → then `broadcaster.broadcast("new-lead", data)`
- When quota resets: `broadcaster.broadcast("quota-reset", ...)`
- Dashboard uses `EventSource` to subscribe and auto-refreshes provider data

**Production note:** The SSE broadcaster uses in-memory pub/sub, which works with a single server instance. For multi-instance deployments (Vercel functions), replace with Redis pub/sub (ioredis) or a message queue.

---

## Deployment to Vercel

```bash
# Install Vercel CLI
npm i -g vercel

# Deploy
vercel

# Set environment variables
vercel env add DATABASE_URL
```

**Important:** Add `?pgbouncer=true&connection_limit=1` to your DATABASE_URL for serverless environments:
```
DATABASE_URL="postgresql://...?pgbouncer=true&connection_limit=1"
```

**SSE on Vercel:** SSE requires persistent connections, which don't work on Vercel's serverless functions. For Vercel deployment, change the dashboard to use **polling** instead:

```typescript
// In dashboard/page.tsx, replace the SSE useEffect with:
useEffect(() => {
  const interval = setInterval(fetchProviders, 3000); // poll every 3s
  return () => clearInterval(interval);
}, [fetchProviders]);
```

For true SSE/WebSocket on Vercel, use a third-party service like Pusher or Ably.

---

## Design Decisions

### Why SELECT FOR UPDATE?
PostgreSQL's row-level locking ensures the allocation logic runs serially even under concurrent requests. An alternative would be optimistic locking with retry loops, but pessimistic locking is simpler and more predictable for this use case.

### Why AllocationState table instead of in-memory?
The round-robin position must survive server restarts. Storing it in the DB also means the allocation is auditable and consistent across multiple server instances.

### Why not random for fair allocation?
Random distribution will inevitably favor some providers over others in the short term. Round-robin guarantees each eligible provider gets an equal share over time. The `poolIndex` in `AllocationState` makes this deterministic and persistent.

### Why SSE over WebSocket?
SSE is unidirectional (server → client), which is all we need. It's simpler to implement in Next.js without additional packages, works over HTTP/2, and automatically reconnects. WebSocket would be overkill here.

---

## Testing the System

### Test 1: Duplicate lead prevention
```bash
# Submit same phone + same service → should get 409
curl -X POST http://localhost:3000/api/leads \
  -H "Content-Type: application/json" \
  -d '{"name":"Test","phone":"9999999999","city":"Delhi","serviceId":"1","description":"test"}'

# Same phone, different service → should succeed
curl -X POST http://localhost:3000/api/leads \
  -H "Content-Type: application/json" \
  -d '{"name":"Test","phone":"9999999999","city":"Delhi","serviceId":"2","description":"test"}'
```

### Test 2: Mandatory provider assignment
After creating leads for Service 1: Provider 1 must always appear.
After creating leads for Service 3: Provider 1 AND Provider 4 must always appear.

### Test 3: Webhook idempotency
Use the `/test-tools` page → "Call Webhook 5× Same eventId"
Only the first call resets quotas; the rest say "already processed".

### Test 4: Concurrent lead creation
Use `/test-tools` → "Generate 10 Leads"
Check that total assignments ≤ quota across all providers.
