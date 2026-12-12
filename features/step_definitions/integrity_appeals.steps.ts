import assert from "node:assert/strict";
import { Given, When, Then } from "@cucumber/cucumber";
import type { NextLabWorld } from "../support/world.ts";

async function openSessionStep(world: NextLabWorld, role: string) {
  assert.ok(world.ctx.activity?.id, "No hay actividad actual para abrir sesión");
  const res = await world.request("POST", "/api/v1/integrity/sessions", {
    role,
    body: { activityId: world.ctx.activity.id }
  });
  if (res.status === 201 && res.body?.session) {
    world.ctx.session = res.body.session;
  }
}

When("el {string} abre una sesión trazable para la actividad actual", async function (this: NextLabWorld, role: string) {
  await openSessionStep(this, role);
});

When(
  "el {string} registra una traza {string} con duración {int} ms en la sesión actual",
  async function (this: NextLabWorld, role: string, type: string, durationMs: number) {
    assert.ok(this.ctx.session?.id, "No hay sesión activa");
    const res = await this.request("POST", `/api/v1/integrity/sessions/${this.ctx.session.id}/traces`, {
      role,
      body: { type, payload: { durationMs } }
    });
    assert.equal(res.status, 201);
  }
);

When(
  "el {string} sincroniza un lote offline de {int} trazas con identificadores {string}",
  async function (this: NextLabWorld, role: string, count: number, idsCsv: string) {
    assert.ok(this.ctx.session?.id, "No hay sesión activa");
    const ids = idsCsv.split(",").map((s) => s.trim()).filter(Boolean);
    assert.equal(ids.length, count);
    const events = ids.map((clientEventId, idx) => ({
      clientEventId,
      type: idx % 2 === 0 ? "tab_blur" : "window_focus",
      payload: { durationMs: 1200 + idx * 300 }
    }));
    const res = await this.request("POST", `/api/v1/integrity/sessions/${this.ctx.session.id}/traces/batch`, {
      role,
      body: { events }
    });
    this.ctx.batchResult = res.body;
  }
);

When(
  "el {string} reenvía el mismo lote offline con identificadores {string}",
  async function (this: NextLabWorld, role: string, idsCsv: string) {
    assert.ok(this.ctx.session?.id, "No hay sesión activa");
    const ids = idsCsv.split(",").map((s) => s.trim()).filter(Boolean);
    const events = ids.map((clientEventId, idx) => ({
      clientEventId,
      type: "tab_blur",
      payload: { durationMs: 1500 + idx * 100 }
    }));
    const res = await this.request("POST", `/api/v1/integrity/sessions/${this.ctx.session.id}/traces/batch`, {
      role,
      body: { events }
    });
    this.ctx.batchResult = res.body;
  }
);

Then(
  "el lote reporta {int} eventos aceptados y {int} duplicados ignorados",
  function (this: NextLabWorld, accepted: number, duplicatesIgnored: number) {
    assert.ok(this.ctx.batchResult, "No hay resultado de lote offline");
    assert.equal(this.ctx.batchResult.accepted, accepted);
    assert.equal(this.ctx.batchResult.duplicatesIgnored, duplicatesIgnored);
  }
);

When(
  "el {string} consulta las trazas paginadas de la sesión actual con cursor {int} y límite {int}",
  async function (this: NextLabWorld, role: string, cursor: number, limit: number) {
    assert.ok(this.ctx.session?.id, "No hay sesión activa");
    const res = await this.request(
      "GET",
      `/api/v1/integrity/sessions/${this.ctx.session.id}/traces?cursor=${cursor}&limit=${limit}`,
      { role }
    );
    this.ctx.paginatedTraces = res.body;
  }
);

Then(
  "la página devuelve {int} trazas con indicador de más páginas disponible",
  function (this: NextLabWorld, expectedCount: number) {
    assert.ok(this.ctx.paginatedTraces, "No hay respuesta paginada");
    assert.equal(this.ctx.paginatedTraces.data.length, expectedCount);
    assert.equal(this.ctx.paginatedTraces.hasMore, true);
    assert.ok(typeof this.ctx.paginatedTraces.nextCursor === "number");
  }
);

When(
  "el {string} registra una ráfaga rápida de {string} seguido de {string} de {int} caracteres",
  async function (this: NextLabWorld, role: string, firstType: string, secondType: string, charCount: number) {
    assert.ok(this.ctx.session?.id, "No hay sesión activa");
    const r1 = await this.request("POST", `/api/v1/integrity/sessions/${this.ctx.session.id}/traces`, {
      role,
      body: { type: firstType, payload: { durationMs: 3100 } }
    });
    assert.equal(r1.status, 201);
    const r2 = await this.request("POST", `/api/v1/integrity/sessions/${this.ctx.session.id}/traces`, {
      role,
      body: { type: secondType, payload: { charCount } }
    });
    assert.equal(r2.status, 201);
  }
);

When("el {string} cierra la sesión actual", async function (this: NextLabWorld, role: string) {
  assert.ok(this.ctx.session?.id, "No hay sesión activa");
  const res = await this.request("POST", `/api/v1/integrity/sessions/${this.ctx.session.id}/close`, { role });
  this.ctx.closeResult = res.body;
});

