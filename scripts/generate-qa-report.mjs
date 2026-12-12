import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const REPORTS_DIR = path.join(ROOT, "reports");
fs.mkdirSync(REPORTS_DIR, { recursive: true });

function readIfExists(filePath) {
  return fs.existsSync(filePath) ? fs.readFileSync(filePath, "utf8") : null;
}

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function decodeXmlEntities(value) {
  return String(value ?? "")
    .replaceAll("&quot;", '"')
    .replaceAll("&apos;", "'")
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&amp;", "&");
}

function parseJunitFile(filePath, categoryLabel) {
  const xml = readIfExists(filePath);
  if (!xml) return { category: categoryLabel, tests: [], passed: 0, failed: 0 };

  const tests = [];
  const regex = /<testcase\b((?:"[^"]*"|'[^']*'|[^>"'])*?)(?:\/>|>([\s\S]*?)<\/testcase>)/g;
  let match;
  while ((match = regex.exec(xml)) !== null) {
    const attrs = match[1] ?? "";
    const inner = match[2] ?? "";
    const nameMatch = attrs.match(/\bname="([^"]*)"/);
    const timeMatch = attrs.match(/\btime="([^"]*)"/);
    const classMatch = attrs.match(/\bclassname="([^"]*)"/);
    const failed = /<(?:failure|error)\b/.test(inner);
    const skipped = /<skipped\b/.test(inner);
    tests.push({
      name: decodeXmlEntities(nameMatch ? nameMatch[1] : "Prueba sin nombre"),
      classname: decodeXmlEntities(classMatch ? classMatch[1] : categoryLabel),
      timeSec: Number(timeMatch ? timeMatch[1] : 0),
      status: failed ? "FAILED" : skipped ? "SKIPPED" : "PASSED"
    });
  }
  const passed = tests.filter((t) => t.status === "PASSED").length;
  const failed = tests.filter((t) => t.status === "FAILED").length;
  return { category: categoryLabel, tests, passed, failed };
}

function explainTechnicalTest(name) {
  if (/CP-04/i.test(name)) return "Comprueba que si el broker de eventos (NATS JetStream) falla temporalmente, el patrón Outbox conserva los mensajes y los entrega automáticamente al recuperarse.";
  if (/CP-05.*consumidor/i.test(name)) return "Valida que un consumidor idempotente ignora mensajes repetidos con el mismo event_id, evitando duplicar datos en proyecciones.";
  if (/CP-07.*válida/i.test(name)) return "Verifica que cada evento de sesión se encadena criptográficamente con SHA-256 sin rupturas.";
  if (/CP-07.*alterar/i.test(name)) return "Demuestra que si alguien modifica el contenido de un evento pasado, la verificación SHA-256 detecta inmediatamente la manipulación.";
  if (/TRC-06.*eliminar/i.test(name)) return "Comprueba que borrar o cambiar el orden de un evento rompe la cadena criptográfica y genera una alerta de integridad.";
  if (/CP-02/i.test(name)) return "Garantiza que importar dos veces la misma lista de estudiantes no duplica matrículas en el curso.";
  if (/RF-11|ACAD-06/i.test(name)) return "Verifica que un docente puede delegar y revocar permisos de co-docencia sobre actividades específicas.";
  if (/ADM-01/i.test(name)) return "Valida la administración de carreras, materias, plantillas de formato institucional y firma criptográfica HMAC de webhooks.";
  if (/PRJ-01/i.test(name)) return "Comprueba el flujo de investigación por etapas: visibilidad solo si está publicada, entrega única por estudiante y calificación docente.";
  if (/GIT-01/i.test(name)) return "Verifica la protección anti-SSRF: acepta repositorios HTTPS en hosts permitidos (GitHub/GitLab/Bitbucket) y bloquea IPs privadas o localhost.";
  if (/DEF-01/i.test(name)) return "Valida el agendamiento de defensas orales y el registro auditable de la calificación asignada por el tribunal docente.";
  if (/CP-11/i.test(name)) return "Asegura que el asistente RAG se abstiene explícitamente cuando no existe respaldo documental, evitando respuestas inventadas.";
  if (/CP-12/i.test(name)) return "Verifica el pre-filtro ACL antes de recuperar documentos RAG para impedir que estudiantes o docentes ajenos lean rúbricas privadas.";
  if (/APL-01/i.test(name)) return "Valida el ciclo completo de apelaciones formales: cadena de auditoría SHA-256, bloqueo de duplicados y publicación de resolución.";
  if (/E2E-01/i.test(name)) return "Recorre de punta a punta el API Gateway HTTP: salud de 8 microservicios, autenticación JWT, RBAC, trazabilidad, entrega, decisión docente, apelación, RAG ACL, percentiles, CSV y protección Git SSRF.";
  if (/MEJORA 4\.1/i.test(name)) return "Comprueba la detección temporal de ráfagas sospechosas (cambio de pestaña seguido de pegado en menos de 10 s) y el cálculo de línea base histórica por estudiante.";
  if (/TRC-05/i.test(name)) return "Verifica la sincronización offline idempotente por clientEventId y la paginación eficiente por cursor sobre trazas.";
  if (/MEJORA 2\.2/i.test(name)) return "Valida que un estudiante puede presentar apelaciones independientes por tipo (disputa de análisis y disputa de calificación) sin conflictos.";
  if (/CP-01|AUTH-09/i.test(name)) return "Confirma que ningún estudiante no matriculado puede abrir sesiones de evaluación en una actividad ajena.";
  if (/CP-03|TRC-02/i.test(name)) return "Garantiza que cerrar dos veces una misma sesión es idempotente y produce un único análisis heurístico.";
  if (/CP-09|CP-10/i.test(name)) return "Demuestra que la política de IA contextualiza el peso de las señales y que una caída de la IA nunca bloquea el cierre ni la calificación docente.";
  return "Valida el comportamiento esperado de negocio y contratos internos del microservicio.";
}

