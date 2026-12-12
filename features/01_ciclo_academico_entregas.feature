# language: es
@academico @e2e
Característica: Ciclo académico, co-docencia y entregas versionadas con SHA-256
  Como plataforma académica NextLab v2
  Quiero gestionar actividades evaluativas, matrículas idempotentes, co-docencia y entregas versionadas
  Para garantizar integridad documental y control de permisos por rol

  Escenario: Un docente crea una actividad evaluativa y un estudiante es bloqueado por RBAC
    Dado que estoy autenticado como "docente"
    Y que estoy autenticado como "estudiante"
    Cuando el "estudiante" intenta crear una actividad titulada "Intento no autorizado" en el curso "cur-sis-602"
    Entonces el sistema responde con código HTTP 403
    Cuando el "docente" crea una actividad titulada "Laboratorio BDD: Contratos REST" en el curso "cur-sis-602" con política de IA "con_declaracion" y fecha límite "2026-12-30T23:59:00Z"
    Entonces el sistema responde con código HTTP 201
    Y la actividad creada queda disponible en el catálogo académico

  Escenario: Importación idempotente de matrícula por lote CSV (CP-02)
    Dado que estoy autenticado como "admin"
    Cuando el "admin" importa la matrícula del curso "cur-sis-602" con los estudiantes "est-1,est-bdd-201,est-bdd-202,est-bdd-201"
    Entonces el sistema responde con código HTTP 200
    Y el resumen de importación registra 2 nuevos matriculados y 2 duplicados omitidos

  Escenario: Otorgamiento de co-docencia restringido a docentes y administradores (RF-11)
    Dado que estoy autenticado como "docente"
    Y que estoy autenticado como "estudiante"
    Cuando el "estudiante" intenta otorgar permisos de co-docencia en la actividad "act-examen-arch"
    Entonces el sistema responde con código HTTP 403
    Cuando el "docente" otorga co-docencia al usuario "codoc-1" en la actividad "act-examen-arch" con permisos "review_traces,grade"
    Entonces el sistema responde con código HTTP 201
    Y el permiso de co-docencia contiene el permiso "review_traces"

  Escenario: Entregas versionadas con huella SHA-256 y detección de entrega tardía
    Dado que estoy autenticado como "docente"
    Y que estoy autenticado como "estudiante"
    Y el "docente" crea una actividad titulada "Práctica Versionada BDD" en el curso "cur-sis-602" con política de IA "permitida" y fecha límite "2026-12-30T23:59:00Z"
    Cuando el "estudiante" envía la entrega "v1_solucion.ts" con contenido "Primera versión de la arquitectura limpia" para la actividad actual
    Entonces el sistema responde con código HTTP 201
    Y la entrega tiene versión actual 1 con huella SHA-256 válida y estado a tiempo
    Cuando el "estudiante" envía la entrega "v2_solucion.ts" con contenido "Segunda versión optimizada con pruebas BDD" para la actividad actual
    Entonces el sistema responde con código HTTP 201
    Y la entrega tiene versión actual 2 con huella SHA-256 diferente a la versión anterior
    Dado que el "docente" crea una actividad titulada "Evaluación Vencida BDD" en el curso "cur-sis-602" con política de IA "no_permitida" y fecha límite "2025-01-01T00:00:00Z"
    Cuando el "estudiante" envía la entrega "tardia.md" con contenido "Entrega enviada después del cierre" para la actividad actual
    Entonces el sistema responde con código HTTP 201
    Y la última versión de la entrega queda marcada como tardía
