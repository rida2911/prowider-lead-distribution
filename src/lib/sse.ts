/**
 * Simple server-sent events broadcaster.
 * All SSE clients subscribe here; when a lead is assigned, we emit to all.
 * In production with multiple instances, replace with Redis pub/sub.
 */

type SSEClient = {
  id: string;
  send: (data: string) => void;
};

class SSEBroadcaster {
  private clients: Map<string, SSEClient> = new Map();

  subscribe(client: SSEClient) {
    this.clients.set(client.id, client);
  }

  unsubscribe(clientId: string) {
    this.clients.delete(clientId);
  }

  broadcast(event: string, data: unknown) {
    const payload = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
    for (const client of this.clients.values()) {
      try {
        client.send(payload);
      } catch {
        this.clients.delete(client.id);
      }
    }
  }

  get clientCount() {
    return this.clients.size;
  }
}

// Singleton — survives hot-reload in dev via globalThis
const globalForSSE = globalThis as unknown as { sseBroadcaster: SSEBroadcaster };
export const broadcaster =
  globalForSSE.sseBroadcaster || new SSEBroadcaster();
if (process.env.NODE_ENV !== "production") globalForSSE.sseBroadcaster = broadcaster;