When("el {string} vuelve a cerrar la misma sesión actual", async function (this: NextLabWorld, role: string) {
  assert.ok(this.ctx.session?.id, "No hay sesión activa");
  const res = await this.request("POST", `/api/v1/integrity/sessions/${this.ctx.session.id}/close`, { role });
  this.ctx.closeResult = res.body;
});

Then("la verificación de la cadena SHA-256 de la sesión es válida", function (this: NextLabWorld) {
  assert.equal(this.ctx.closeResult?.chainVerification?.valid, true);
});

Then("el análisis heurístico exige revisión humana docente", function (this: NextLabWorld) {
  assert.ok(this.ctx.closeResult?.analysis, "No se generó análisis heurístico");
  assert.equal(this.ctx.closeResult.analysis.requiresHumanReview, true);
  assert.ok(this.ctx.closeResult.analysis.heuristicScore > 0);
});

Then("la sesión mantiene su estado {string} de forma idempotente", function (this: NextLabWorld, expectedStatus: string) {
  assert.equal(this.ctx.closeResult?.session?.status, expectedStatus);
});

Then("el análisis heurístico incluye la bandera {string}", function (this: NextLabWorld, flagCode: string) {
  const flags: Array<{ code: string }> = this.ctx.closeResult?.analysis?.flags ?? [];
  const found = flags.some((f) => f.code === flagCode);
  assert.equal(found, true, `Bandera "${flagCode}" no encontrada en ${JSON.stringify(flags)}`);
});

When(
  "el {string} intenta registrar una decisión docente con nota {int} sobre la entrega actual",
  async function (this: NextLabWorld, role: string, score: number) {
    await this.request("POST", "/api/v1/integrity/decisions", {
      role,
      body: {
        submissionId: this.ctx.submission.id,
        sessionId: this.ctx.session.id,
        score,
        rationale: "Intento no autorizado"
      }
    });
  }
);

When(
  "el {string} registra una decisión docente con nota {int} y fundamento {string}",
  async function (this: NextLabWorld, role: string, score: number, rationale: string) {
    const res = await this.request("POST", "/api/v1/integrity/decisions", {
      role,
      body: {
        submissionId: this.ctx.submission.id,
        sessionId: this.ctx.session.id,
        score,
        rationale
      }
    });
    this.ctx.decision = res.body?.decision;
  }
);

Then("la decisión docente queda auditada con puntaje {int}", function (this: NextLabWorld, expectedScore: number) {
  assert.ok(this.ctx.decision, "No se registró la decisión docente");
  assert.equal(this.ctx.decision.score, expectedScore);
  assert.ok(this.ctx.decision.reviewerId);
});

// Apelaciones formales
When(
  "el {string} presenta una apelación de tipo {string} con motivo {string}",
  async function (this: NextLabWorld, role: string, type: string, reason: string) {
    assert.ok(this.ctx.submission?.id, "No hay entrega actual para apelar");
    const res = await this.request("POST", "/api/v1/appeals", {
      role,
      body: {
        submissionId: this.ctx.submission.id,
        type,
        reason
      }
    });
    if (res.status === 201 && res.body?.appeal) {
      this.ctx.appeal = res.body.appeal;
      this.ctx.appealChain = res.body.chainVerification;
    }
  }
);

Then("la cadena de auditoría SHA-256 de la apelación es válida", function (this: NextLabWorld) {
  assert.equal(this.ctx.appealChain?.valid, true);
});

When(
  "el {string} intenta resolver su propia apelación actual con resultado {string} y nueva nota {int}",
  async function (this: NextLabWorld, role: string, outcome: string, newScore: number) {
    await this.request("POST", `/api/v1/appeals/${this.ctx.appeal.id}/resolve`, {
      role,
      body: { outcome, resolution: "Auto-aprobación indebida", newScore }
    });
  }
);

When(
  "el {string} resuelve la apelación actual con resultado {string}, nueva nota {int} y fundamento {string}",
  async function (this: NextLabWorld, role: string, outcome: string, newScore: number, resolution: string) {
    const res = await this.request("POST", `/api/v1/appeals/${this.ctx.appeal.id}/resolve`, {
      role,
      body: { outcome, newScore, resolution }
    });
    if (res.status === 200) {
      this.ctx.appeal = res.body.appeal;
      this.ctx.appealChain = res.body.chainVerification;
    }
  }
);

Then(
  "la apelación queda en estado {string} con nueva nota {int} y cadena SHA-256 válida",
  function (this: NextLabWorld, expectedStatus: string, expectedScore: number) {
    assert.equal(this.ctx.appeal?.status, expectedStatus);
    assert.equal(this.ctx.appeal?.newScore, expectedScore);
    assert.equal(this.ctx.appealChain?.valid, true);
  }
);

When(
  "el {string} intenta resolver nuevamente la apelación actual con resultado {string} y fundamento {string}",
  async function (this: NextLabWorld, role: string, outcome: string, resolution: string) {
    await this.request("POST", `/api/v1/appeals/${this.ctx.appeal.id}/resolve`, {
      role,
      body: { outcome, resolution }
    });
  }
);
