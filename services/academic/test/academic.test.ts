import test from "node:test";
import assert from "node:assert/strict";
import { AcademicService } from "../src/service.ts";

test("CP-02: importar dos veces la misma matrícula no duplica registros", () => {
  const svc = new AcademicService();
  const c = svc.createCourse({
    code: "SIS-501",
    name: "Ingeniería de Software",
    semester: "2026-II",
    section: "A",
    teacherId: "doc-1",
    teacherName: "Ing. Carlos Mendoza"
  });

  const first = svc.importEnrollments(c.id, ["est-1", "est-2"], "lote-01");
  const second = svc.importEnrollments(c.id, ["est-1", "est-2", "est-3"], "lote-02");

  assert.deepEqual(first, { added: 2, skippedDuplicates: 0 });
  assert.deepEqual(second, { added: 1, skippedDuplicates: 2 });
  assert.equal(svc.listEnrollments().length, 3);
});

test("RF-11 / ACAD-06: grant y revocación de co-docencia controla acceso por actividad", () => {
  const svc = new AcademicService();
  const c = svc.createCourse({
    code: "SIS-602",
    name: "Proyecto Integrador Intermedio II",
    semester: "2026-II",
    section: "A",
    teacherId: "doc-1",
    teacherName: "Ing. Carlos Mendoza"
  });
  const act = svc.createActivity({
    courseId: c.id,
    title: "Evaluación de Arquitectura",
    type: "examen",
    aiPolicy: "no_permitida",
    traceEnabled: true,
    deadline: "2026-12-30T23:59:00Z",
    rubricVersion: 1,
    instructions: "Diseñar contratos de eventos."
  });

  svc.grantCoTeaching(act.id, "codoc-1", ["review_traces", "grade"]);
  assert.equal(svc.hasCoTeachingAccess(act.id, "codoc-1"), true);

  svc.revokeCoTeaching(act.id, "codoc-1");
  assert.equal(svc.hasCoTeachingAccess(act.id, "codoc-1"), false);
});
