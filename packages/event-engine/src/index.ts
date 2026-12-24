import { createId, nowIso, type DomainEventType, type OutboxEvent } from "@tracker/domain";

export type DomainEventHandler = (event: OutboxEvent) => Promise<void> | void;

/**
 * Local in-process domain event dispatcher with idempotent dedupKey tracking.
 * Never introduces a distributed broker for the single-user local release.
 */
export class EventEngine {
  private handlers = new Map<DomainEventType, DomainEventHandler[]>();
  private processedKeys = new Set<string>();

  on(type: DomainEventType, handler: DomainEventHandler): () => void {
    const existing = this.handlers.get(type) ?? [];
    existing.push(handler);
    this.handlers.set(type, existing);
    return () => {
      const next = (this.handlers.get(type) ?? []).filter((h) => h !== handler);
      this.handlers.set(type, next);
    };
  }

  createEvent(
    type: DomainEventType,
    payload: Record<string, unknown>,
    dedupKey?: string,
  ): OutboxEvent {
    return {
      id: createId("evt"),
      type,
      dedupKey: dedupKey ?? `${type}:${createId("k")}`,
      payload,
      status: "pending",
      attempts: 0,
      lastError: null,
      createdAt: nowIso(),
      processedAt: null,
    };
  }

  async dispatch(event: OutboxEvent): Promise<OutboxEvent> {
    if (event.status === "processed" || this.processedKeys.has(event.dedupKey)) {
      return { ...event, status: "processed" };
    }
    const list = this.handlers.get(event.type) ?? [];
    try {
      for (const handler of list) {
        await handler(event);
      }
      this.processedKeys.add(event.dedupKey);
      return {
        ...event,
        status: "processed",
        attempts: event.attempts + 1,
        processedAt: nowIso(),
        lastError: null,
      };
    } catch (err) {
      return {
        ...event,
        status: "failed",
        attempts: event.attempts + 1,
        lastError: err instanceof Error ? err.message : String(err),
      };
    }
  }
}
