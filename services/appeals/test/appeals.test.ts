import test from "node:test";
import assert from "node:assert/strict";
import { InMemoryJetStreamBus } from "../../../packages/shared/src/eventBus.ts";
import { AppealsService } from "../src/service.ts";

test("APL-01..05: apelación válida conserva cadena SHA-256, impide duplicados y publica resolución", async () => {
  const bus = new InMemoryJetStreamBus();
  const published: string[] = [];
  bus.subscribe("appeals.appeal.resolved", async (evt) => {
    published.push(evt.event_id);
  });

  const svc = new AppealsService(bus);
  const appeal = await svc.createAppeal({
    submissionId: "sub-10",
    studentId: "est-1",
    reason: "Hubo corte de red durante el examen; adjunto respaldo de commits locales."
  });

  assert.equal(appeal.status, "open");
  assert.equal(svc.verifyAuditChain(appeal.id).valid, true);

  // Duplicado activo rechazado
  await assert.rejects(
    () => svc.createAppeal({ submissionId: "sub-10", studentId: "est-1", reason: "Otro intento" }),
    /activa|duplicada/i
  );

  // Resolución fundada
  const resolved = await svc.resolveAppeal({
    appealId: appeal.id,
    reviewerId: "doc-1",
    outcome: "rectified",
    resolution: "Se verificó caída de conectividad en logs; se rectifica calificación a 82.",
    newScore: 82
  });

  assert.equal(resolved.status, "rectified");
  assert.equal(svc.verifyAuditChain(appeal.id).valid, true);
  assert.equal(published.length, 1);
});