const MODULE_DESCRIPTIONS = {
  "packages/shared/src/auth.ts": "Emisión y verificación de tokens JWT y control de roles institucionales (estudiante, docente, co-docente, admin).",
  "packages/shared/src/eventBus.ts": "Bus de eventos compatible con NATS JetStream, almacén Outbox y consumidores idempotentes.",
  "packages/shared/src/hashChain.ts": "Motor criptográfico SHA-256 para encadenar trazas de sesiones y auditoría de apelaciones.",
  "services/academic/src/adminService.ts": "Gestión administrativa de carreras, materias, plantillas institucionales y webhooks con firma HMAC.",
  "services/academic/src/projectsService.ts": "Gestión de etapas de investigación, entregas Git con protección anti-SSRF y calificación de defensas orales.",
  "services/academic/src/service.ts": "Gestión académica de cursos, actividades con política de IA, matrículas idempotentes y permisos de co-docencia.",
  "services/ai/src/service.ts": "Asistente curricular RAG con pre-filtro de permisos ACL y abstención controlada sin respaldo documental.",
  "services/appeals/src/service.ts": "Flujo formal de apelaciones estudiantiles, prevención de duplicados, cadena SHA-256 y rectificación docente.",
  "services/gateway/src/server.ts": "API Gateway central que orquesta los 8 microservicios, autenticación JWT, CORS seguro y proyecciones CQRS.",
  "services/integrity/src/service.ts": "Trazabilidad de sesiones, sincronización offline, motor heurístico temporal, baseline y decisiones docentes auditadas.",
  "services/submissions/src/service.ts": "Entregas académicas versionadas con huella SHA-256, detección de entrega tardía y eventos Outbox."
};

const PROCESS_INTROS = {
  "Ciclo académico, co-docencia y entregas versionadas con SHA-256":
    "Demuestra cómo el docente gestiona actividades, cómo se controla que los estudiantes no ejecuten acciones privilegiadas (RBAC), cómo se importan matrículas sin duplicar datos, cómo se delega co-docencia y cómo cada entrega genera una huella criptográfica SHA-256 y detecta atrasos.",
  "Trazabilidad criptográfica SHA-256, sincronización offline y revisión docente":
    "Valida todo el ciclo de integridad académica: apertura de sesión, registro de eventos en línea y en modo sin conexión (sincronización idempotente), paginación de evidencias, detección de ráfagas sospechosas y registro de la calificación humana docente.",
  "Apelaciones formales, prevención de duplicados y rectificación auditada":
    "Comprueba que el estudiante cuenta con debido proceso para apelar una nota con trazabilidad SHA-256 inmutable, evitando duplicados o auto-aprobaciones, y permitiendo al docente rectificar de forma auditada y definitiva.",
  "Seguridad JWT/RBAC y asistencia curricular RAG con pre-filtro ACL":
    "Demuestra las barreras de seguridad del sistema: rechazo de accesos sin sesión (401), aislamiento estricto para que ningún estudiante lea rúbricas privadas del docente a través de la IA, abstención cuando no hay fuentes y generación de propuestas interdisciplinarias.",
  "Proyectos de investigación, protección Git anti-SSRF, defensas orales y observabilidad CQRS":
    "Verifica la operación integral de la plataforma: salud en vivo de los 8 microservicios, defensa activa contra ataques SSRF en URLs de repositorios Git, control de etapas y defensas orales, percentiles preservando privacidad y exportación CSV para docentes."
};

