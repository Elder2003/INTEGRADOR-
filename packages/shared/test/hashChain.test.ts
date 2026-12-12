import test from "node:test";
import assert from "node:assert/strict";
import { appendChainedEvent, verifyHashChain, GENESIS_HASH } from "../src/hashChain.ts";

test("CP-07 / TRC-06: cadena SHA-256 válida verifica correctamente", () => {
  const chain: ReturnType<typeof appendChainedEvent>[] = [];
  chain.push(appendChainedEvent(chain, { type: "session_opened", payload: { activityId: "act-1" }, occurredAt: "2026-12-11T20:00:00Z" }));
  chain.push(appendChainedEvent(chain, { type: "tab_blur", payload: { durationMs: 4200 }, occurredAt: "2026-12-11T20:02:10Z" }));
  chain.push(appendChainedEvent(chain, { type: "paste_action", payload: { charCount: 180 }, occurredAt: "2026-12-11T20:03:00Z" }));

  assert.equal(chain[0].previousHash, GENESIS_HASH);
  assert.equal(chain[1].previousHash, chain[0].hash);
  const res = verifyHashChain(chain);
  assert.equal(res.valid, true);
  assert.equal(res.brokenAtSequence, null);
});

test("CP-07: alterar el contenido de un evento rompe la verificación de cadena", () => {
  const chain: ReturnType<typeof appendChainedEvent>[] = [];
  chain.push(appendChainedEvent(chain, { type: "session_opened", payload: { activityId: "act-1" }, occurredAt: "2026-12-11T20:00:00Z" }));
  chain.push(appendChainedEvent(chain, { type: "paste_action", payload: { charCount: 350 }, occurredAt: "2026-12-11T20:03:00Z" }));

  // Manipulación directa del payload
  const tampered = structuredClone(chain);
  tampered[1].payload = { charCount: 5 };

  const res = verifyHashChain(tampered);
  assert.equal(res.valid, false);
  assert.equal(res.brokenAtSequence, 2);
});

test("TRC-06: eliminar o reordenar un evento es detectado por la cadena", () => {
  const chain: ReturnType<typeof appendChainedEvent>[] = [];
  chain.push(appendChainedEvent(chain, { type: "e1", payload: {}, occurredAt: "2026-12-11T20:00:00Z" }));
  chain.push(appendChainedEvent(chain, { type: "e2", payload: {}, occurredAt: "2026-12-11T20:01:00Z" }));
  chain.push(appendChainedEvent(chain, { type: "e3", payload: {}, occurredAt: "2026-12-11T20:02:00Z" }));

  const deleted = [chain[0], chain[2]];
  assert.equal(verifyHashChain(deleted).valid, false);

  const reordered = [chain[0], chain[2], chain[1]];
  assert.equal(verifyHashChain(reordered).valid, false);
});
