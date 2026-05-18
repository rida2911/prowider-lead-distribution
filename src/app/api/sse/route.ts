import { NextRequest } from "next/server";
import { broadcaster } from "@/lib/sse";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  const clientId = crypto.randomUUID();

  const stream = new ReadableStream({
    start(controller) {
      const send = (data: string) => {
        try {
          controller.enqueue(new TextEncoder().encode(data));
        } catch {
          // Client disconnected
        }
      };

      // Register client
      broadcaster.subscribe({ id: clientId, send });

      // Send initial heartbeat
      send(`: connected\n\n`);

      // Heartbeat every 25 seconds to keep connection alive
      const heartbeat = setInterval(() => {
        try {
          send(`: heartbeat\n\n`);
        } catch {
          clearInterval(heartbeat);
        }
      }, 25000);

      // Clean up on close
      req.signal.addEventListener("abort", () => {
        clearInterval(heartbeat);
        broadcaster.unsubscribe(clientId);
        try {
          controller.close();
        } catch {
          // already closed
        }
      });
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