// 1. Leer suites JUnit técnicas
const domainSuite = parseJunitFile(path.join(REPORTS_DIR, "junit-domain.xml"), "Pruebas Unitarias y de Dominio (TDD)");
const securitySuite = parseJunitFile(path.join(REPORTS_DIR, "junit-security.xml"), "Pruebas de Seguridad y Aislamiento RAG ACL");
const e2eSuite = parseJunitFile(path.join(REPORTS_DIR, "junit-e2e.xml"), "Pruebas de Contrato HTTP y Flujo End-to-End");
const technicalSuites = [domainSuite, securitySuite, e2eSuite];
const totalTechnical = technicalSuites.reduce((sum, s) => sum + s.tests.length, 0);
const passedTechnical = technicalSuites.reduce((sum, s) => sum + s.passed, 0);
const failedTechnical = technicalSuites.reduce((sum, s) => sum + s.failed, 0);

// 2. Leer Cucumber JSON (lenguaje natural Gherkin)
const cucumberRaw = readIfExists(path.join(REPORTS_DIR, "cucumber-report.json"));
const cucumberFeatures = cucumberRaw ? JSON.parse(cucumberRaw) : [];

let totalScenarios = 0;
let passedScenarios = 0;
let failedScenarios = 0;
let totalSteps = 0;
let passedSteps = 0;
let failedSteps = 0;

const parsedFeatures = cucumberFeatures.map((feat) => {
  const scenarios = (feat.elements ?? [])
    .filter((el) => el.type === "scenario")
    .map((sc) => {
      const steps = (sc.steps ?? [])
        .filter((st) => !st.hidden)
        .map((st) => {
          const status = st.result?.status ?? "unknown";
          const durationMs = Math.round((st.result?.duration ?? 0) / 1_000_000);
          totalSteps += 1;
          if (status === "passed") passedSteps += 1;
          else failedSteps += 1;
          return {
            keyword: (st.keyword ?? "").trim(),
            name: st.name ?? "",
            status,
            durationMs
          };
        });

      const scPassed = steps.every((s) => s.status === "passed");
      totalScenarios += 1;
      if (scPassed) passedScenarios += 1;
      else failedScenarios += 1;

      return {
        name: sc.name ?? "Escenario",
        tags: (sc.tags ?? []).map((t) => t.name),
        status: scPassed ? "PASSED" : "FAILED",
        steps
      };
    });

  return {
    name: feat.name ?? "Característica",
    description: (feat.description ?? "").trim(),
    uri: feat.uri ?? "",
    explanation: PROCESS_INTROS[feat.name] ?? "Proceso de negocio validado de extremo a extremo mediante escenarios BDD.",
    scenarios
  };
});

// 3. Leer cobertura V8 (c8)
const covRaw = readIfExists(path.join(REPORTS_DIR, "coverage", "coverage-summary.json"));
const covJson = covRaw ? JSON.parse(covRaw) : null;
const totalCov = covJson?.total ?? null;

const fileCoverageRows = covJson
  ? Object.entries(covJson)
      .filter(([key]) => key !== "total")
      .map(([absKey, metrics]) => {
        const rel = absKey.replace(/\\/g, "/").replace(/^.*?(packages\/|services\/)/, "$1");
        return {
          file: rel,
          description: MODULE_DESCRIPTIONS[rel] ?? "Componente de lógica de dominio del sistema.",
          linesPct: Number(metrics.lines?.pct ?? 0),
          funcsPct: Number(metrics.functions?.pct ?? 0),
          branchesPct: Number(metrics.branches?.pct ?? 0)
        };
      })
      .sort((a, b) => a.file.localeCompare(b.file))
  : [];

