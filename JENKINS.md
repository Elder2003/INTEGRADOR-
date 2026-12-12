# Integración Continua con Jenkins, Cucumber BDD y SonarQube — NextLab v2

Este repositorio unifica la arquitectura **Microservicios v2** con la automatización CI/CD en `Elder2003/INTEGRADOR-`, incorporando **Cucumber BDD (Gherkin en español)**, **cobertura de código V8 (`c8`)** y **análisis estático + Quality Gate con SonarQube / SonarCloud**.

## Etapas del Pipeline (`Jenkinsfile`)
1. **Checkout & Verify Runtime:** verifica Node.js ≥ 22, npm y crea `reports/`.
2. **Install Dependencies (Root BDD + Frontend):** ejecuta `npm ci` en raíz (`@cucumber/cucumber`, `c8`, `@sonar/scan`) y en `web/`.
3. **Backend TDD & Domain Unit Suite:** pruebas TDD de `shared`, `academic`, `projects`, `admin`, `integrity` y `appeals` → `reports/junit-domain.xml`.
4. **Security, RBAC & RAG ACL Adversarial Suite:** verifica aislamiento ACL (`CP-12`) y abstención sin respaldo (`CP-11`) → `reports/junit-security.xml`.
5. **Gateway HTTP Contract & E2E Suite:** valida el recorrido HTTP autenticado, RBAC (401/403), trazabilidad SHA-256, calificación y apelación → `reports/junit-e2e.xml`.
6. **BDD Acceptance & Multi-Process Suite — Cucumber:** ejecuta 20 escenarios Gherkin (151 pasos) en `features/*.feature` cubriendo 5 procesos end-to-end → `reports/junit-cucumber.xml`, `reports/cucumber-report.html` y `reports/cucumber-report.json`.
7. **Code Coverage Quality Gate (V8 / `c8`):** mide cobertura real combinada (Unit + Security + E2E + Cucumber BDD), exige ≥ 85% en líneas y funciones, y genera `reports/coverage/index.html` y `reports/coverage/lcov.info`.
8. **SonarQube Static Analysis & Quality Gate (parámetro `RUN_SONARQUBE`):** ejecuta `@sonar/scan` leyendo `sonar-project.properties`, sube `reports/coverage/lcov.info` (~95.4% cobertura) y espera el veredicto del Quality Gate (`-Dsonar.qualitygate.wait=true`).
9. **Frontend TypeCheck & Production Build:** ejecuta `tsc -b && vite build` y archiva `web/dist/**`.
10. **Live HTTP Smoke Test (parámetro `RUN_SYSTEM_TESTS`):** levanta el API Gateway efímero con los 8 microservicios y verifica `/api/v1/health`.
11. **Informe Ejecutivo en Lenguaje Natural:** consolida JUnit, Cucumber BDD (151 pasos), cobertura V8 (`c8`), SonarCloud y Smoke Test en un informe legible en español (`reports/informe-ejecutivo-pruebas.html` + `reports/informe-ejecutivo-pruebas.md`) y publica un resumen directo en la descripción del Build en Jenkins.

## Activar SonarQube en Jenkins (2 opciones)

### Opción A: SonarQube local con Docker (`http://localhost:9000`)
1. Levanta SonarQube Community:
   ```bash
   docker compose -f docker-compose.sonarqube.yml up -d
   ```
2. Abre `http://localhost:9000` (credenciales iniciales `admin` / `admin`), cambia la contraseña y crea un proyecto manual con clave **`nextlab-v2-microservices`**.
3. Genera un **Project Analysis Token** (empieza por `sqp_...` o `squ_...`).
4. En Jenkins: **Manage Jenkins → Credentials → System → Global credentials → Add Credentials**:
   - **Kind:** `Secret text`
   - **Secret:** pega tu token de SonarQube
   - **ID:** `sonar-token`
5. En el job `nextlab-ci / nextlab-v2-microservices` haz clic en **Build with Parameters**, marca **`RUN_SONARQUBE = true`** y deja `SONAR_HOST_URL = http://127.0.0.1:9000`.

### Opción B: SonarCloud (gratis en la nube, sin usar disco/Docker local)
1. Inicia sesión con GitHub en `https://sonarcloud.io` e importa el repositorio `Elder2003/INTEGRADOR-`.
2. Genera un token en **My Account → Security** y guárdalo en Jenkins como credencial `Secret text` con ID **`sonar-token`**.
3. Ejecuta **Build with Parameters** con:
   - `RUN_SONARQUBE = true`
   - `SONAR_HOST_URL = https://sonarcloud.io`
   - `SONAR_ORGANIZATION = <tu-organizacion-en-sonarcloud>`

## Comandos locales útiles
```bash
# Pruebas unitarias + seguridad + E2E
npm test

# Solo suite BDD Cucumber (genera reports/cucumber-report.html y reports/junit-cucumber.xml)
npm run test:bdd

# Cobertura completa V8 (c8) sobre todas las pruebas
npm run test:coverage

# Análisis manual contra SonarQube local (requiere haber ejecutado npm run test:coverage antes)
npx sonar-scanner-npm -Dsonar.host.url=http://127.0.0.1:9000 -Dsonar.token=<TU_TOKEN>

# Ejecutar todo el Quality Gate local y actualizar reports/ci-summary.json
npm run ci:local
```
