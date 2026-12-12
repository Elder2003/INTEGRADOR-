# language: es
@proyectos @ssrf @observabilidad @e2e
Característica: Proyectos de investigación, protección Git anti-SSRF, defensas orales y observabilidad CQRS
  Como coordinador del Proyecto Integrador en UNIFRANZ
  Quiero validar la salud de los 8 microservicios, entregas Git seguras contra SSRF, etapas/defensas y reportes analíticos
  Para operar todo el ecosistema de manera confiable y auditable

  Escenario: Salud agregada del API Gateway y los 8 microservicios v2
    Cuando un cliente anónimo consulta el endpoint de salud del sistema
    Entonces el sistema responde con código HTTP 200
    Y el sistema reporta 8 microservicios activos sobre arquitectura "microservices-v2"

  Esquema del escenario: Protección anti-SSRF bloquea repositorios Git inseguros o locales
    Dado que estoy autenticado como "estudiante"
    Cuando el "estudiante" registra una entrega Git con URL "<url>" y rama "main"
    Entonces el sistema responde con código HTTP 400

    Ejemplos:
      | url                                          |
      | http://127.0.0.1:8080/internal.git           |
      | http://169.254.169.254/latest/meta-data      |
      | https://192.168.1.10/privado.git             |
      | https://servidor-no-autorizado.test/repo.git |

  Escenario: Registro de repositorio Git autorizado en GitHub
    Dado que estoy autenticado como "estudiante"
    Cuando el "estudiante" registra una entrega Git con URL "https://github.com/Elder2003/INTEGRADOR-.git" y rama "nextlab-v2-microservices"
    Entonces el sistema responde con código HTTP 201
    Y el análisis del repositorio Git reporta host "github.com" en estado "analyzed"

  Escenario: Entrega de etapa de investigación, prevención de duplicados y calificación de defensa oral
    Dado que estoy autenticado como "estudiante"
    Y que estoy autenticado como "docente"
    Cuando el "estudiante" envía el avance de la etapa "stg-1" con resumen "Arquitectura v2 con 8 microservicios y Cucumber BDD"
    Entonces el sistema responde con código HTTP 201
    Cuando el "estudiante" envía el avance de la etapa "stg-1" con resumen "Intento duplicado de etapa"
    Entonces el sistema responde con código HTTP 400
    Cuando el "docente" consulta el resumen de proyectos y califica la primera defensa oral con puntaje 95 y fundamento "Dominio sólido de microservicios, BDD y Jenkins CI/CD"
    Entonces el sistema responde con código HTTP 200
    Y la defensa oral queda calificada con puntaje 95

  Escenario: Proyecciones CQRS, percentiles sin PII y exportación CSV para revisión docente (RF-15)
    Dado que estoy autenticado como "docente"
    Cuando el "docente" consulta los percentiles anonimizados del curso
    Entonces el sistema responde con código HTTP 200
    Y la respuesta de percentiles preserva privacidad e incluye línea base de 42 estudiantes
    Cuando el "docente" consulta el dashboard de proyecciones CQRS
    Entonces el sistema responde con código HTTP 200
    Y el dashboard reporta conteos consistentes de cursos y actividades
    Cuando el "docente" exporta el reporte CSV de revisión docente
    Entonces el sistema responde con código HTTP 200
    Y el archivo CSV contiene la cabecera estándar de sesiones y puntajes heurísticos