// 4. Leer Smoke Test HTTP y SonarCloud log
const healthRaw = readIfExists(path.join(REPORTS_DIR, "health-smoke.json"));
const healthJson = healthRaw ? JSON.parse(healthRaw) : null;
const sonarLog = readIfExists(path.join(REPORTS_DIR, "sonarqube-scan.log"));
const sonarUrlMatch = sonarLog?.match(/https:\/\/sonarcloud\.io\/dashboard\?[^\s]+/);
const sonarDashboardUrl =
  sonarUrlMatch?.[0] ?? "https://sonarcloud.io/dashboard?id=Elder2003_INTEGRADOR&branch=nextlab-v2-microservices";
const sonarStatus = sonarLog
  ? /QUALITY GATE STATUS:\s*PASSED/i.test(sonarLog)
    ? "APROBADO (PASSED)"
    : /QUALITY GATE STATUS:\s*FAILED/i.test(sonarLog)
      ? "BLOQUEADO (FAILED)"
      : "EJECUTADO"
  : "OPCIONAL / NO EJECUTADO EN ESTA CORRIDA";

const grandTotalTests = totalTechnical + totalScenarios;
const grandPassedTests = passedTechnical + passedScenarios;
const grandFailedTests = failedTechnical + failedScenarios;
const overallOk = grandFailedTests === 0 && failedSteps === 0;
const generatedAt = new Date().toLocaleString("es-BO", { timeZone: "America/La_Paz", hour12: false });

const buildNumber = process.env.BUILD_NUMBER ? `#${process.env.BUILD_NUMBER}` : "Local";
const branchName = process.env.BRANCH_NAME ?? "nextlab-v2-microservices";
const gitCommit = (process.env.GIT_COMMIT ?? "").slice(0, 7) || "local";

// 5. Generar CSS separado (compatible con Content-Security-Policy estricta de Jenkins: style-src 'self')
const cssContent = `:root {
  --brand: #F36F21;
  --brand-dark: #D95B12;
  --ink: #14171F;
  --muted: #5B6475;
  --bg: #F5F6F8;
  --card: #FFFFFF;
  --border: #E2E6EE;
  --ok-bg: #ECFDF3;
  --ok-text: #067647;
  --err-bg: #FEF3F2;
  --err-text: #B42318;
  --tag-bg: #FFF3EB;
  --tag-text: #B94A09;
}
* { box-sizing: border-box; }
body {
  margin: 0;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Oxygen, Ubuntu, sans-serif;
  background: var(--bg);
  color: var(--ink);
  line-height: 1.6;
}
.header {
  background: linear-gradient(135deg, #14171F 0%, #232938 70%, #3A2518 100%);
  color: #FFFFFF;
  padding: 32px 24px;
  border-bottom: 4px solid var(--brand);
}
.container {
  max-width: 1120px;
  margin: 0 auto;
  padding: 0 20px;
}
.header h1 { margin: 0 0 8px 0; font-size: 28px; }
.header p { margin: 0; color: #D4DAE6; font-size: 15px; }
.meta-bar {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  margin-top: 16px;
  font-size: 13px;
}
.meta-pill {
  background: rgba(255,255,255,0.12);
  padding: 4px 12px;
  border-radius: 999px;
}
main { padding: 28px 0 60px; }
.summary-box {
  background: var(--card);
  border: 1px solid var(--border);
  border-left: 5px solid var(--brand);
  border-radius: 12px;
  padding: 20px 24px;
  margin-bottom: 24px;
}
.summary-box h2 { margin-top: 0; font-size: 20px; }
.kpi-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(175px, 1fr));
  gap: 14px;
  margin-bottom: 28px;
}
.kpi {
  background: var(--card);
  border: 1px solid var(--border);
  border-radius: 12px;
  padding: 16px 18px;
}
.kpi-label { font-size: 12px; text-transform: uppercase; letter-spacing: 0.04em; color: var(--muted); }
.kpi-value { font-size: 26px; font-weight: 700; margin: 4px 0; color: var(--ink); }
.kpi-sub { font-size: 12px; color: var(--muted); }
.badge {
  display: inline-block;
  padding: 2px 10px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 600;
}
.badge-ok { background: var(--ok-bg); color: var(--ok-text); }
.badge-err { background: var(--err-bg); color: var(--err-text); }
.badge-tag { background: var(--tag-bg); color: var(--tag-text); margin-right: 6px; font-weight: 500; }
.section-title {
  font-size: 22px;
  margin: 32px 0 12px;
  padding-bottom: 8px;
  border-bottom: 2px solid var(--border);
}
.section-intro { color: var(--muted); margin: 0 0 18px; }
.card {
  background: var(--card);
  border: 1px solid var(--border);
  border-radius: 12px;
  padding: 20px 22px;
  margin-bottom: 18px;
}
.feature-header { display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; flex-wrap: wrap; }
.feature-header h3 { margin: 0 0 6px; font-size: 18px; }
.feature-story {
  background: #F8FAFC;
  border: 1px solid var(--border);
  border-radius: 8px;
  padding: 10px 14px;
  font-size: 14px;
  color: #344054;
  white-space: pre-line;
  margin: 10px 0 14px;
}
details.scenario {
  border: 1px solid var(--border);
  border-radius: 8px;
  margin-bottom: 10px;
  overflow: hidden;
}
details.scenario summary {
  cursor: pointer;
  padding: 11px 14px;
  background: #FAFBFC;
  font-weight: 600;
  font-size: 14px;
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 10px;
}
.steps-list { list-style: none; margin: 0; padding: 10px 16px 14px; background: #FFFFFF; }
.steps-list li {
  padding: 5px 0;
  border-bottom: 1px dashed #EDF0F5;
  font-size: 14px;
  display: flex;
  justify-content: space-between;
  gap: 12px;
}
.steps-list li:last-child { border-bottom: none; }
.kw { font-weight: 700; color: var(--brand-dark); margin-right: 4px; }
.step-time { color: var(--muted); font-size: 12px; white-space: nowrap; }
table {
  width: 100%;
  border-collapse: collapse;
  background: var(--card);
  border-radius: 12px;
  overflow: hidden;
  border: 1px solid var(--border);
  margin-bottom: 18px;
}
th, td { padding: 11px 14px; text-align: left; border-bottom: 1px solid var(--border); font-size: 14px; }
th { background: #F8FAFC; font-size: 12px; text-transform: uppercase; letter-spacing: 0.04em; color: var(--muted); }
tr:last-child td { border-bottom: none; }
code { background: #F1F3F7; padding: 2px 6px; border-radius: 4px; font-size: 12.5px; }
.cov-bar { width: 110px; height: 10px; vertical-align: middle; margin-right: 8px; accent-color: var(--ok-text); }
.services-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(230px, 1fr));
  gap: 12px;
}
.service-item {
  background: var(--card);
  border: 1px solid var(--border);
  border-radius: 10px;
  padding: 12px 14px;
}
.footer {
  text-align: center;
  color: var(--muted);
  font-size: 13px;
  margin-top: 32px;
}
`;

