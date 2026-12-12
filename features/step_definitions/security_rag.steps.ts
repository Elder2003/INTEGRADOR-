import assert from "node:assert/strict";
import { When, Then } from "@cucumber/cucumber";
import type { NextLabWorld } from "../support/world.ts";

When("un cliente anónimo solicita el listado de cursos académicos", async function (this: NextLabWorld) {
  await this.request("GET", "/api/v1/academic/courses");
});

When("el {string} consulta al RAG {string}", async function (this: NextLabWorld, role: string, question: string) {
  const res = await this.request("POST", "/api/v1/ai/rag/query", {
    role,
    body: { question }
  });
  this.ctx.ragResult = res.body;
});

Then("el asistente RAG se abstiene de responder sin exponer documentos privados", function (this: NextLabWorld) {
  assert.ok(this.ctx.ragResult, "No hay resultado RAG");
  assert.equal(this.ctx.ragResult.abstained, true);
  assert.equal(this.ctx.ragResult.citations.length, 0);
});

Then("el asistente RAG responde con citas respaldadas que incluyen {string}", function (this: NextLabWorld, expectedTitle: string) {
  assert.ok(this.ctx.ragResult, "No hay resultado RAG");
  assert.equal(this.ctx.ragResult.abstained, false);
  const citations: Array<{ title: string }> = this.ctx.ragResult.citations ?? [];
  assert.ok(
    citations.some((c) => c.title.includes(expectedTitle)),
    `No se encontró cita con "${expectedTitle}" en ${JSON.stringify(citations)}`
  );
});

When(
  "el {string} intenta ingerir un documento RAG curricular titulado {string}",
  async function (this: NextLabWorld, role: string, title: string) {
    await this.request("POST", "/api/v1/ai/rag/documents", {
      role,
      body: { title, scope: "curricular", content: "Contenido no autorizado" }
    });
  }
);

When(
  "el {string} ingiere un documento RAG curricular titulado {string} con contenido {string}",
  async function (this: NextLabWorld, role: string, title: string, content: string) {
    await this.request("POST", "/api/v1/ai/rag/documents", {
      role,
      body: { title, scope: "curricular", content }
    });
  }
);

When(
  "el {string} solicita una propuesta interdisciplinaria para la problemática {string}",
  async function (this: NextLabWorld, role: string, problem: string) {
    const res = await this.request("POST", "/api/v1/ai/interdisciplinary", {
      role,
      body: { problem }
    });
    this.ctx.interdisciplinary = res.body;
  }
);

Then(
  "la propuesta interdisciplinaria devuelve {int} módulos articulados con la malla UNIFRANZ",
  function (this: NextLabWorld, expectedModules: number) {
    assert.ok(this.ctx.interdisciplinary, "No hay propuesta interdisciplinaria");
    assert.equal(this.ctx.interdisciplinary.proposedModules.length, expectedModules);
  }
);
