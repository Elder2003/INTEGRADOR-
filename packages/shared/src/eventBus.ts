import { randomUUID } from "node:crypto";

export interface DomainEvent<T = Record<string, unknown>> {
  event_id: string;
  event_type: string;
  schema_version: number;
  occurred_at: string;
  producer: string;
  subject_id: string;
  correlation_id: string;
  payload: T;
}

export type EventHandler = (event: DomainEvent) => Promise<void> | void;

export interface EventBus {
  publish(event: DomainEvent): Promise<void>;
  subscribe(eventType: string, handler: EventHandler): void;
}

/**
 * JetStream-compatible in-process EventBus for zero-Docker local dev & TDD.
 * Mirrors NATS JetStream subject routing and fault injection for CP-04/CP-05.
 */
export class InMemoryJetStreamBus implements EventBus {
  private handlers = new Map<string, EventHandler[]>();
  private available = true;
  public readonly history: DomainEvent[] = [];

  setAvailable(state: boolean): void {
    this.available = state;
  }

  isAvailable(): boolean {
    return this.available;
  }

  subscribe(eventType: string, handler: EventHandler): void {
    const list = this.handlers.get(eventType) ?? [];
    list.push(handler);
    this.handlers.set(eventType, list);
  }

  async publish(event: DomainEvent): Promise<void> {
    if (!this.available) {
      throw new Error("NATS JetStream broker unavailable");
    }
    this.history.push(event);
    const exact = this.handlers.get(event.event_type) ?? [];
    const wildcard = this.handlers.get("*") ?? [];
    for (const h of [...exact, ...wildcard]) {
      await h(event);
    }
  }
}

interface OutboxRecord {
  event: DomainEvent;
  publishedAt: string | null;
}

export class OutboxStore {
  private records: OutboxRecord[] = [];
  private bus: EventBus;

  constructor(bus: EventBus) {
    this.bus = bus;
  }

  stage<T extends Record<string, unknown>>(
    eventType: string,
    producer: string,
    subjectId: string,
    payload: T,
    correlationId?: string
  ): DomainEvent<T> {
    const event: DomainEvent<T> = {
      event_id: randomUUID(),
      event_type: eventType,
      schema_version: 1,
      occurred_at: new Date().toISOString(),
      producer,
      subject_id: subjectId,
      correlation_id: correlationId ?? randomUUID(),
      payload
    };
    this.records.push({ event, publishedAt: null });
    return event;
  }

  async flush(): Promise<{ published: number; pending: number }> {
    let published = 0;
    for (const rec of this.records) {
      if (rec.publishedAt) continue;
      try {
        await this.bus.publish(rec.event);
        rec.publishedAt = new Date().toISOString();
        published += 1;
      } catch {
        // Conserva el evento pendiente para el siguiente reintento
      }
    }
    const pending = this.records.filter((r) => r.publishedAt === null).length;
    return { published, pending };
  }

  pendingCount(): number {
    return this.records.filter((r) => r.publishedAt === null).length;
  }
}

export class IdempotentConsumer {
  private processedIds = new Set<string>();
  public readonly consumerName: string;

  constructor(consumerName: string) {
    this.consumerName = consumerName;
  }

  async handle(event: DomainEvent, fn: (evt: DomainEvent) => Promise<void> | void): Promise<boolean> {
    const key = `${this.consumerName}:${event.event_id}`;
    if (this.processedIds.has(key)) {
      return false;
    }
    await fn(event);
    this.processedIds.add(key);
    return true;
  }
}