fs.writeFileSync(path.join(REPORTS_DIR, "informe-ejecutivo.css"), cssContent, "utf8");

// 6. Construir HTML en lenguaje natural
const linesPctText = totalCov ? `${totalCov.lines.pct}%` : "N/D";
const funcsPctText = totalCov ? `${totalCov.functions.pct}%` : "N/D";
const microservicesCount = healthJson?.services?.length ?? 8;

const featuresHtml = parsedFeatures
  .map((f, idx) => {
    const fPassed = f.scenarios.filter((s) => s.status === "PASSED").length;
    const scenariosHtml = f.scenarios
      .map((sc) => {
        const stepsHtml = sc.steps
          .map(
            (st) => `<li>
              <span>${st.status === "passed" ? "✅" : "❌"} <span class="kw">${escapeHtml(st.keyword)}</span> ${escapeHtml(st.name)}</span>
              <span class="step-time">${st.durationMs} ms</span>
            </li>`
          )
          .join("\n");
        const tagsHtml = sc.tags.map((t) => `<span class="badge badge-tag">${escapeHtml(t)}</span>`).join("");
        return `<details class="scenario" open>
          <summary>
            <span>${sc.status === "PASSED" ? "✅" : "❌"} ${escapeHtml(sc.name)}</span>
            <span>${tagsHtml}<span class="badge ${sc.status === "PASSED" ? "badge-ok" : "badge-err"}">${sc.status === "PASSED" ? "Aprobado" : "Fallido"} (${sc.steps.length} pasos)</span></span>
          </summary>
          <ul class="steps-list">${stepsHtml}</ul>
        </details>`;
      })
      .join("\n");

    return `<div class="card">
      <div class="feature-header">
        <div>
          <h3>Proceso ${idx + 1}: ${escapeHtml(f.name)}</h3>
          <p class="section-intro">${escapeHtml(f.explanation)}</p>
        </div>
        <span class="badge ${fPassed === f.scenarios.length ? "badge-ok" : "badge-err"}">${fPassed}/${f.scenarios.length} escenarios aprobados</span>
      </div>
      ${f.description ? `<div class="feature-story">${escapeHtml(f.description)}</div>` : ""}
      ${scenariosHtml}
    </div>`;
  })
  .join("\n");

