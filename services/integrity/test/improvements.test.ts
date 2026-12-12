import test from "node:test";
import assert from "node:assert/strict";
import { InMemoryJetStreamBus } from "../../../packages/shared/src/eventBus.ts";
import { IntegrityService } from "../src/service.ts";
import { AppealsService } from "../../appeals/src/service.ts";

test("MEJORA 4.1 & 4.2: análisis temporal detecta ráfaga tab_blur->paste y calcula baseline por estudiante", async () => {
  const bus = new InMemoryJetStreamBus();
  const svc = new IntegrityService(bus, {
    isEnrolled: () => true,
    getActivityPolicy: () => "no_permitida"
  });

  // Sesión 1 normal para construir baseline del estudiante
  const s1 = svc.openSession({ studentId: "est-base", activityId: "act-1" });
  await svc.closeSession(s1.id, "est-base");

  // Sesión 2 con ráfaga sospechosa: tab_blur seguido de paste_action en < 5 segundos
  const s2 = svc.openSession({ studentId: "est-base", activityId: "act-2" });
  svc.recordTrace(s2.id, "est-base", {
    type: "tab_blur",
    payload: { durationMs: 3000 },
    occurredAt: "2026-12-11T22:00:00.000Z"
  });
  svc.recordTrace(s2.id, "est-base", {
    type: "paste_action",
    payload: { charCount: 320 },
    occurredAt: "2026-12-11T22:00:03.000Z"
  });
  await svc.closeSession(s2.id, "est-base");

  const analysis = svc.listAnalysesBySession(s2.id)[0];
  assert.ok(analysis.temporalMetrics.suspiciousSequences >= 1);
  assert.ok(analysis.flags.some((f) => f.code === "BURST_BLUR_TO_PASTE"));
  assert.ok(analysis.baselineComparison.priorSessions >= 1);
});

test("TRC-05 & MEJORA 3.1: batch offline es idempotente y las trazas soportan paginación cursor-based", () => {
  const bus = new InMemoryJetStreamBus();
  const svc = new IntegrityService(bus, {
    isEnrolled: () => true,
    getActivityPolicy: () => "con_declaracion"
  });

  const s = svc.openSession({ studentId: "est-1", activityId: "act-1" });
  const batch = [
    { clientEventId: "off-1", type: "heartbeat", payload: { ok: true } },
    { clientEventId: "off-2", type: "tab_blur", payload: { durationMs: 2100 } },
    { clientEventId: "off-3", type: "heartbeat", payload: { ok: true } }
  ];

  const r1 = svc.recordTraceBatch(s.id, "est-1", batch);
  const r2 = svc.recordTraceBatch(s.id, "est-1", batch); // reintento idempotente
  assert.equal(r1.accepted, 3);
  assert.equal(r2.accepted, 0);
  assert.equal(r2.duplicatesIgnored, 3);

  const page1 = svc.getSessionTracesPaginated(s.id, 0, 2);
  assert.equal(page1.data.length, 2);
  assert.equal(page1.hasMore, true);
  assert.equal(page1.nextCursor, 2);

  const page2 = svc.getSessionTracesPaginated(s.id, page1.nextCursor!, 2);
  assert.equal(page2.data.length, 2);
  assert.equal(page2.hasMore, false);
});

test("MEJORA 2.2: apelaciones diferenciadas por tipo permiten analysis_dispute y grade_dispute en misma entrega", async () => {
  const bus = new InMemoryJetStreamBus();
  const svc = new AppealsService(bus);

  const a1 = await svc.createAppeal({
    submissionId: "sub-99",
    studentId: "est-1",
    type: "analysis_dispute",
    reason: "El cambio de foco fue por corte de red."
  });
  assert.equal(a1.type, "analysis_dispute");

  // Una segunda apelación de distinto tipo (grade_dispute) sí está permitida
  const a2 = await svc.createAppeal({
    submissionId: "sub-99",
    studentId: "est-1",
    type: "grade_dispute",
    reason: "Solicito revisión del criterio de rúbrica #3."
  });
  assert.equal(a2.type, "grade_dispute");

  // Pero duplicar el MISMO tipo activo sigue bloqueado
  await assert.rejects(
    () =>
      svc.createAppeal({
        submissionId: "sub-99",
        studentId: "est-1",
        type: "grade_dispute",
        reason: "Duplicado del mismo tipo"
      }),
    /activa|duplicada/i
  );
});
