import assert from "node:assert/strict";
import { Given, Then } from "@cucumber/cucumber";
import type { NextLabWorld } from "../support/world.ts";

Given("que estoy autenticado como {string}", async function (this: NextLabWorld, role: string) {
  await this.loginAs(role);
  assert.ok(this.tokens[role], `Se esperaba un token JWT para el rol ${role}`);
});

Then("el sistema responde con código HTTP {int}", function (this: NextLabWorld, expectedStatus: number) {
  assert.ok(this.lastResult, "No existe respuesta HTTP registrada en el escenario");
  assert.equal(
    this.lastResult.status,
    expectedStatus,
    `Esperado HTTP ${expectedStatus}, recibido HTTP ${this.lastResult.status}. Cuerpo: ${this.lastResult.rawText}`
  );
});
