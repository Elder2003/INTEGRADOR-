# language: es
@apelaciones @auditoria @e2e
Característica: Apelaciones formales, prevención de duplicados y rectificación auditada
  Como estudiante y docente de UNIFRANZ
  Quiero gestionar apelaciones formales con cadena de auditoría SHA-256 y rectificación idempotente
  Para asegurar transparencia, debido proceso y trazabilidad ante disputas de calificación

  Escenario: Ciclo completo de apelación, bloqueo de duplicados y rectificación docente (CP-05)
    Dado que estoy autenticado como "docente"
    Y que estoy autenticado como "estudiante"
    Y el "docente" crea una actividad titulada "Evaluación Apelable BDD" en el curso "cur-sis-602" con política de IA "con_declaracion" y fecha límite "2026-12-30T23:59:00Z"
    Y el "estudiante" envía la entrega "entrega_apelable.md" con contenido "Diseño detallado con anexos DLQ y métricas de reintentos" para la actividad actual
    Cuando el "estudiante" presenta una apelación de tipo "grade_dispute" con motivo "Los anexos de DLQ no fueron considerados en la calificación inicial"
    Entonces el sistema responde con código HTTP 201
    Y la cadena de auditoría SHA-256 de la apelación es válida
    Cuando el "estudiante" presenta una apelación de tipo "grade_dispute" con motivo "Intento duplicado sobre la misma entrega"
    Entonces el sistema responde con código HTTP 400
    Cuando el "estudiante" intenta resolver su propia apelación actual con resultado "rectified" y nueva nota 100
    Entonces el sistema responde con código HTTP 403
    Cuando el "docente" resuelve la apelación actual con resultado "rectified", nueva nota 91 y fundamento "Se verificaron los anexos DLQ en la versión 1"
    Entonces el sistema responde con código HTTP 200
    Y la apelación queda en estado "rectified" con nueva nota 91 y cadena SHA-256 válida
    Cuando el "docente" intenta resolver nuevamente la apelación actual con resultado "confirmed" y fundamento "Segundo intento"
    Entonces el sistema responde con código HTTP 400
