# language: es
@trazabilidad @integridad @e2e
Característica: Trazabilidad criptográfica SHA-256, sincronización offline y revisión docente
  Como sistema de integridad académica NextLab v2
  Quiero registrar trazas encadenadas con SHA-256, soportar sincronización offline idempotente y análisis heurístico reproducible
  Para respaldar la decisión humana del docente sin calificaciones automáticas opacas

  Escenario: Sesión trazable completa con verificación SHA-256 (CP-07) y cierre idempotente (CP-03)
    Dado que estoy autenticado como "docente"
    Y que estoy autenticado como "estudiante"
    Y el "docente" crea una actividad titulada "Examen Trazable BDD" en el curso "cur-sis-602" con política de IA "no_permitida" y fecha límite "2026-12-30T23:59:00Z"
    Cuando el "estudiante" abre una sesión trazable para la actividad actual
    Entonces el sistema responde con código HTTP 201
    Cuando el "estudiante" registra una traza "tab_blur" con duración 4800 ms en la sesión actual
    Y el "estudiante" cierra la sesión actual
    Entonces el sistema responde con código HTTP 200
    Y la verificación de la cadena SHA-256 de la sesión es válida
    Y el análisis heurístico exige revisión humana docente
    Cuando el "estudiante" vuelve a cerrar la misma sesión actual
    Entonces el sistema responde con código HTTP 200
    Y la sesión mantiene su estado "closed" de forma idempotente

  Escenario: Sincronización de lote offline idempotente (TRC-05) y paginación cursor-based
    Dado que estoy autenticado como "docente"
    Y que estoy autenticado como "estudiante"
    Y el "docente" crea una actividad titulada "Examen Offline BDD" en el curso "cur-sis-602" con política de IA "con_declaracion" y fecha límite "2026-12-30T23:59:00Z"
    Y el "estudiante" abre una sesión trazable para la actividad actual
    Cuando el "estudiante" sincroniza un lote offline de 3 trazas con identificadores "evt-off-1,evt-off-2,evt-off-3"
    Entonces el sistema responde con código HTTP 200
    Y el lote reporta 3 eventos aceptados y 0 duplicados ignorados
    Cuando el "estudiante" reenvía el mismo lote offline con identificadores "evt-off-1,evt-off-2,evt-off-4"
    Entonces el sistema responde con código HTTP 200
    Y el lote reporta 1 eventos aceptados y 2 duplicados ignorados
    Cuando el "estudiante" consulta las trazas paginadas de la sesión actual con cursor 0 y límite 2
    Entonces el sistema responde con código HTTP 200
    Y la página devuelve 2 trazas con indicador de más páginas disponible

  Escenario: Detección temporal de ráfaga cambio de foco a pegado y decisión docente auditada
    Dado que estoy autenticado como "docente"
    Y que estoy autenticado como "estudiante"
    Y el "docente" crea una actividad titulada "Evaluación Ráfaga Temporal BDD" en el curso "cur-sis-602" con política de IA "no_permitida" y fecha límite "2026-12-30T23:59:00Z"
    Y el "estudiante" abre una sesión trazable para la actividad actual
    Y el "estudiante" envía la entrega "respuesta_examen.md" con contenido "Respuesta sujeta a análisis de ráfaga temporal" para la actividad actual
    Cuando el "estudiante" registra una ráfaga rápida de "tab_blur" seguido de "paste_action" de 320 caracteres
    Y el "estudiante" cierra la sesión actual
    Entonces el análisis heurístico incluye la bandera "BURST_BLUR_TO_PASTE"
    Y el análisis heurístico incluye la bandera "CLIPBOARD_PASTE"
    Cuando el "estudiante" intenta registrar una decisión docente con nota 100 sobre la entrega actual
    Entonces el sistema responde con código HTTP 403
    Cuando el "docente" registra una decisión docente con nota 84 y fundamento "Se contrastó la evidencia y explicación oral del estudiante"
    Entonces el sistema responde con código HTTP 201
    Y la decisión docente queda auditada con puntaje 84
