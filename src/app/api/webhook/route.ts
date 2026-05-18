/**
 * Webhook handler simulating a payment gateway confirming subscription.
 *
 * Idempotency: every webhook call must include an `eventId` header or body field.
 * If we've already processed that eventId, we return 200 without re-processing.
 * This means calling the webhook 10 times with the same eventId only resets quota once.
 *
 * Quota reset is ONLY triggered from here, never from the normal UI.
 */

import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { broadcaster } from "@/lib/sse";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { eventId, eventType, providerId } = body;

    if (!eventId || !eventType) {
      return NextResponse.json(
        { error: "eventId and eventType are required" },
        { status: 400 }
      );
    }

    // Idempotency check — use a DB transaction to prevent race conditions
    const result = await prisma.$transaction(async (tx) => {
      // Try to find existing event
      const existing = await tx.webhookEvent.findUnique({
        where: { eventId },
      });

      if (existing) {
        return { alreadyProcessed: true, eventId };
      }

      // Record the event first
      await tx.webhookEvent.create({
        data: { eventId, eventType },
      });

      // Process based on event type
      if (eventType === "subscription.payment.succeeded") {
        // Reset quota for specific provider or all providers
        if (providerId) {
          await tx.provider.update({
            where: { id: parseInt(providerId, 10) },
            data: { monthlyQuota: 10, leadsReceived: 0 },
          });
        } else {
          // Reset all providers
          await tx.provider.updateMany({
            data: { monthlyQuota: 10, leadsReceived: 0 },
          });
        }
        return { alreadyProcessed: false, eventId, action: "quota_reset" };
      }

      return { alreadyProcessed: false, eventId, action: "recorded" };
    });

    if (result.alreadyProcessed) {
      return NextResponse.json(
        {
          success: true,
          message: "Event already processed (idempotent)",
          eventId,
        },
        { status: 200 }
      );
    }

    // Broadcast quota reset to dashboard
    if (result.action === "quota_reset") {
      broadcaster.broadcast("quota-reset", { message: "Provider quotas have been reset" });
    }

    return NextResponse.json(
      { success: true, message: "Webhook processed", ...result },
      { status: 200 }
    );
  } catch (err) {
    console.error("[POST /api/webhook]", err);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