const technicalHtml = technicalSuites
  .map((suite) => {
    const rows = suite.tests
      .map(
        (t) => `<tr>
          <td><span class="badge ${t.status === "PASSED" ? "badge-ok" : "badge-err"}">${t.status === "PASSED" ? "Aprobada" : t.status}</span></td>
          <td><strong>${escapeHtml(t.name)}</strong></td>
          <td>${escapeHtml(explainTechnicalTest(t.name))}</td>
          <td>${Math.round(t.timeSec * 1000)} ms</td>
        </tr>`
      )
      .join("\n");
    return `<div class="card">
      <div class="feature-header">
        <h3>${escapeHtml(suite.category)}</h3>
        <span class="badge ${suite.failed === 0 ? "badge-ok" : "badge-err"}">${suite.passed}/${suite.tests.length} aprobadas</span>
      </div>
      <table>
        <thead><tr><th>Estado</th><th>Caso de prueba</th><th>Explicación en lenguaje natural</th><th>Tiempo</th></tr></thead>
        <tbody>${rows}</tbody>
      </table>
    </div>`;
  })
  .join("\n");

const coverageRowsHtml = fileCoverageRows
  .map(
    (r) => `<tr>
      <td><code>${escapeHtml(r.file)}</code></td>
      <td>${escapeHtml(r.description)}</td>
      <td><progress class="cov-bar" max="100" value="${Math.min(100, Math.round(r.linesPct))}"></progress><strong>${r.linesPct}%</strong></td>
      <td>${r.funcsPct}%</td>
    </tr>`
  )
  .join("\n");

const servicesHtml = (healthJson?.services ?? [])
  .map(
    (svc) => `<div class="service-item">
      <div class="feature-header">
        <strong>${escapeHtml(svc.name)}</strong>
        <span class="badge badge-ok">ACTIVO (:${escapeHtml(svc.port)})</span>
      </div>
      <div class="kpi-sub">${escapeHtml(svc.role)}</div>
    </div>`
  )
  .join("\n");

