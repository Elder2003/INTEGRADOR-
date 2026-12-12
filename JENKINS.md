# Integración Continua con Jenkins — NextLab v2

Este repositorio unifica la arquitectura **Microservicios v2** con la automatización CI/CD probada en `Elder2003/INTEGRADOR-`.

## Etapas del Pipeline (`Jenkinsfile`)
1. **Checkout & Environment:** verifica Node.js/npm y crea `reports/`.
2. **Install Frontend Dependencies:** `npm ci` en `web/`.
3. **Backend TDD & Domain Unit Suite:** ejecuta las pruebas TDD de `shared`, `academic`, `projects`, `admin`, `integrity` (incluyendo análisis temporal, baseline y batch offline) y `appeals` → genera `reports/junit-domain.xml`.
4. **Security & RAG ACL Adversarial Suite:** verifica aislamiento ACL (`CP-12`) y abstención sin fuente (`CP-11`) → genera `reports/junit-security.xml`.
5. **Gateway HTTP Contract & E2E Suite:** valida el recorrido completo HTTP autenticado, RBAC (401/403), trazabilidad SHA-256, calificación y apelación → genera `reports/junit-e2e.xml`.
6. **Frontend TypeCheck & Production Build:** ejecuta `tsc -b && vite build` y archiva `web/dist/**`.
7. **Docker Compose Core Smoke (parámetro `RUN_SYSTEM_TESTS`):** valida la topología `pg-core` + `NATS JetStream` + `MinIO` cuando el agente cuenta con Docker.

## Levantar Jenkins LTS en local (con Docker Desktop)
```powershell
docker compose -f docker-compose.jenkins.yml up -d
```
Abrir `http://localhost:8080`, crear un **Multibranch Pipeline** o **Pipeline from SCM** apuntando a `Jenkinsfile`.

## Correr exactamente el mismo Quality Gate sin Docker
```powershell
node scripts/run-ci-local.mjs
```
Genera `reports/junit-domain.xml`, `reports/junit-security.xml`, `reports/junit-e2e.xml` y `reports/ci-summary.json` (visible en vivo en la pestaña **Jenkins CI/CD y Tests** de la app).
