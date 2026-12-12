import test from "node:test";
import assert from "node:assert/strict";
import { AdminService } from "../src/adminService.ts";

test("ADM-01..07: CRUD de carreras/materias, plantillas de formato y firma HMAC de webhooks", () => {
  const svc = new AdminService();

  const career = svc.createCareer({ code: "IS-CBBA", name: "Ingeniería de Sistemas" });
  assert.equal(career.code, "IS-CBBA");

  // Código duplicado rechazado
  assert.throws(() => svc.createCareer({ code: "IS-CBBA", name: "Duplicada" }), /duplicado/i);

  const subject = svc.createSubject({
    careerId: career.id,
    code: "SIS-602",
    name: "Proyecto Integrador Intermedio II",
    semester: 6
  });
  assert.equal(subject.semester, 6);

  const tpl = svc.createFormatTemplate({
    name: "Informe UNIFRANZ Estándar",
    allowedExtensions: [".pdf", ".docx", ".md"],
    minPages: 2,
    maxPages: 120
  });
  assert.equal(tpl.minPages, 2);

  const wh = svc.registerWebhook({
    url: "https://hooks.unifranz.edu.bo/nextlab",
    events: ["appeals.appeal.resolved"],
    secret: "whsec_unifranz_2026"
  });
  const sig = svc.signWebhookPayload(wh.id, { event: "appeals.appeal.resolved", id: "ap-1" });
  assert.equal(sig.length, 64);
  assert.equal(svc.verifyWebhookSignature(wh.id, { event: "appeals.appeal.resolved", id: "ap-1" }, sig), true);
  assert.equal(svc.verifyWebhookSignature(wh.id, { event: "tampered" }, sig), false);
});