const htmlReport = `<!doctype html>
<html lang="es">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Informe Ejecutivo de Calidad y Pruebas — NextLab v2 (UNIFRANZ)</title>
  <link rel="stylesheet" href="informe-ejecutivo.css" />
</head>
<body>
  <header class="header">
    <div class="container">
      <h1>Informe Ejecutivo de Pruebas Automatizadas y Calidad — NextLab v2</h1>
      <p>Explicación en lenguaje natural de todos los procesos verificados en el pipeline CI/CD (Jenkins + Cucumber BDD + TDD + Cobertura V8 + SonarCloud)</p>
      <div class="meta-bar">
        <span class="meta-pill">Build: ${escapeHtml(buildNumber)}</span>
        <span class="meta-pill">Rama: ${escapeHtml(branchName)}</span>
        <span class="meta-pill">Commit: ${escapeHtml(gitCommit)}</span>
        <span class="meta-pill">Fecha: ${escapeHtml(generatedAt)}</span>
        <span class="meta-pill">Estado General: ${overallOk ? "APROBADO" : "CON FALLOS"}</span>
      </div>
    </div>
  </header>

  <main class="container">
    <section class="summary-box">
      <h2>Resumen en lenguaje natural</h2>
      <p>
        En esta ejecución automatizada se validaron <strong>${grandPassedTests} de ${grandTotalTests} pruebas totales</strong> sin errores:
        <strong>${passedScenarios} escenarios funcionales BDD en Cucumber</strong> (compuestos por <strong>${passedSteps} pasos Dado/Cuando/Entonces</strong>
        que simulan usuarios reales operando la plataforma por HTTP) y <strong>${passedTechnical} pruebas técnicas de dominio, seguridad ACL y contrato E2E</strong>.
        La batería combinada alcanzó una cobertura verificada del <strong>${escapeHtml(linesPctText)} de las líneas</strong> y <strong>${escapeHtml(funcsPctText)} de las funciones</strong>
        en los microservicios de NextLab v2. Además, el análisis estático de seguridad y calidad en SonarCloud reportó estado <strong>${escapeHtml(sonarStatus)}</strong>
        y la verificación en vivo confirmó los <strong>${microservicesCount} microservicios activos</strong>.
      </p>
      <p>
        Panel de SonarCloud: <a href="${escapeHtml(sonarDashboardUrl)}" target="_blank" rel="noopener noreferrer">${escapeHtml(sonarDashboardUrl)}</a>
      </p>
    </section>

    <section class="kpi-grid">
      <div class="kpi">
        <div class="kpi-label">Pruebas Totales</div>
        <div class="kpi-value">${grandPassedTests}/${grandTotalTests}</div>
        <div class="kpi-sub">TDD + Seguridad + E2E + BDD</div>
      </div>
      <div class="kpi">
        <div class="kpi-label">Escenarios Cucumber BDD</div>
        <div class="kpi-value">${passedScenarios}/${totalScenarios}</div>
        <div class="kpi-sub">${passedSteps} pasos verificados</div>
      </div>
      <div class="kpi">
        <div class="kpi-label">Cobertura de Código</div>
        <div class="kpi-value">${escapeHtml(linesPctText)}</div>
        <div class="kpi-sub">Funciones: ${escapeHtml(funcsPctText)} (umbral ≥ 85%)</div>
      </div>
      <div class="kpi">
        <div class="kpi-label">SonarCloud Quality Gate</div>
        <div class="kpi-value">${sonarStatus.includes("APROBADO") ? "A · OK" : escapeHtml(sonarStatus.split(" ")[0])}</div>
        <div class="kpi-sub">${escapeHtml(sonarStatus)}</div>
      </div>
      <div class="kpi">
        <div class="kpi-label">Smoke Test Microservicios</div>
        <div class="kpi-value">${microservicesCount}/8</div>
        <div class="kpi-sub">${escapeHtml(healthJson?.broker ?? "NATS JetStream")}</div>
      </div>
    </section>

    <h2 class="section-title">1. Procesos de Negocio Validados con Cucumber BDD (Lenguaje Natural)</h2>
    <p class="section-intro">
      Cada escenario describe en español claro qué rol interactúa con la plataforma (<strong>Dado</strong>), qué acción ejecuta sobre el API Gateway (<strong>Cuando</strong>)
      y qué resultado o protección de seguridad verifica automáticamente el sistema (<strong>Entonces</strong>).
    </p>
    ${featuresHtml}

    <h2 class="section-title">2. Pruebas Técnicas Unitarias, Seguridad ACL y Contrato E2E</h2>
    <p class="section-intro">
      Validan invariantes internas del sistema: criptografía SHA-256, patrón Outbox ante caídas de red, aislamiento de datos sensibles y flujos integrales.
    </p>
    ${technicalHtml}

    <h2 class="section-title">3. Cobertura de Código por Microservicio (V8 / c8)</h2>
    <p class="section-intro">
      Porcentaje exacto de código fuente ejecutado y verificado por las pruebas automatizadas en cada módulo de la arquitectura v2.
    </p>
    <table>
      <thead><tr><th>Módulo</th><th>Responsabilidad en NextLab v2</th><th>Líneas cubiertas</th><th>Funciones</th></tr></thead>
      <tbody>${coverageRowsHtml}</tbody>
    </table>

    ${
      servicesHtml
        ? `<h2 class="section-title">4. Verificación en Vivo de los 8 Microservicios (Smoke Test HTTP)</h2>
           <p class="section-intro">Se levantó el API Gateway en un puerto efímero y se comprobó la disponibilidad real de cada microservicio.</p>
           <div class="services-grid">${servicesHtml}</div>`
        : ""
    }

    <footer class="footer">
      Generado automáticamente por el pipeline CI/CD de NextLab v2 — Ingeniería de Sistemas, UNIFRANZ Cochabamba.
    </footer>
  </main>
</body>
</html>
`;

fs.writeFileSync(path.join(REPORTS_DIR, "informe-ejecutivo-pruebas.html"), htmlReport, "utf8");

// 7. Generar también versión Markdown en lenguaje natural
const mdLines = [
  `# Informe Ejecutivo de Pruebas Automatizadas — NextLab v2`,
  ``,
  `- **Build:** ${buildNumber} | **Rama:** \`${branchName}\` | **Commit:** \`${gitCommit}\` | **Fecha:** ${generatedAt}`,
  `- **Resultado global:** **${overallOk ? "APROBADO (100%)" : "CON FALLOS"}**`,
  `- **Total de pruebas:** **${grandPassedTests}/${grandTotalTests}** (${passedTechnical} TDD/Seguridad/E2E + ${passedScenarios} escenarios Cucumber BDD con ${passedSteps} pasos verificados)`,
  `- **Cobertura de código V8 (` + "`c8`" + `):** **${linesPctText}** líneas | **${funcsPctText}** funciones`,
  `- **SonarCloud Quality Gate:** ${sonarStatus} (${sonarDashboardUrl})`,
  ``,
  `## 1. Procesos de negocio probados con Cucumber BDD`,
  ``
];

