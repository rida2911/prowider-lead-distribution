import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { allocateProviders } from "@/lib/allocation";
import { broadcaster } from "@/lib/sse";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { name, phone, city, serviceId, description } = body;

    // Basic validation
    if (!name || !phone || !city || !serviceId || !description) {
      return NextResponse.json(
        { error: "All fields are required" },
        { status: 400 }
      );
    }

    const serviceIdNum = parseInt(serviceId, 10);

    // Fetch service to get its number (1, 2, or 3)
    const service = await prisma.service.findUnique({
      where: { id: serviceIdNum },
    });

    if (!service) {
      return NextResponse.json({ error: "Invalid service" }, { status: 400 });
    }

    // Derive service number from name ("Service 1" → 1)
    const serviceNumber = parseInt(service.name.replace("Service ", ""), 10);

    // Create lead — unique constraint on (phone, serviceId) enforces duplicate rule
    let lead;
    try {
      lead = await prisma.lead.create({
        data: { name, phone, city, serviceId: serviceIdNum, description },
        include: { service: true },
      });
    } catch (e: unknown) {
      // Prisma unique constraint violation code
      if (
        typeof e === "object" &&
        e !== null &&
        "code" in e &&
        (e as { code: string }).code === "P2002"
      ) {
        return NextResponse.json(
          {
            error:
              "A lead for this phone number and service already exists. Same phone number cannot submit the same service twice.",
          },
          { status: 409 }
        );
      }
      throw e;
    }

    // Allocate providers (runs in a serialized DB transaction)
    const assignedProviderIds = await allocateProviders(
      prisma,
      lead.id,
      serviceIdNum,
      serviceNumber
    );

    // Fetch full assignment details for the response and SSE broadcast
    const assignments = await prisma.assignment.findMany({
      where: { leadId: lead.id },
      include: { provider: true },
    });

    const broadcastPayload = {
      leadId: lead.id,
      leadName: lead.name,
      service: service.name,
      city: lead.city,
      createdAt: lead.createdAt,
      providers: assignments.map((a) => ({
        id: a.provider.id,
        name: a.provider.name,
      })),
    };

    // Broadcast to all connected SSE clients
    broadcaster.broadcast("new-lead", broadcastPayload);

    return NextResponse.json(
      {
        success: true,
        lead: broadcastPayload,
        assignedProviders: assignments.map((a) => a.provider.name),
      },
      { status: 201 }
    );
  } catch (err) {
    console.error("[POST /api/leads]", err);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}

export async function GET() {
  const leads = await prisma.lead.findMany({
    include: {
      service: true,
      assignments: { include: { provider: true } },
    },
    orderBy: { createdAt: "desc" },
  });
  return NextResponse.json(leads);
}
