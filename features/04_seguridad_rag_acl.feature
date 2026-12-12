# language: es
@seguridad @rag @acl @e2e
Característica: Seguridad JWT/RBAC y asistencia curricular RAG con pre-filtro ACL
  Como responsable de seguridad académica en NextLab v2
  Quiero garantizar autenticación JWT obligatoria, aislamiento ACL antes de recuperación RAG y abstención sin respaldo
  Para evitar fugas de rúbricas privadas docentes y alucinaciones sin citas

  Escenario: Acceso a rutas protegidas sin token JWT es rechazado (AUTH-08)
    Cuando un cliente anónimo solicita el listado de cursos académicos
    Entonces el sistema responde con código HTTP 401

  Escenario: Aislamiento RAG con pre-filtro ACL protege la rúbrica privada docente (CP-12)
    Dado que estoy autenticado como "estudiante"
    Y que estoy autenticado como "docente"
    Cuando el "estudiante" consulta al RAG "Criterios privados de calificación docente SIS-602"
    Entonces el sistema responde con código HTTP 200
    Y el asistente RAG se abstiene de responder sin exponer documentos privados
    Cuando el "docente" consulta al RAG "Criterios privados de calificación docente SIS-602"
    Entonces el sistema responde con código HTTP 200
    Y el asistente RAG responde con citas respaldadas que incluyen "Rúbrica Privada Docente"

  Escenario: Abstención sin respaldo documental (CP-11) y control RBAC en ingesta RAG
    Dado que estoy autenticado como "estudiante"
    Y que estoy autenticado como "docente"
    Cuando el "estudiante" consulta al RAG "Receta culinaria medieval de fermentación volcánica"
    Entonces el sistema responde con código HTTP 200
    Y el asistente RAG se abstiene de responder sin exponer documentos privados
    Cuando el "estudiante" intenta ingerir un documento RAG curricular titulado "Documento no autorizado"
    Entonces el sistema responde con código HTTP 403
    Cuando el "docente" ingiere un documento RAG curricular titulado "Guía BDD Cucumber UNIFRANZ" con contenido "Cucumber valida escenarios Gherkin automatizados dentro del pipeline Jenkins de NextLab v2"
    Entonces el sistema responde con código HTTP 201
    Cuando el "estudiante" consulta al RAG "Cucumber escenarios Gherkin pipeline Jenkins"
    Entonces el sistema responde con código HTTP 200
    Y el asistente RAG responde con citas respaldadas que incluyen "Guía BDD Cucumber UNIFRANZ"

  Escenario: Generador de problemática interdisciplinaria basado en malla curricular
    Dado que estoy autenticado como "docente"
    Cuando el "docente" solicita una propuesta interdisciplinaria para la problemática "Trazabilidad de historias clínicas en hospitales de Cochabamba"
    Entonces el sistema responde con código HTTP 200
    Y la propuesta interdisciplinaria devuelve 3 módulos articulados con la malla UNIFRANZ
