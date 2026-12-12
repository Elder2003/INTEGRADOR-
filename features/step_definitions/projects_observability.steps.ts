import assert from "node:assert/strict";
import { When, Then } from "@cucumber/cucumber";
import type { NextLabWorld } from "../support/world.ts";

When("un cliente anónimo consulta el endpoint de salud del sistema", async function (this: NextLabWorld) {
  const res = await this.request("GET", "/api/v1/health");
  this.ctx.health = res.body;
});

Then(
  "el sistema reporta {int} microservicios activos sobre arquitectura {string}",
  function (this: NextLabWorld, count: number, arch: string) {
    assert.equal(this.ctx.health?.status, "ok");
    assert.equal(this.ctx.health?.architecture, arch);
    assert.equal(this.ctx.health?.services?.length, count);
  }
);

When(
  "el {string} registra una entrega Git con URL {string} y rama {string}",
  async function (this: NextLabWorld, role: string, repoUrl: string, branch: string) {
    const res = await this.request("POST", "/api/v1/projects/git", {
      role,
      body: { activityId: "act-examen-arch", repoUrl, branch }
    });
    this.ctx.gitSubmission = res.body?.gitSubmission;
  }
);

Then(
  "el análisis del repositorio Git reporta host {string} en estado {string}",
  function (this: NextLabWorld, expectedHost: string, expectedStatus: string) {
    assert.ok(this.ctx.gitSubmission, "No hay registro de entrega Git");
    assert.equal(this.ctx.gitSubmission.status, expectedStatus);
    assert.equal(this.ctx.gitSubmission.report?.host, expectedHost);
  }
);

When(
  "el {string} envía el avance de la etapa {string} con resumen {string}",
  async function (this: NextLabWorld, role: string, stageId: string, summary: string) {
    const res = await this.request("POST", "/api/v1/projects/stages/submit", {
      role,
      body: { stageId, summary }
    });
    if (res.status === 201) {
      this.ctx.stageSubmission = res.body.stageSubmission;
    }
  }
);

When(
  "el {string} consulta el resumen de proyectos y califica la primera defensa oral con puntaje {int} y fundamento {string}",
  async function (this: NextLabWorld, role: string, score: number, rationale: string) {
    const overview = await this.request("GET", "/api/v1/projects/overview", { role });
    assert.equal(overview.status, 200);
    const firstDefense = overview.body?.defenses?.[0];
    assert.ok(firstDefense?.id, "No hay defensas orales programadas");

    const res = await this.request("POST", "/api/v1/projects/defenses/grade", {
      role,
      body: { turnId: firstDefense.id, score, rationale }
    });
    this.ctx.gradedDefense = res.body?.defense;
  }
);

Then("la defensa oral queda calificada con puntaje {int}", function (this: NextLabWorld, expectedScore: number) {
  assert.ok(this.ctx.gradedDefense, "No se recibió la defensa calificada");
  assert.equal(this.ctx.gradedDefense.status, "graded");
  assert.equal(this.ctx.gradedDefense.score, expectedScore);
});

When("el {string} consulta los percentiles anonimizados del curso", async function (this: NextLabWorld, role: string) {
  const res = await this.request("GET", "/api/v1/insights/percentiles", { role });
  this.ctx.percentiles = res.body;
});

Then(
  "la respuesta de percentiles preserva privacidad e incluye línea base de {int} estudiantes",
  function (this: NextLabWorld, expectedBaselineCount: number) {
    assert.equal(this.ctx.percentiles?.privacyPreserving, true);
    assert.equal(this.ctx.percentiles?.diagnosticBaseline2026?.studentsEvaluated, expectedBaselineCount);
  }
);

When("el {string} consulta el dashboard de proyecciones CQRS", async function (this: NextLabWorld, role: string) {
  const res = await this.request("GET", "/api/v1/insights/dashboard", { role });
  this.ctx.dashboard = res.body;
});

Then("el dashboard reporta conteos consistentes de cursos y actividades", function (this: NextLabWorld) {
  assert.ok(this.ctx.dashboard?.counts?.courses >= 2);
  assert.ok(this.ctx.dashboard?.counts?.activities >= 2);
  assert.ok(Array.isArray(this.ctx.dashboard?.projection?.recentEvents));
});

When("el {string} exporta el reporte CSV de revisión docente", async function (this: NextLabWorld, role: string) {
  const res = await this.request("GET", "/api/v1/insights/export.csv", { role });
  this.ctx.csvText = res.rawText;
});

Then("el archivo CSV contiene la cabecera estándar de sesiones y puntajes heurísticos", function (this: NextLabWorld) {
  assert.match(this.ctx.csvText, /^session_id,activity_id,student_id,heuristic_score,ai_policy,requires_human_review/);
});
