import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  // Services
  const s1 = await prisma.service.upsert({
    where: { name: "Service 1" },
    update: {},
    create: { name: "Service 1" },
  });
  const s2 = await prisma.service.upsert({
    where: { name: "Service 2" },
    update: {},
    create: { name: "Service 2" },
  });
  const s3 = await prisma.service.upsert({
    where: { name: "Service 3" },
    update: {},
    create: { name: "Service 3" },
  });

  // 8 Providers
  for (let i = 1; i <= 8; i++) {
    await prisma.provider.upsert({
      where: { name: `Provider ${i}` },
      update: {},
      create: { name: `Provider ${i}`, monthlyQuota: 10, leadsReceived: 0 },
    });
  }

  // Allocation state for each service pool (starts at index 0)
  for (const service of [s1, s2, s3]) {
    await prisma.allocationState.upsert({
      where: { serviceId: service.id },
      update: {},
      create: { serviceId: service.id, poolIndex: 0 },
    });
  }

  console.log("Seed complete");
}

main()
  .catch(console.error)
  .finally(() => prisma.$disconnect());