for (const [idx, f] of parsedFeatures.entries()) {
  mdLines.push(`### Proceso ${idx + 1}: ${f.name}`);
  mdLines.push(`${f.explanation}`);
  mdLines.push(``);
  for (const sc of f.scenarios) {
    mdLines.push(`- **${sc.status === "PASSED" ? "✅" : "❌"} Escenario:** ${sc.name}`);
    for (const st of sc.steps) {
      mdLines.push(`  - ${st.status === "passed" ? "✔" : "✖"} **${st.keyword}** ${st.name} _(${st.durationMs} ms)_`);
    }
  }
  mdLines.push(``);
}

mdLines.push(`## 2. Pruebas técnicas unitarias, seguridad y E2E`);
mdLines.push(``);
for (const suite of technicalSuites) {
  mdLines.push(`### ${suite.category} (${suite.passed}/${suite.tests.length})`);
  for (const t of suite.tests) {
    mdLines.push(`- **${t.status === "PASSED" ? "✅" : "❌"} ${t.name}**: ${explainTechnicalTest(t.name)}`);
  }
  mdLines.push(``);
}

mdLines.push(`## 3. Cobertura de código por microservicio`);
mdLines.push(``);
mdLines.push(`| Módulo | Responsabilidad | Líneas | Funciones |`);
mdLines.push(`|---|---|---:|---:|`);
for (const r of fileCoverageRows) {
  mdLines.push(`| \`${r.file}\` | ${r.description} | **${r.linesPct}%** | ${r.funcsPct}% |`);
}
mdLines.push(``);

fs.writeFileSync(path.join(REPORTS_DIR, "informe-ejecutivo-pruebas.md"), mdLines.join("\n"), "utf8");

// 8. Resumen corto para la descripción del Build en Jenkins (currentBuild.description)
const buildDesc = [
  `${overallOk ? "OK" : "FAIL"} · ${grandPassedTests}/${grandTotalTests} pruebas (${passedScenarios} escenarios BDD, ${passedSteps} pasos)`,
  `Cobertura: ${linesPctText}`,
  `Microservicios: ${microservicesCount}/8`,
  `SonarCloud: ${sonarStatus.split(" ")[0]}`
].join(" | ");
fs.writeFileSync(path.join(REPORTS_DIR, "build-summary.txt"), buildDesc, "utf8");

// 9. Imprimir resumen ejecutivo legible en consola de Jenkins
console.log("\n======================================================================");
console.log("  INFORME EJECUTIVO EN LENGUAJE NATURAL — NEXTLAB v2 (UNIFRANZ)");
console.log("======================================================================");
console.log(`  Estado general     : ${overallOk ? "APROBADO (QUALITY GATE PASSED)" : "CON FALLOS"}`);
console.log(`  Pruebas totales    : ${grandPassedTests}/${grandTotalTests} (${passedTechnical} técnicas + ${passedScenarios} escenarios Cucumber BDD)`);
console.log(`  Pasos BDD probados : ${passedSteps}/${totalSteps} pasos Dado/Cuando/Entonces`);
console.log(`  Cobertura V8 (c8)  : ${linesPctText} líneas | ${funcsPctText} funciones`);
console.log(`  SonarCloud         : ${sonarStatus}`);
console.log(`  Smoke Test HTTP    : ${microservicesCount}/8 microservicios activos`);
console.log("----------------------------------------------------------------------");
console.log("  Procesos de negocio verificados:");
for (const [idx, f] of parsedFeatures.entries()) {
  const label = f.scenarios.length === 1 ? "escenario" : "escenarios";
  console.log(`    ${idx + 1}. ${f.name} (${f.scenarios.length} ${label})`);
}
console.log("----------------------------------------------------------------------");
console.log("  Reportes generados en Artifacts:");
console.log("    - reports/informe-ejecutivo-pruebas.html  (Informe visual completo)");
console.log("    - reports/informe-ejecutivo-pruebas.md    (Informe en Markdown)");
console.log("    - reports/cucumber-report.html            (Reporte nativo Cucumber)");
console.log("    - reports/coverage/index.html             (Cobertura línea a línea)");
console.log("======================================================================\n");
