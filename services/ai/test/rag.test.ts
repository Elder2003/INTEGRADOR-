import test from "node:test";
import assert from "node:assert/strict";
import { AiRagService } from "../src/service.ts";

test("CP-11: consulta RAG sin respaldo documental se abstiene sin inventar fuentes", () => {
  const svc = new AiRagService();
  svc.ingestDocument({
    id: "doc-1",
    title: "Guía de Normalización de Bases de Datos",
    scope: "curricular",
    courseId: null,
    version: 1,
    content: "La tercera forma normal elimina dependencias transitivas entre atributos no clave."
  });

  const res = svc.query({
    question: "¿Cuál es el reglamento de becas deportivas 2026?",
    role: "estudiante",
    allowedCourseIds: ["cur-1"]
  });

  assert.equal(res.abstained, true);
  assert.equal(res.citations.length, 0);
  assert.match(res.answer, /no existe respaldo documental|abstención/i);
});

test("CP-12: pre-filtro ACL impide que un estudiante o docente ajeno recupere rúbricas privadas de otro curso", () => {
  const svc = new AiRagService();
  svc.ingestDocument({
    id: "doc-priv",
    title: "Rúbrica Privada Examen Final — Curso B",
    scope: "docente",
    courseId: "cur-B",
    version: 1,
    content: "Clave de solución secreta del examen final de algoritmos del Curso B: usar Dijkstra con heap."
  });

  const resUnauthorized = svc.query({
    question: "Clave de solución examen final Dijkstra",
    role: "estudiante",
    allowedCourseIds: ["cur-A"]
  });
  assert.equal(resUnauthorized.abstained, true);
  assert.equal(resUnauthorized.citations.length, 0);

  const resAuthorized = svc.query({
    question: "Clave de solución examen final Dijkstra",
    role: "docente",
    allowedCourseIds: ["cur-B"]
  });
  assert.equal(resAuthorized.abstained, false);
  assert.equal(resAuthorized.citations[0].documentId, "doc-priv");
});
