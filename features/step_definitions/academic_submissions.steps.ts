import assert from "node:assert/strict";
import { Given, When, Then } from "@cucumber/cucumber";
import type { NextLabWorld } from "../support/world.ts";

When(
  "el {string} intenta crear una actividad titulada {string} en el curso {string}",
  async function (this: NextLabWorld, role: string, title: string, courseId: string) {
    await this.request("POST", "/api/v1/academic/activities", {
      role,
      body: { courseId, title }
    });
  }
);

async function createActivityStep(
  world: NextLabWorld,
  role: string,
  title: string,
  courseId: string,
  aiPolicy: string,
  deadline: string
) {
  const res = await world.request("POST", "/api/v1/academic/activities", {
    role,
    body: {
      courseId,
      title,
      type: "examen",
      aiPolicy,
      traceEnabled: true,
      deadline,
      instructions: `Instrucciones automatizadas BDD para ${title}`
    }
  });
  if (res.status === 201 && res.body?.activity) {
    world.ctx.activity = res.body.activity;
  }
}

Given(
  "que el {string} crea una actividad titulada {string} en el curso {string} con política de IA {string} y fecha límite {string}",
  async function (this: NextLabWorld, role: string, title: string, courseId: string, aiPolicy: string, deadline: string) {
    await createActivityStep(this, role, title, courseId, aiPolicy, deadline);
    assert.equal(this.lastResult?.status, 201);
  }
);

When(
  "el {string} crea una actividad titulada {string} en el curso {string} con política de IA {string} y fecha límite {string}",
  async function (this: NextLabWorld, role: string, title: string, courseId: string, aiPolicy: string, deadline: string) {
    await createActivityStep(this, role, title, courseId, aiPolicy, deadline);
  }
);

Then("la actividad creada queda disponible en el catálogo académico", async function (this: NextLabWorld) {
  assert.ok(this.ctx.activity?.id, "No hay actividad creada en el contexto");
  const res = await this.request("GET", "/api/v1/academic/courses", { role: "docente" });
  assert.equal(res.status, 200);
  const found = (res.body.activities as Array<{ id: string }>).some((a) => a.id === this.ctx.activity.id);
  assert.equal(found, true, "La actividad creada no apareció en /api/v1/academic/courses");
});

When(
  "el {string} importa la matrícula del curso {string} con los estudiantes {string}",
  async function (this: NextLabWorld, role: string, courseId: string, csvList: string) {
    const studentIds = csvList.split(",").map((s) => s.trim()).filter(Boolean);
    const res = await this.request("POST", "/api/v1/admin/enrollments/import", {
      role,
      body: { courseId, studentIds }
    });
    this.ctx.enrollmentSummary = res.body?.summary;
  }
);

Then(
  "el resumen de importación registra {int} nuevos matriculados y {int} duplicados omitidos",
  function (this: NextLabWorld, added: number, skippedDuplicates: number) {
    assert.ok(this.ctx.enrollmentSummary, "No se recibió resumen de importación");
    assert.equal(this.ctx.enrollmentSummary.added, added);
    assert.equal(this.ctx.enrollmentSummary.skippedDuplicates, skippedDuplicates);
  }
);

When(
  "el {string} intenta otorgar permisos de co-docencia en la actividad {string}",
  async function (this: NextLabWorld, role: string, activityId: string) {
    await this.request("POST", "/api/v1/academic/grants", {
      role,
      body: { activityId, userId: "codoc-1", permissions: ["review_traces"] }
    });
  }
);

When(
  "el {string} otorga co-docencia al usuario {string} en la actividad {string} con permisos {string}",
  async function (this: NextLabWorld, role: string, userId: string, activityId: string, permsCsv: string) {
    const permissions = permsCsv.split(",").map((p) => p.trim()).filter(Boolean);
    const res = await this.request("POST", "/api/v1/academic/grants", {
      role,
      body: { activityId, userId, permissions }
    });
    this.ctx.grant = res.body?.grant;
  }
);

Then("el permiso de co-docencia contiene el permiso {string}", function (this: NextLabWorld, expectedPerm: string) {
  assert.ok(this.ctx.grant, "No se recibió objeto grant");
  assert.equal(this.ctx.grant.active, true);
  assert.ok(
    Array.isArray(this.ctx.grant.permissions) && this.ctx.grant.permissions.includes(expectedPerm),
    `Permiso esperado "${expectedPerm}" no encontrado en ${JSON.stringify(this.ctx.grant.permissions)}`
  );
});

async function submitWorkStep(
  world: NextLabWorld,
  role: string,
  fileName: string,
  content: string
) {
  assert.ok(world.ctx.activity?.id, "No hay actividad actual para enviar entrega");
  if (world.ctx.submission?.versions?.length) {
    const prev = world.ctx.submission.versions[world.ctx.submission.versions.length - 1];
    world.ctx.previousSha256 = prev.sha256;
  }
  const res = await world.request("POST", "/api/v1/submissions", {
    role,
    body: {
      activityId: world.ctx.activity.id,
      fileName,
      content
    }
  });
  if (res.status === 201 && res.body?.submission) {
    world.ctx.submission = res.body.submission;
  }
}

When(
  "el {string} envía la entrega {string} con contenido {string} para la actividad actual",
  async function (this: NextLabWorld, role: string, fileName: string, content: string) {
    await submitWorkStep(this, role, fileName, content);
  }
);

Then(
  "la entrega tiene versión actual {int} con huella SHA-256 válida y estado a tiempo",
  function (this: NextLabWorld, expectedVersion: number) {
    const sub = this.ctx.submission;
    assert.ok(sub, "No hay entrega registrada");
    assert.equal(sub.currentVersion, expectedVersion);
    const latest = sub.versions[sub.versions.length - 1];
    assert.match(latest.sha256, /^[a-f0-9]{64}$/);
    assert.equal(latest.isLate, false);
  }
);

Then(
  "la entrega tiene versión actual {int} con huella SHA-256 diferente a la versión anterior",
  function (this: NextLabWorld, expectedVersion: number) {
    const sub = this.ctx.submission;
    assert.ok(sub, "No hay entrega registrada");
    assert.equal(sub.currentVersion, expectedVersion);
    const latest = sub.versions[sub.versions.length - 1];
    assert.match(latest.sha256, /^[a-f0-9]{64}$/);
    assert.notEqual(latest.sha256, this.ctx.previousSha256);
  }
);

Then("la última versión de la entrega queda marcada como tardía", function (this: NextLabWorld) {
  const sub = this.ctx.submission;
  assert.ok(sub, "No hay entrega registrada");
  const latest = sub.versions[sub.versions.length - 1];
  assert.equal(latest.isLate, true);
});
