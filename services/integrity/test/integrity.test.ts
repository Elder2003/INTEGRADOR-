import test from "node:test";
import assert from "node:assert/strict";
import { InMemoryJetStreamBus } from "../../../packages/shared/src/eventBus.ts";
import { IntegrityService } from "../src/service.ts";

test("CP-01 / AUTH-09: rechaza apertura de sesión si el estudiante no está matriculado", () => {
  const bus = new InMemoryJetStreamBus();
  const svc = new IntegrityService(bus, {
    isEnrolled: (studentId, activityId) => studentId === "est-1" && activityId === "act-1",
    getActivityPolicy: () => "no_permitida"
  });

  assert.throws(
    () => svc.openSession({ studentId: "est-ajeno", activityId: "act-1" }),
    /no matriculado|acceso denegado/i
  );
});

test("CP-03 / TRC-02: doble cierre de sesión es idempotente y genera un único análisis", async () => {
  const bus = new InMemoryJetStreamBus();
  const svc = new IntegrityService(bus, {
    isEnrolled: () => true,
    getActivityPolicy: () => "no_permitida"
  });

  const ses = svc.openSession({ studentId: "est-1", activityId: "act-1" });
  svc.recordTrace(ses.id, "est-1", { type: "tab_blur", payload: { durationMs: 12000 } });
  svc.recordTrace(ses.id, "est-1", { type: "paste_action", payload: { charCount: 420 } });

  const first = await svc.closeSession(ses.id, "est-1");
  const second = await svc.closeSession(ses.id, "est-1");

  assert.equal(first.status, "closed");
  assert.equal(second.status, "closed");
  assert.equal(first.closedAt, second.closedAt);
  assert.equal(svc.listAnalysesBySession(ses.id).length, 1);
});

test("CP-09 / CP-10: política de IA contextualiza señales y fallo de IA no bloquea el cierre ni calificación", async () => {
  const bus = new InMemoryJetStreamBus();
  const svc = new IntegrityService(bus, {
    isEnrolled: () => true,
    getActivityPolicy: () => "permitida",
    requestAiSynthesis: async () => {
      throw new Error("AI service unavailable");
    }
  });

  const ses = svc.openSession({ studentId: "est-1", activityId: "act-practica" });
  svc.recordTrace(ses.id, "est-1", { type: "tab_blur", payload: { durationMs: 30000 } });
  svc.recordTrace(ses.id, "est-1", { type: "paste_action", payload: { charCount: 500 } });

  const closed = await svc.closeSession(ses.id, "est-1");
  assert.equal(closed.status, "closed");

  const analysis = svc.listAnalysesBySession(ses.id)[0];
  assert.equal(analysis.aiPolicyContext, "permitida");
  assert.equal(analysis.aiSynthesisStatus, "degraded");
  assert.equal(analysis.requiresHumanReview, true);

  // El docente puede registrar decisión fundada aunque IA esté caída
  const decision = svc.recordTeacherDecision({
    submissionId: "sub-1",
    sessionId: ses.id,
    reviewerId: "doc-1",
    score: 88,
    rationale: "El estudiante explicó su solución en defensa breve; el uso de IA estaba permitido."
  });
  assert.equal(decision.version, 1);
  assert.equal(decision.score, 88);
});
