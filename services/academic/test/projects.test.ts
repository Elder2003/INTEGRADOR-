import test from "node:test";
import assert from "node:assert/strict";
import { ProjectsAndDefenseService } from "../src/projectsService.ts";

test("PRJ-01..03: investigación por etapas controla publicación, entrega única y calificación", () => {
  const svc = new ProjectsAndDefenseService();
  const st1 = svc.createStage({
    activityId: "act-inv-1",
    title: "Etapa 1: Planteamiento y Marco Teórico",
    order: 1,
    published: true,
    open: true
  });
  const st2 = svc.createStage({
    activityId: "act-inv-1",
    title: "Etapa 2: Implementación (borrador)",
    order: 2,
    published: false,
    open: false
  });

  // Estudiante solo ve etapas publicadas
  assert.equal(svc.listStages("act-inv-1", "estudiante").length, 1);
  assert.equal(svc.listStages("act-inv-1", "docente").length, 2);

  // Entrega válida en etapa abierta
  const sub = svc.submitStage({
    stageId: st1.id,
    studentId: "est-1",
    summary: "Documento de marco teórico v1"
  });
  assert.equal(sub.stageId, st1.id);

  // Doble entrega en misma etapa rechazada
  assert.throws(
    () => svc.submitStage({ stageId: st1.id, studentId: "est-1", summary: "Duplicada" }),
    /ya existe una entrega/i
  );

  // Entrega en etapa cerrada rechazada
  assert.throws(
    () => svc.submitStage({ stageId: st2.id, studentId: "est-1", summary: "Cerrada" }),
    /cerrada|no publicada/i
  );

  const graded = svc.gradeStageSubmission(sub.id, "doc-1", 92, "Marco teórico sólido con citas APA.");
  assert.equal(graded.score, 92);
});

test("GIT-01/02: validación de repositorio Git acepta HTTPS público y bloquea SSRF/redes privadas", () => {
  const svc = new ProjectsAndDefenseService();

  const ok = svc.registerGitSubmission({
    activityId: "act-git-1",
    studentId: "est-1",
    repoUrl: "https://github.com/unifranz-sistemas/nextlab-demo.git",
    branch: "main"
  });
  assert.equal(ok.status, "analyzed");
  assert.ok(ok.report.checksPassed >= 3);

  // Bloqueo SSRF / localhost / IP privada / esquema file://
  const badUrls = [
    "http://localhost:8080/internal.git",
    "http://127.0.0.1/secret.git",
    "http://169.254.169.254/latest/meta-data",
    "http://192.168.1.10/repo.git",
    "file:///etc/passwd"
  ];
  for (const url of badUrls) {
    assert.throws(
      () => svc.registerGitSubmission({ activityId: "act-git-1", studentId: "est-1", repoUrl: url, branch: "main" }),
      /SSRF|no permitido|HTTPS/i
    );
  }
});

test("DEF-01/02: agendamiento y calificación auditada de defensa oral", () => {
  const svc = new ProjectsAndDefenseService();
  const turn = svc.scheduleDefense({
    activityId: "act-def-1",
    studentId: "est-1",
    scheduledAt: "2026-12-20T15:00:00Z",
    room: "Laboratorio 304 — UNIFRANZ Cochabamba"
  });
  assert.equal(turn.status, "scheduled");

  const graded = svc.gradeDefense(turn.id, "doc-1", 95, "Dominio técnico sobresaliente en defensa.");
  assert.equal(graded.score, 95);
  assert.equal(graded.auditHistory.length, 1);
});
