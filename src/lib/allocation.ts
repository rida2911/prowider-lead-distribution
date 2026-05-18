/**
 * Lead Allocation Engine
 *
 * Business rules:
 * - Service 1 → Provider 1 mandatory; optional pool: [2,3,4]
 * - Service 2 → Provider 5 mandatory; optional pool: [6,7,8]
 * - Service 3 → Provider 1 AND Provider 4 mandatory; optional pool: [2,3,5,6,7,8]
 *
 * Each lead gets exactly 3 providers total.
 * Fair rotation via persistent AllocationState (round-robin per service).
 * Concurrency handled via SELECT FOR UPDATE (Postgres advisory lock via raw query).
 */

import { PrismaClient } from "@prisma/client";

const MANDATORY: Record<number, number[]> = {
  // serviceId (1-indexed from DB) → mandatory provider numbers
  // We resolve actual IDs at runtime using the seeded order
};

// Provider name → provider number mapping (Provider 1 = index 1, etc.)
const MANDATORY_NUMBERS: Record<number, number[]> = {
  1: [1],       // Service 1: Provider 1
  2: [5],       // Service 2: Provider 5
  3: [1, 4],    // Service 3: Provider 1 and Provider 4
};

// Optional pool provider numbers per service number
const OPTIONAL_POOL_NUMBERS: Record<number, number[]> = {
  1: [2, 3, 4],
  2: [6, 7, 8],
  3: [2, 3, 5, 6, 7, 8],
};

export async function allocateProviders(
  prisma: PrismaClient,
  leadId: number,
  serviceId: number,
  serviceNumber: number // 1, 2, or 3
): Promise<number[]> {
  // We use a raw transaction with SELECT FOR UPDATE to prevent race conditions.
  // This ensures that even under concurrent lead creation, the allocation state
  // and quota checks are serialized.

  return await prisma.$transaction(async (tx) => {
    // Lock the AllocationState row for this service to serialize concurrent allocation
    const [stateRow] = await tx.$queryRaw<{ id: number; poolIndex: number }[]>`
      SELECT id, "poolIndex"
      FROM "AllocationState"
      WHERE "serviceId" = ${serviceId}
      FOR UPDATE
    `;

    if (!stateRow) {
      throw new Error(`No AllocationState for serviceId ${serviceId}`);
    }

    // Fetch all providers with remaining quota, locked for update
    const providers = await tx.$queryRaw<
      { id: number; name: string; "leadsReceived": number; "monthlyQuota": number }[]
    >`
      SELECT id, name, "leadsReceived", "monthlyQuota"
      FROM "Provider"
      FOR UPDATE
    `;

    // Map provider number → provider record
    const providerMap = new Map<number, (typeof providers)[0]>();
    for (const p of providers) {
      const num = parseInt(p.name.replace("Provider ", ""), 10);
      providerMap.set(num, p);
    }

    const hasQuota = (num: number) => {
      const p = providerMap.get(num);
      return p && p.leadsReceived < p.monthlyQuota;
    };

    // 1. Resolve mandatory providers with quota
    const mandatoryNums = MANDATORY_NUMBERS[serviceNumber] || [];
    const assignedNums: number[] = [];

    for (const num of mandatoryNums) {
      if (hasQuota(num)) {
        assignedNums.push(num);
      }
      // If mandatory provider has no quota, we still must try to assign 3 total.
      // The spec says "if quota available" so we skip exhausted mandatory providers.
    }

    // 2. Fill remaining slots from optional pool using round-robin
    const slotsNeeded = 3 - assignedNums.length;
    const pool = OPTIONAL_POOL_NUMBERS[serviceNumber] || [];

    // Filter pool to providers with quota, not already assigned
    const eligiblePool = pool.filter(
      (num) => hasQuota(num) && !assignedNums.includes(num)
    );

    let currentIndex = stateRow.poolIndex;
    let selectedCount = 0;

    // Rotate through pool starting from currentIndex
    const poolLen = eligiblePool.length;
    if (poolLen > 0) {
      for (let i = 0; i < poolLen && selectedCount < slotsNeeded; i++) {
        const idx = (currentIndex + i) % poolLen;
        const num = eligiblePool[idx];
        if (!assignedNums.includes(num)) {
          assignedNums.push(num);
          selectedCount++;
        }
      }
      // Advance the pool index by how many we selected (persistent, fair rotation)
      currentIndex = (currentIndex + selectedCount) % poolLen;
    }

    // 3. Persist updated pool index
    await tx.allocationState.update({
      where: { id: stateRow.id },
      data: { poolIndex: currentIndex },
    });

    // 4. Resolve provider IDs and create assignments
    const assignedProviderIds: number[] = [];
    for (const num of assignedNums) {
      const provider = providerMap.get(num);
      if (!provider) continue;

      // Create assignment
      await tx.assignment.create({
        data: { leadId, providerId: provider.id },
      });

      // Increment leadsReceived
      await tx.provider.update({
        where: { id: provider.id },
        data: { leadsReceived: { increment: 1 } },
      });

      assignedProviderIds.push(provider.id);
    }

    return assignedProviderIds;
  });
}
