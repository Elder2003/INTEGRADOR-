# NextLab v2 — Microservicios + TDD + Interfaz UNIFRANZ / Antigravity

Plataforma de seguimiento académico con trazabilidad verificable (SHA-256), revisión humana docente, apelaciones auditables y asistencia curricular RAG con pre-filtro ACL — **UNIFRANZ Cochabamba, Ingeniería de Sistemas**.

## Arquitectura de Microservicios v2

- `services/gateway` (`:4000`): API Gateway HTTPS/REST, verificación JWT, sanitización y salud agregada.
- `services/identity` (`:4001`): Autenticación (piloto OIDC), emisión/verificación JWT y roles (`estudiante`, `docente`, `co_docente`, `admin`).
- `services/academic` (`:4002`): Cursos, matrícula idempotente (`CP-02`), actividades con política de IA y permisos de co-docencia (`RF-11`).
- `services/submissions` (`:4003`): Entregas versionadas con SHA-256, detección `isLate` y eventos Outbox.
- `services/integrity` (`:4004`): Sesiones trazables encadenadas en SHA-256 (`CP-07`), cierre idempotente (`CP-03`), motor heurístico reproducible, degradación controlada ante fallo de IA (`CP-10`) y decisión docente auditada.
- `services/appeals` (`:4005`): Apelaciones formales, prevención de duplicados, cadena de auditoría SHA-256 y rectificación idempotente (`CP-05`).
- `services/ai` (`:4006`): RAG curricular/docente con pre-filtro ACL antes de recuperación (`CP-12`) y abstención explícita sin respaldo (`CP-11`).
- `services/insights` (`:4007`): Proyecciones CQRS por eventos y registro de bus de eventos NATS JetStream.
- `web/` (`:5173`): Interfaz React + TypeScript + Vite con diseño estilo Antigravity y paleta institucional UNIFRANZ (`#F36F21`, `#14171F`, `#F5F6F8`).

## Ejecutar pruebas TDD

```bash
npm test
```

## Levantar el MVP localmente

En una terminal (Microservicios + API Gateway en `:4000`):
```bash
npm run dev:services
```

En otra terminal (Interfaz web en `http://localhost:5173`):
```bash
npm run dev:web
```

## Infraestructura completa (opcional con Docker)

```bash
docker compose --profile core up -d
```
