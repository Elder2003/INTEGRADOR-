import test from "node:test";
import assert from "node:assert/strict";
import { InMemoryJetStreamBus, OutboxStore, IdempotentConsumer } from "../src/eventBus.ts";

test("CP-04: interrupción del broker conserva el evento en Outbox y lo publica al recuperar", async () => {
  const bus = new InMemoryJetStreamBus();
  const outbox = new OutboxStore(bus);
  const received: string[] = [];

  bus.subscribe("integrity.session.closed", async (evt) => {
    received.push(evt.event_id);
  });

  // Simular caída del broker NATS
  bus.setAvailable(false);
  const evt = outbox.stage("integrity.session.closed", "integrity", "ses-1", { sessionId: "ses-1" });
  const failedFlush = await outbox.flush();
  assert.equal(failedFlush.published, 0);
  assert.equal(failedFlush.pending, 1);
  assert.equal(received.length, 0);

  // Recuperar broker y reintentar flush
  bus.setAvailable(true);
  const okFlush = await outbox.flush();
  assert.equal(okFlush.published, 1);
  assert.equal(okFlush.pending, 0);
  assert.deepEqual(received, [evt.event_id]);
});

test("CP-05: consumidor idempotente ignora reentregas duplicadas por event_id", async () => {
  const bus = new InMemoryJetStreamBus();
  const consumer = new IdempotentConsumer("submissions-rectifier");
  let rectifications = 0;

  bus.subscribe("appeals.appeal.resolved", async (evt) => {
    await consumer.handle(evt, async () => {
      rectifications += 1;
    });
  });

  const sharedEvent = {
    event_id: "evt-appeal-001",
    event_type: "appeals.appeal.resolved",
    schema_version: 1,
    occurred_at: "2026-12-11T20:10:00Z",
    producer: "appeals",
    subject_id: "sub-1",
    correlation_id: "corr-1",
    payload: { submissionId: "sub-1", outcome: "rectified", newScore: 85 }
  };

  await bus.publish(sharedEvent);
  await bus.publish(sharedEvent); // Reentrega duplicada

  assert.equal(rectifications, 1);
});
