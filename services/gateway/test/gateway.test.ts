import test from "node:test";
import assert from "node:assert/strict";
import { createGatewayServer } from "../src/server.ts";

test("E2E-01/02/03 HTTP Gateway: flujo completo autenticado, RBAC, trazabilidad, decisión, apelación y RAG ACL", async () => {
  const server = createGatewayServer();
  await new Promise<void>((resolve) => server.listen(0, resolve));
  const addr = server.address();
  const port = typeof addr === "object" && addr ? addr.port : 4000;
  const base = `http://127.0.0.1:${port}`;

  try {
    // 1. Health check de los 8 microservicios
    const healthRes = await fetch(`${base}/api/v1/health`);
    assert.equal(healthRes.status, 200);
    const health = await healthRes.json();
    assert.equal(health.services.length, 8);

    // 2. Ruta protegida sin token -> 401 (AUTH-08)
    const unauth = await fetch(`${base}/api/v1/academic/courses`);
    assert.equal(unauth.status, 401);

    // 3. Login estudiante
    const loginEst = await fetch(`${base}/api/v1/identity/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ role: "estudiante" })
    }).then((r) => r.json());
    assert.ok(loginEst.token);

    // 4. Estudiante no puede crear actividad -> 403 (AUTH-08)
    const forbiddenAct = await fetch(`${base}/api/v1/academic/activities`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${loginEst.token}`
      },
      body: JSON.stringify({ courseId: "cur-sis-602", title: "Hack" })
    });
    assert.equal(forbiddenAct.status, 403);

    // 5. Abrir sesión, registrar traza, entregar y cerrar sesión
    const sesRes = await fetch(`${base}/api/v1/integrity/sessions`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${loginEst.token}` },
      body: JSON.stringify({ activityId: "act-examen-arch" })
    }).then((r) => r.json());
    const sessionId = sesRes.session.id;

    await fetch(`${base}/api/v1/integrity/sessions/${sessionId}/traces`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${loginEst.token}` },
      body: JSON.stringify({ type: "tab_blur", payload: { durationMs: 5500 } })
    });

    const subRes = await fetch(`${base}/api/v1/submissions`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${loginEst.token}` },
      body: JSON.stringify({
        activityId: "act-examen-arch",
        fileName: "outbox_design.md",
        content: "Diseño del patrón Outbox transaccional con NATS JetStream y clave idempotente."
      })
    }).then((r) => r.json());
    assert.equal(subRes.submission.currentVersion, 1);

    const closeRes = await fetch(`${base}/api/v1/integrity/sessions/${sessionId}/close`, {
      method: "POST",
      headers: { Authorization: `Bearer ${loginEst.token}` }
    }).then((r) => r.json());
    assert.equal(closeRes.chainVerification.valid, true);
    assert.ok(closeRes.analysis.heuristicScore > 0);

    // 6. RAG ACL: estudiante NO puede ver rúbrica privada docente
    const ragEst = await fetch(`${base}/api/v1/ai/rag/query`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${loginEst.token}` },
      body: JSON.stringify({ question: "Criterios privados calificación docente SIS-602" })
    }).then((r) => r.json());
    assert.equal(ragEst.abstained, true);

    // 7. Login docente -> califica y resuelve apelación
    const loginDoc = await fetch(`${base}/api/v1/identity/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ role: "docente" })
    }).then((r) => r.json());

    const decRes = await fetch(`${base}/api/v1/integrity/decisions`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${loginDoc.token}` },
      body: JSON.stringify({
        submissionId: subRes.submission.id,
        sessionId,
        score: 78,
        rationale: "Explica correctamente Outbox; se sugiere detallar DLQ."
      })
    });
    assert.equal(decRes.status, 201);

    // 8. Estudiante apela y docente resuelve
    const appealRes = await fetch(`${base}/api/v1/appeals`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${loginEst.token}` },
      body: JSON.stringify({
        submissionId: subRes.submission.id,
        reason: "Se incluyó sección de DLQ en el anexo de la entrega."
      })
    }).then((r) => r.json());
    assert.equal(appealRes.chainVerification.valid, true);

    const resolvedRes = await fetch(`${base}/api/v1/appeals/${appealRes.appeal.id}/resolve`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${loginDoc.token}` },
      body: JSON.stringify({
        outcome: "rectified",
        resolution: "Verificado en versión 1; se rectifica nota a 86.",
        newScore: 86
      })
    }).then((r) => r.json());
    assert.equal(resolvedRes.appeal.status, "rectified");
    assert.equal(resolvedRes.chainVerification.valid, true);

    // 9. Nuevos endpoints v2 finales: percentiles, problemática interdisciplinaria, Git SSRF, batch offline, CSV y CI status
    const pct = await fetch(`${base}/api/v1/insights/percentiles`, {
      headers: { Authorization: `Bearer ${loginDoc.token}` }
    }).then((r) => r.json());
    assert.equal(pct.privacyPreserving, true);
    assert.equal(pct.diagnosticBaseline2026.studentsEvaluated, 42);

    const inter = await fetch(`${base}/api/v1/ai/interdisciplinary`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${loginDoc.token}` },
      body: JSON.stringify({ problem: "Sistema de gestión hospitalaria en Cochabamba" })
    }).then((r) => r.json());
    assert.equal(inter.proposedModules.length, 3);

    const gitSsrf = await fetch(`${base}/api/v1/projects/git`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${loginEst.token}` },
      body: JSON.stringify({ repoUrl: "http://127.0.0.1:8080/internal.git", branch: "main" })
    });
    assert.equal(gitSsrf.status, 400);

    const gitOk = await fetch(`${base}/api/v1/projects/git`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${loginEst.token}` },
      body: JSON.stringify({ repoUrl: "https://github.com/Elder2003/INTEGRADOR-.git", branch: "main" })
    });
    assert.equal(gitOk.status, 201);

    const csvRes = await fetch(`${base}/api/v1/insights/export.csv`, {
      headers: { Authorization: `Bearer ${loginDoc.token}` }
    });
    assert.equal(csvRes.status, 200);
    const csvText = await csvRes.text();
    assert.match(csvText, /session_id,activity_id,student_id/);

    const ciRes = await fetch(`${base}/api/v1/ci/status`, {
      headers: { Authorization: `Bearer ${loginDoc.token}` }
    });
    assert.equal(ciRes.status, 200);
  } finally {
    server.close();
  }
});
