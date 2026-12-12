import { useEffect, useState } from "react";
import {
  LayoutDashboard,
  BookOpen,
  TerminalSquare,
  ShieldCheck,
  Scale,
  Sparkles,
  Server,
  CheckCircle2,
  AlertTriangle,
  Send,
  Lock,
  RefreshCw,
  FileCheck2,
  GitBranch,
  Settings,
  Workflow,
  Download,
  BarChart3,
  Sun,
  Moon,
  Presentation,
  WifiOff,
  Wifi
} from "lucide-react";
import {
  apiRequest,
  type Activity,
  type AuthUser,
  type Course,
  type HealthResponse,
  type Role
} from "./api/client.ts";

type TabId = "dashboard" | "courses" | "workspace" | "projects" | "analytics" | "review" | "appeals" | "rag" | "admin" | "cicd";

const DEMO_SCRIPT: Array<{ step: number; title: string; tab: TabId; role: Role; pitch: string }> = [
  { step: 1, title: "1. Arquitectura v2", tab: "dashboard", role: "estudiante", pitch: "Muestra los 8 microservicios independientes, NATS JetStream y proyecciones CQRS." },
  { step: 2, title: "2. Trazas + Offline", tab: "workspace", role: "estudiante", pitch: "Abre sesión, activa Modo Offline para encolar trazas, sincroniza en lote (TRC-05) y cierra con SHA-256." },
  { step: 3, title: "3. Revisión + Baseline", tab: "review", role: "docente", pitch: "Revisa ráfagas temporales y baseline del estudiante; registra calificación humana auditada." },
  { step: 4, title: "4. Apelación Formal", tab: "appeals", role: "docente", pitch: "Demuestra apelaciones por tipo (analysis_dispute / grade_dispute), cadena SHA-256 e idempotencia." },
  { step: 5, title: "5. Percentiles + RAG", tab: "analytics", role: "docente", pitch: "Presenta el diagnóstico real de 42 estudiantes UNIFRANZ, percentiles sin PII y problemática interdisciplinaria." },
  { step: 6, title: "6. Jenkins CI/CD", tab: "cicd", role: "admin", pitch: "Cierra demostrando el Jenkinsfile, Quality Gate PASSED y reportes JUnit XML automatizados." }
];

const POLICY_LABEL: Record<Activity["aiPolicy"], string> = {
  no_permitida: "IA no permitida",
  con_declaracion: "IA con declaración obligatoria",
  permitida: "IA permitida con defensa"
};

export default function App() {
  const [tab, setTab] = useState<TabId>("dashboard");
  const [role, setRole] = useState<Role>("estudiante");
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [courses, setCourses] = useState<Course[]>([]);
  const [activities, setActivities] = useState<Activity[]>([]);
  const [dashboard, setDashboard] = useState<any>(null);
  const [overview, setOverview] = useState<any>(null);
  const [submissions, setSubmissions] = useState<any[]>([]);
  const [appeals, setAppeals] = useState<any[]>([]);
  const [projectsData, setProjectsData] = useState<any>(null);
  const [adminData, setAdminData] = useState<any>(null);
  const [ciStatus, setCiStatus] = useState<any>(null);
  const [percentiles, setPercentiles] = useState<any>(null);
  const [theme, setTheme] = useState<"light" | "dark">("light");
  const [demoMode, setDemoMode] = useState<boolean>(false);
  const [demoStep, setDemoStep] = useState<number>(1);
  const [offlineMode, setOfflineMode] = useState<boolean>(false);
  const [offlineQueue, setOfflineQueue] = useState<Array<{ clientEventId: string; type: string; payload: Record<string, unknown>; occurredAt: string }>>([]);
  const [problemText, setProblemText] = useState<string>("Control de inventario y trazabilidad de pedidos para PYMEs industriales en Cochabamba");
  const [interdisciplinaryRes, setInterdisciplinaryRes] = useState<any>(null);
  const [appealType, setAppealType] = useState<"analysis_dispute" | "grade_dispute">("analysis_dispute");
  const [toast, setToast] = useState<{ kind: "ok" | "err"; msg: string } | null>(null);

  // Workspace state
  const [selectedActivityId, setSelectedActivityId] = useState<string>("act-examen-arch");
  const [activeSession, setActiveSession] = useState<any>(null);
  const [answerText, setAnswerText] = useState<string>(
    "El patrón Outbox Transaccional guarda el cambio de estado y el evento en la misma transacción local en pg-core, evitando pérdida ante fallos de NATS JetStream."
  );
  const [lastCloseResult, setLastCloseResult] = useState<any>(null);

  // Teacher review state
  const [gradeScore, setGradeScore] = useState<number>(85);
  const [gradeRationale, setGradeRationale] = useState<string>(
    "Entrega consistente con la rúbrica; explica correctamente Outbox e idempotencia."
  );

  // Appeals state
  const [appealReason, setAppealReason] = useState<string>(
    "Solicito revisión del criterio de casos límite; se incluyó manejo de reintentos."
  );
  const [resolveNote, setResolveNote] = useState<string>(
    "Evidencia verificada en versión 1; se rectifica calificación."
  );
  const [resolveScore, setResolveScore] = useState<number>(90);

  // Projects / Git / Defense state
  const [gitUrl, setGitUrl] = useState<string>("https://github.com/unifranz-sistemas/nextlab-v2.git");
  const [stageSummary, setStageSummary] = useState<string>("Avance consolidado de arquitectura de microservicios y pruebas TDD.");
  const [defScore, setDefScore] = useState<number>(92);
  const [defRationale, setDefRationale] = useState<string>("Defensa oral clara y dominio del patrón Outbox + Jenkins CI.");

  // Admin / Co-teaching / CSV Import state
  const [csvStudents, setCsvStudents] = useState<string>("est-1, est-2, est-3");
  const [newRagTitle, setNewRagTitle] = useState<string>("Guía de Jenkins y JUnit — UNIFRANZ 2026");
  const [newRagContent, setNewRagContent] = useState<string>(
    "El pipeline declarativo de Jenkins ejecuta pruebas TDD, seguridad ACL y build de producción publicando reportes JUnit XML."
  );

  // RAG state
  const [ragQuestion, setRagQuestion] = useState<string>(
    "¿Cómo funciona el patrón Outbox e idempotencia en microservicios?"
  );
  const [ragResult, setRagResult] = useState<any>(null);

  function notify(kind: "ok" | "err", msg: string) {
    setToast({ kind, msg });
    setTimeout(() => setToast(null), 4500);
  }

  async function loginAs(targetRole: Role) {
    try {
      const h = await apiRequest<HealthResponse>("/health");
      setHealth(h);
      const res = await apiRequest<{ token: string; user: AuthUser }>("/identity/login", {
        method: "POST",
        body: { role: targetRole }
      });
      setRole(targetRole);
      setToken(res.token);
      setUser(res.user);
      await refreshAll(res.token);
    } catch (e) {
      notify("err", e instanceof Error ? e.message : "No se pudo conectar al Gateway (:4000)");
    }
  }

  async function refreshAll(activeToken = token) {
    if (!activeToken) return;
    const [acad, dash, ov, subs, aps, prj, adm, ci, pct] = await Promise.all([
      apiRequest<{ courses: Course[]; activities: Activity[] }>("/academic/courses", { token: activeToken }),
      apiRequest<any>("/insights/dashboard", { token: activeToken }),
      apiRequest<any>("/integrity/overview", { token: activeToken }),
      apiRequest<{ submissions: any[] }>("/submissions", { token: activeToken }),
      apiRequest<{ appeals: any[] }>("/appeals", { token: activeToken }),
      apiRequest<any>("/projects/overview", { token: activeToken }),
      apiRequest<any>("/admin/overview", { token: activeToken }),
      apiRequest<any>("/ci/status", { token: activeToken }),
      apiRequest<any>("/insights/percentiles", { token: activeToken })
    ]);
    setCourses(acad.courses);
    setActivities(acad.activities);
    setDashboard(dash);
    setOverview(ov);
    setSubmissions(subs.submissions);
    setAppeals(aps.appeals);
    setProjectsData(prj);
    setAdminData(adm);
    setCiStatus(ci);
    setPercentiles(pct);
  }

  useEffect(() => {
    loginAs("estudiante");
  }, []);

  // Captura REAL de eventos acotados de la pestaña cuando hay una sesión activa
  useEffect(() => {
    if (!activeSession || activeSession.status !== "active") return;
    const onBlur = () => {
      void handleSimulateTrace("tab_blur", { durationMs: 3000, source: "browser_visibility" });
    };
    const onOffline = () => setOfflineMode(true);
    const onOnline = () => {
      setOfflineMode(false);
      void handleSyncOfflineBuffer();
    };
    window.addEventListener("blur", onBlur);
    window.addEventListener("offline", onOffline);
    window.addEventListener("online", onOnline);
    return () => {
      window.removeEventListener("blur", onBlur);
      window.removeEventListener("offline", onOffline);
      window.removeEventListener("online", onOnline);
    };
  }, [activeSession?.id, activeSession?.status, offlineMode, offlineQueue.length]);

  async function handleOpenSession() {
    if (!token) return;
    try {
      const res = await apiRequest<{ session: any }>("/integrity/sessions", {
        method: "POST",
        token,
        body: { activityId: selectedActivityId }
      });
      setActiveSession(res.session);
      setLastCloseResult(null);
      notify("ok", "Sesión trazable abierta con cadena SHA-256 inicializada.");
      await refreshAll();
    } catch (e) {
      notify("err", e instanceof Error ? e.message : "Error abriendo sesión");
    }
  }

  async function handleSimulateTrace(type: string, payload: Record<string, unknown>) {
    if (!token || !activeSession) return;
    if (offlineMode) {
      const ev = {
        clientEventId: `off-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        type,
        payload,
        occurredAt: new Date().toISOString()
      };
      setOfflineQueue((q) => [...q, ev]);
      notify("ok", `Sin conexión: evento "${type}" guardado en Buffer Offline (${offlineQueue.length + 1} pendientes).`);
      return;
    }
    try {
      const res = await apiRequest<{ event: any }>(`/integrity/sessions/${activeSession.id}/traces`, {
        method: "POST",
        token,
        body: { type, payload }
      });
      setActiveSession((prev: any) => ({
        ...prev,
        traces: [...(prev?.traces ?? []), res.event]
      }));
      notify("ok", `Evento "${type}" encadenado (seq #${res.event.sequence}).`);
    } catch (e) {
      notify("err", e instanceof Error ? e.message : "Error registrando traza");
    }
  }

  async function handleSyncOfflineBuffer() {
    if (!token || !activeSession || offlineQueue.length === 0) return;
    try {
      const res = await apiRequest<any>(`/integrity/sessions/${activeSession.id}/traces/batch`, {
        method: "POST",
        token,
        body: { events: offlineQueue }
      });
      setOfflineMode(false);
      setOfflineQueue([]);
      notify("ok", `Reconexión exitosa (TRC-05): ${res.accepted} eventos sincronizados, ${res.duplicatesIgnored} duplicados ignorados.`);
      await refreshAll();
      const updated = (await apiRequest<any>("/integrity/overview", { token })).sessions.find((s: any) => s.id === activeSession.id);
      if (updated) setActiveSession(updated);
    } catch (e) {
      notify("err", e instanceof Error ? e.message : "Error sincronizando lote offline");
    }
  }

  async function handleGenerateInterdisciplinary() {
    if (!token) return;
    try {
      const res = await apiRequest<any>("/ai/interdisciplinary", {
        method: "POST",
        token,
        body: { problem: problemText }
      });
      setInterdisciplinaryRes(res);
    } catch (e) {
      notify("err", e instanceof Error ? e.message : "Error generando propuesta");
    }
  }

  async function goToDemoStep(stepNum: number) {
    const item = DEMO_SCRIPT.find((d) => d.step === stepNum);
    if (!item) return;
    setDemoStep(stepNum);
    if (role !== item.role) {
      await loginAs(item.role);
    }
    setTab(item.tab);
  }

  async function handleSubmitAndClose() {
    if (!token || !activeSession) return;
    try {
      await apiRequest("/submissions", {
        method: "POST",
        token,
        body: { activityId: selectedActivityId, fileName: "resolucion_nextlab.md", content: answerText }
      });
      const closed = await apiRequest<any>(`/integrity/sessions/${activeSession.id}/close`, {
        method: "POST",
        token
      });
      setActiveSession(closed.session);
      setLastCloseResult(closed);
      notify("ok", "Entrega versionada y sesión cerrada; análisis heurístico generado.");
      await refreshAll();
    } catch (e) {
      notify("err", e instanceof Error ? e.message : "Error al entregar/cerrar");
    }
  }

  async function handleGrade(submissionId: string, sessionId: string) {
    if (!token) return;
    try {
      await apiRequest("/integrity/decisions", {
        method: "POST",
        token,
        body: { submissionId, sessionId, score: gradeScore, rationale: gradeRationale }
      });
      notify("ok", "Decisión docente registrada con auditoría.");
      await refreshAll();
    } catch (e) {
      notify("err", e instanceof Error ? e.message : "Error al calificar");
    }
  }

  async function handleCreateAppeal(submissionId: string) {
    if (!token) return;
    try {
      await apiRequest("/appeals", {
        method: "POST",
        token,
        body: { submissionId, type: appealType, reason: appealReason }
      });
      notify("ok", "Apelación formal registrada con cadena de evidencia SHA-256.");
      await refreshAll();
    } catch (e) {
      notify("err", e instanceof Error ? e.message : "Error al apelar");
    }
  }

  async function handleResolveAppeal(appealId: string, outcome: "confirmed" | "rectified") {
    if (!token) return;
    try {
      await apiRequest(`/appeals/${appealId}/resolve`, {
        method: "POST",
        token,
        body: { outcome, resolution: resolveNote, newScore: resolveScore }
      });
      notify("ok", `Apelación ${outcome === "rectified" ? "rectificada" : "confirmada"} de forma idempotente.`);
      await refreshAll();
    } catch (e) {
      notify("err", e instanceof Error ? e.message : "Error al resolver apelación");
    }
  }

  async function handleRagQuery() {
    if (!token) return;
    try {
      const res = await apiRequest<any>("/ai/rag/query", {
        method: "POST",
        token,
        body: { question: ragQuestion }
      });
      setRagResult(res);
    } catch (e) {
      notify("err", e instanceof Error ? e.message : "Error en consulta RAG");
    }
  }

  async function handleRegisterGit() {
    if (!token) return;
    try {
      await apiRequest("/projects/git", {
        method: "POST",
        token,
        body: { activityId: "act-examen-arch", repoUrl: gitUrl, branch: "main" }
      });
      notify("ok", "Repositorio Git validado (protección SSRF aprobada) y analizado.");
      await refreshAll();
    } catch (e) {
      notify("err", e instanceof Error ? e.message : "Error validando repo Git");
    }
  }

  async function handleSubmitStage(stageId: string) {
    if (!token) return;
    try {
      await apiRequest("/projects/stages/submit", {
        method: "POST",
        token,
        body: { stageId, summary: stageSummary }
      });
      notify("ok", "Avance de etapa registrado.");
      await refreshAll();
    } catch (e) {
      notify("err", e instanceof Error ? e.message : "Error enviando etapa");
    }
  }

  async function handleGradeDefense(turnId: string) {
    if (!token) return;
    try {
      await apiRequest("/projects/defenses/grade", {
        method: "POST",
        token,
        body: { turnId, score: defScore, rationale: defRationale }
      });
      notify("ok", "Defensa oral calificada y auditada.");
      await refreshAll();
    } catch (e) {
      notify("err", e instanceof Error ? e.message : "Error calificando defensa");
    }
  }

  async function handleImportCsv() {
    if (!token) return;
    try {
      const ids = csvStudents.split(",").map((s) => s.trim()).filter(Boolean);
      const res = await apiRequest<any>("/admin/enrollments/import", {
        method: "POST",
        token,
        body: { courseId: "cur-sis-602", studentIds: ids }
      });
      notify("ok", `Importación idempotente (CP-02): ${res.summary.added} nuevos, ${res.summary.skippedDuplicates} duplicados omitidos.`);
      await refreshAll();
    } catch (e) {
      notify("err", e instanceof Error ? e.message : "Error importando matrícula");
    }
  }

  async function handleIngestRagDoc() {
    if (!token) return;
    try {
      await apiRequest("/ai/rag/documents", {
        method: "POST",
        token,
        body: { title: newRagTitle, scope: "curricular", version: 1, content: newRagContent }
      });
      notify("ok", "Documento curricular ingerido en el corpus RAG.");
      await refreshAll();
    } catch (e) {
      notify("err", e instanceof Error ? e.message : "Error ingiriendo documento");
    }
  }

  const selectedActivity = activities.find((a) => a.id === selectedActivityId) ?? activities[0];

  return (
    <div className="ag-shell" data-theme={theme}>
      <aside className="ag-sidebar">
        <div className="uf-brand">
          <div className="uf-crest">UF</div>
          <div className="uf-brand-text">
            <h1>NextLab v2</h1>
            <span>UNIFRANZ · Ing. de Sistemas</span>
          </div>
        </div>

        <nav className="ag-nav">
          <div>
            <div className="ag-nav-group-label">Espacio Académico</div>
            <button className={`ag-nav-item ${tab === "dashboard" ? "active" : ""}`} onClick={() => setTab("dashboard")}>
              <LayoutDashboard size={16} /> Panel Insights (CQRS)
            </button>
            <button className={`ag-nav-item ${tab === "courses" ? "active" : ""}`} onClick={() => setTab("courses")}>
              <BookOpen size={16} /> Cursos y Actividades
            </button>
            <button className={`ag-nav-item ${tab === "workspace" ? "active" : ""}`} onClick={() => setTab("workspace")}>
              <TerminalSquare size={16} /> Resolución y Trazas
            </button>
            <button className={`ag-nav-item ${tab === "projects" ? "active" : ""}`} onClick={() => setTab("projects")}>
              <GitBranch size={16} /> Proyectos, Git y Defensas
            </button>
            <button className={`ag-nav-item ${tab === "analytics" ? "active" : ""}`} onClick={() => setTab("analytics")}>
              <BarChart3 size={16} /> Percentiles y Problemática
            </button>
          </div>

          <div>
            <div className="ag-nav-group-label">Revisión y Auditoría</div>
            <button className={`ag-nav-item ${tab === "review" ? "active" : ""}`} onClick={() => setTab("review")}>
              <ShieldCheck size={16} /> Revisión Docente
            </button>
            <button className={`ag-nav-item ${tab === "appeals" ? "active" : ""}`} onClick={() => setTab("appeals")}>
              <Scale size={16} /> Apelaciones Formales
            </button>
            <button className={`ag-nav-item ${tab === "rag" ? "active" : ""}`} onClick={() => setTab("rag")}>
              <Sparkles size={16} /> Asistencia RAG (ACL)
            </button>
          </div>

          <div>
            <div className="ag-nav-group-label">Gestión y DevOps</div>
            <button className={`ag-nav-item ${tab === "admin" ? "active" : ""}`} onClick={() => setTab("admin")}>
              <Settings size={16} /> Administración y Grants
            </button>
            <button className={`ag-nav-item ${tab === "cicd" ? "active" : ""}`} onClick={() => setTab("cicd")}>
              <Workflow size={16} /> Jenkins CI/CD y Tests
            </button>
          </div>
        </nav>

        <div className="ag-role-box">
          <label htmlFor="role-switcher">Sesión institucional UNIFRANZ</label>
          <select
            id="role-switcher"
            className="ag-role-select"
            value={role}
            onChange={(e) => loginAs(e.target.value as Role)}
          >
            <option value="estudiante">Estudiante — Elder Gutierrez</option>
            <option value="docente">Docente — Ing. Carlos Mendoza</option>
            <option value="co_docente">Co-docente — Ing. Lucía Torres</option>
            <option value="admin">Administrador — Dir. Sistemas</option>
          </select>
          {user && <div className="ag-role-user mono">{user.email}</div>}
        </div>
      </aside>

      <div className="ag-main">
        <header className="ag-topbar">
          <div className="ag-breadcrumb">
            <span>UNIFRANZ Cochabamba</span>
            <span>/</span>
            <strong>
              {tab === "dashboard" && "Panel Insights (CQRS)"}
              {tab === "courses" && "Cursos y Actividades"}
              {tab === "workspace" && "Entorno de Resolución y Trazabilidad"}
              {tab === "projects" && "Proyectos por Etapas, Git Anti-SSRF y Defensas"}
              {tab === "analytics" && "Analítica por Percentiles y Problemática Interdisciplinaria"}
              {tab === "review" && "Consola de Revisión Docente"}
              {tab === "appeals" && "Apelaciones y Cadena de Evidencia"}
              {tab === "rag" && "Asistencia Curricular RAG con Pre-filtro ACL"}
              {tab === "admin" && "Administración, Co-docencia e Ingesta RAG"}
              {tab === "cicd" && "Jenkins CI/CD · Automatización TDD y JUnit XML"}
            </strong>
          </div>

          <div className="ag-topbar-right">
            <span className="pill ok">
              <span className="dot" />
              {health ? `${health.services.length}/8 Microservicios v2` : "Conectando..."}
            </span>
            <span className="pill orange">
              CI: {ciStatus?.overallStatus ?? "READY"}
            </span>
            <button className="btn" onClick={() => setDemoMode((v) => !v)}>
              <Presentation size={14} /> {demoMode ? "Ocultar Guion" : "Modo Exposición"}
            </button>
            <button className="btn" onClick={() => setTheme((t) => (t === "light" ? "dark" : "light"))} title="Cambiar tema Claro / Oscuro UNIFRANZ">
              {theme === "light" ? <Moon size={14} /> : <Sun size={14} />}
            </button>
            <button className="btn" onClick={() => refreshAll()}>
              <RefreshCw size={14} /> Sincronizar
            </button>
          </div>
        </header>

        {demoMode && (
          <div className="demo-bar">
            <div style={{ fontSize: 12 }}>
              <strong style={{ color: "#ff8c42" }}>GUION EXPOSICIÓN UNIFRANZ:</strong>{" "}
              {DEMO_SCRIPT.find((d) => d.step === demoStep)?.pitch}
            </div>
            <div className="demo-steps">
              {DEMO_SCRIPT.map((d) => (
                <button
                  key={d.step}
                  className={`demo-step-btn ${demoStep === d.step ? "active" : ""}`}
                  onClick={() => goToDemoStep(d.step)}
                >
                  {d.title}
                </button>
              ))}
            </div>
          </div>
        )}

        <main className="ag-content">
          {toast && (
            <div
              className="banner-notice"
              style={{
                background: toast.kind === "ok" ? "var(--ok-soft)" : "var(--err-soft)",
                borderColor: toast.kind === "ok" ? "#99dfd7" : "#f5b9c3",
                color: toast.kind === "ok" ? "#0b6e66" : "var(--err)"
              }}
            >
              {toast.kind === "ok" ? <CheckCircle2 size={16} /> : <AlertTriangle size={16} />}
              <span>{toast.msg}</span>
            </div>
          )}

          {/* TAB 1: DASHBOARD */}
          {tab === "dashboard" && (
            <>
              <div className="page-header">
                <div>
                  <h2>Panel de Seguimiento Académico — NextLab v2</h2>
                  <p>Proyecciones CQRS en tiempo real · Facultad de Tecnología, UNIFRANZ Cochabamba</p>
                </div>
                <div style={{ display: "flex", gap: 8 }}>
                  <a className="btn" href="/api/v1/insights/export.csv" download="nextlab_v2_reporte.csv" style={{ textDecoration: "none" }}>
                    <Download size={14} /> Exportar CSV (RF-15)
                  </a>
                  <button className="btn primary" onClick={() => setTab("workspace")}>
                    <TerminalSquare size={15} /> Iniciar Evaluación
                  </button>
                </div>
              </div>

              <div className="kpi-grid">
                <div className="card">
                  <div className="kpi-card-label">Cursos activos</div>
                  <div className="kpi-card-value">{dashboard?.counts?.courses ?? 0}</div>
                  <div className="kpi-card-sub">Gestión 2026-II · Ing. de Sistemas</div>
                </div>
                <div className="card">
                  <div className="kpi-card-label">Sesiones trazables</div>
                  <div className="kpi-card-value">{dashboard?.counts?.sessions ?? 0}</div>
                  <div className="kpi-card-sub">Cadena SHA-256 verificable</div>
                </div>
                <div className="card">
                  <div className="kpi-card-label">Entregas versionadas</div>
                  <div className="kpi-card-value">{dashboard?.counts?.submissions ?? 0}</div>
                  <div className="kpi-card-sub">Sin sobrescritura histórica</div>
                </div>
                <div className="card">
                  <div className="kpi-card-label">Apelaciones registradas</div>
                  <div className="kpi-card-value">{dashboard?.counts?.appeals ?? 0}</div>
                  <div className="kpi-card-sub">Rectificación idempotente</div>
                </div>
              </div>

              <div className="card" style={{ marginBottom: 16 }}>
                <div className="card-title">
                  <span>
                    <Server size={15} style={{ verticalAlign: "middle", marginRight: 6 }} />
                    Topología de Microservicios v2 ({health?.broker ?? "NATS JetStream"})
                  </span>
                  <span className="pill ok">Aislamiento por schema en pg-core</span>
                </div>
                <div className="ms-grid">
                  {(health?.services ?? []).map((s) => (
                    <div key={s.name} className="ms-chip">
                      <div className="ms-chip-head">
                        <span className="mono">{s.name}</span>
                        <span className="pill ok" style={{ padding: "2px 7px", fontSize: 10 }}>:{s.port}</span>
                      </div>
                      <div className="ms-chip-role">{s.role}</div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="card">
                <div className="card-title">Bus de Eventos NATS JetStream (Últimos eventos proyectados)</div>
                {(dashboard?.projection?.recentEvents ?? []).length === 0 ? (
                  <p style={{ fontSize: 13, color: "var(--text-muted)", margin: 0 }}>
                    Aún no hay eventos en esta sesión. Abre una evaluación en "Resolución y Trazas" para ver el flujo distribuido en vivo.
                  </p>
                ) : (
                  <table className="table">
                    <thead>
                      <tr>
                        <th>Evento</th>
                        <th>Productor</th>
                        <th>Event ID (Idempotencia)</th>
                        <th>Hora UTC</th>
                      </tr>
                    </thead>
                    <tbody>
                      {dashboard.projection.recentEvents.map((ev: any) => (
                        <tr key={ev.id}>
                          <td className="mono">{ev.type}</td>
                          <td><span className="pill orange">{ev.producer}</span></td>
                          <td className="mono" style={{ fontSize: 11 }}>{ev.id}</td>
                          <td className="mono" style={{ fontSize: 11 }}>{ev.at}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </>
          )}

          {/* TAB 2: COURSES */}
          {tab === "courses" && (
            <>
              <div className="page-header">
                <div>
                  <h2>Cursos y Actividades Evaluables</h2>
                  <p>Microservicio academic · Políticas de IA explícitas por actividad y versiones de rúbrica</p>
                </div>
              </div>
              <div className="split-grid">
                <div className="card">
                  <div className="card-title">Cursos registrados</div>
                  <table className="table">
                    <thead>
                      <tr><th>Código</th><th>Asignatura</th><th>Docente</th><th>Paralelo</th></tr>
                    </thead>
                    <tbody>
                      {courses.map((c) => (
                        <tr key={c.id}>
                          <td className="mono"><strong>{c.code}</strong></td>
                          <td>{c.name}</td>
                          <td>{c.teacherName}</td>
                          <td>{c.section}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div className="card">
                  <div className="card-title">Actividades y política de IA</div>
                  <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                    {activities.map((a) => (
                      <div key={a.id} className="ms-chip" style={{ background: "#fff" }}>
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                          <strong style={{ fontSize: 13 }}>{a.title}</strong>
                          <span className={`pill ${a.aiPolicy === "no_permitida" ? "err" : "warn"}`}>
                            {POLICY_LABEL[a.aiPolicy]}
                          </span>
                        </div>
                        <p style={{ fontSize: 12, color: "var(--text-secondary)", margin: "6px 0 8px" }}>{a.instructions}</p>
                        <button className="btn primary" onClick={() => { setSelectedActivityId(a.id); setTab("workspace"); }}>
                          Ir al entorno de resolución
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </>
          )}

          {/* TAB 3: WORKSPACE */}
          {tab === "workspace" && (
            <>
              <div className="page-header">
                <div>
                  <h2>Entorno de Resolución y Trazabilidad Acotada</h2>
                  <p>Microservicios integrity + submissions · Sin cámara, sin micrófono, sin lectura global del portapapeles</p>
                </div>
                <div style={{ display: "flex", gap: 8 }}>
                  <select className="select" style={{ width: 320 }} value={selectedActivityId} onChange={(e) => setSelectedActivityId(e.target.value)}>
                    {activities.map((a) => (<option key={a.id} value={a.id}>{a.title}</option>))}
                  </select>
                  <button className="btn primary" onClick={handleOpenSession} disabled={role !== "estudiante"}>
                    Abrir Sesión
                  </button>
                </div>
              </div>
              <div className="banner-notice">
                <Lock size={16} style={{ flexShrink: 0, marginTop: 1 }} />
                <div>
                  <strong>Aviso transparente de trazabilidad:</strong> Esta actividad registra únicamente eventos acotados de la pestaña de evaluación, encadenados mediante SHA-256. Ninguna señal automática asigna nota ni sanción.
                </div>
              </div>
              <div className="split-grid">
                <div className="card">
                  <div className="card-title">
                    <span>{selectedActivity?.title ?? "Actividad"}</span>
                    {selectedActivity && <span className="pill orange">{POLICY_LABEL[selectedActivity.aiPolicy]}</span>}
                  </div>
                  <p style={{ fontSize: 12.5, color: "var(--text-secondary)", marginTop: 0 }}>{selectedActivity?.instructions}</p>
                  <textarea
                    className="textarea mono"
                    value={answerText}
                    onChange={(e) => setAnswerText(e.target.value)}
                    onPaste={(e) => {
                      const pasted = e.clipboardData?.getData("text") ?? "";
                      if (activeSession && activeSession.status === "active") {
                        void handleSimulateTrace("paste_action", { charCount: pasted.length, source: "editor_paste" });
                      }
                    }}
                    disabled={!activeSession || activeSession.status === "closed"}
                  />
                  <div style={{ display: "flex", gap: 8, marginTop: 12, flexWrap: "wrap" }}>
                    <button className="btn" disabled={!activeSession || activeSession.status === "closed"} onClick={() => handleSimulateTrace("tab_blur", { durationMs: 6500 })}>
                      Simular cambio de foco
                    </button>
                    <button className="btn" disabled={!activeSession || activeSession.status === "closed"} onClick={() => handleSimulateTrace("paste_action", { charCount: 240 })}>
                      Simular pegado (240 chars)
                    </button>
                    <button
                      className="btn"
                      disabled={!activeSession || activeSession.status === "closed"}
                      onClick={() => setOfflineMode((v) => !v)}
                    >
                      {offlineMode ? <WifiOff size={14} /> : <Wifi size={14} />}
                      {offlineMode ? `Modo Offline (${offlineQueue.length} en buffer)` : "Simular Offline"}
                    </button>
                    {offlineQueue.length > 0 && (
                      <button className="btn dark" onClick={handleSyncOfflineBuffer}>
                        Reconectar y Sincronizar Lote ({offlineQueue.length})
                      </button>
                    )}
                    <button className="btn primary" disabled={!activeSession || activeSession.status === "closed"} onClick={handleSubmitAndClose}>
                      <Send size={14} /> Entregar y Cerrar Sesión
                    </button>
                  </div>
                  {lastCloseResult && (
                    <div className="ms-chip" style={{ marginTop: 14, background: "var(--ok-soft)", borderColor: "#99dfd7" }}>
                      <strong>Sesión cerrada e integridad verificada (SHA-256: {lastCloseResult.chainVerification?.valid ? "VÁLIDA" : "ALTERADA"})</strong>
                      <div style={{ fontSize: 12, marginTop: 4 }}>
                        Puntaje heurístico reproducible: <strong>{lastCloseResult.analysis?.heuristicScore}/100</strong> · Revisión humana obligatoria.
                      </div>
                    </div>
                  )}
                </div>
                <div className="card">
                  <div className="card-title">
                    <span>Cadena de Trazabilidad SHA-256</span>
                    <span className="pill ok">{activeSession ? `${activeSession.traces.length} eventos` : "Inactiva"}</span>
                  </div>
                  <div className="timeline">
                    {(activeSession?.traces ?? []).map((t: any) => (
                      <div key={t.id} className="timeline-item">
                        <div className="timeline-item-top">
                          <span className="mono">#{t.sequence} · {t.type}</span>
                          <span className="mono" style={{ color: "var(--text-muted)", fontSize: 10.5 }}>{t.occurredAt.slice(11, 19)} UTC</span>
                        </div>
                        <div className="hash-tag mono">hash: {t.hash.slice(0, 32)}…</div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </>
          )}

          {/* TAB 4: PROJECTS, GIT & DEFENSES */}
          {tab === "projects" && (
            <>
              <div className="page-header">
                <div>
                  <h2>Proyectos por Etapas, Repositorios Git y Defensas Orales</h2>
                  <p>Cobertura PRJ-01..03, GIT-01..02 (protección SSRF) y DEF-01..02</p>
                </div>
              </div>
              <div className="split-grid">
                <div className="card">
                  <div className="card-title">Etapas de Investigación</div>
                  {(projectsData?.stages ?? []).map((st: any) => (
                    <div key={st.id} className="ms-chip" style={{ marginBottom: 10, background: "#fff" }}>
                      <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 6 }}>
                        <strong>{st.title}</strong>
                        <span className="pill ok">{st.open ? "Abierta" : "Cerrada"}</span>
                      </div>
                      {role === "estudiante" && (
                        <div style={{ display: "flex", gap: 8 }}>
                          <input className="input" value={stageSummary} onChange={(e) => setStageSummary(e.target.value)} />
                          <button className="btn primary" onClick={() => handleSubmitStage(st.id)}>Entregar</button>
                        </div>
                      )}
                    </div>
                  ))}

                  <div className="card-title" style={{ marginTop: 18 }}>Registro Seguro de Repositorio Git (Anti-SSRF)</div>
                  <div style={{ display: "flex", gap: 8, marginBottom: 8 }}>
                    <input className="input mono" value={gitUrl} onChange={(e) => setGitUrl(e.target.value)} />
                    <button className="btn primary" onClick={handleRegisterGit}>Analizar Repo</button>
                  </div>
                  <div style={{ display: "flex", gap: 6, marginBottom: 10 }}>
                    <button className="btn" onClick={() => setGitUrl("http://127.0.0.1:8080/internal.git")}>Probar bloqueo SSRF (GIT-02)</button>
                    <button className="btn" onClick={() => setGitUrl("https://github.com/unifranz-sistemas/nextlab-v2.git")}>Usar GitHub válido (GIT-01)</button>
                  </div>
                  {(projectsData?.gitSubmissions ?? []).map((g: any) => (
                    <div key={g.id} className="timeline-item" style={{ marginBottom: 6 }}>
                      <strong className="mono">{g.repoUrl}</strong> · <span className="pill ok">{g.status} ({g.report.checksPassed} checks)</span>
                    </div>
                  ))}
                </div>

                <div className="card">
                  <div className="card-title">Agenda y Calificación de Defensas Orales</div>
                  {(projectsData?.defenses ?? []).map((d: any) => (
                    <div key={d.id} className="ms-chip" style={{ marginBottom: 10, background: "#fff" }}>
                      <div style={{ display: "flex", justifyContent: "space-between" }}>
                        <strong>{d.room}</strong>
                        <span className={`pill ${d.status === "graded" ? "ok" : "orange"}`}>
                          {d.status === "graded" ? `Calificada: ${d.score}/100` : "Agendada"}
                        </span>
                      </div>
                      <div className="mono" style={{ fontSize: 11.5, color: "var(--text-muted)", marginTop: 4 }}>{d.scheduledAt}</div>
                      {d.rationale && <p style={{ fontSize: 12, margin: "6px 0 0" }}>{d.rationale}</p>}
                      {role !== "estudiante" && d.status !== "graded" && (
                        <div style={{ display: "grid", gridTemplateColumns: "80px 1fr auto", gap: 8, marginTop: 10 }}>
                          <input type="number" className="input" value={defScore} onChange={(e) => setDefScore(Number(e.target.value))} />
                          <input className="input" value={defRationale} onChange={(e) => setDefRationale(e.target.value)} />
                          <button className="btn primary" onClick={() => handleGradeDefense(d.id)}>Calificar</button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}

          {/* TAB: ANALYTICS & INTERDISCIPLINARY */}
          {tab === "analytics" && (
            <>
              <div className="page-header">
                <div>
                  <h2>Analítica por Percentiles y Problemática Interdisciplinaria</h2>
                  <p>Métricas anonimizadas (privacy-preserving), línea base diagnóstica 2026 (42 estudiantes) y propuestas RAG</p>
                </div>
              </div>

              <div className="kpi-grid">
                <div className="card">
                  <div className="kpi-card-label">Diagnóstico UNIFRANZ 2026</div>
                  <div className="kpi-card-value">{percentiles?.diagnosticBaseline2026?.studentsEvaluated ?? 42}</div>
                  <div className="kpi-card-sub">Estudiantes 5to Sem. (promedio 7,43 / 100)</div>
                </div>
                <div className="card">
                  <div className="kpi-card-label">Percentil P25 (Piloto)</div>
                  <div className="kpi-card-value">{percentiles?.pilotDistribution?.p25 ?? 64}</div>
                  <div className="kpi-card-sub">Sin exposición de PII</div>
                </div>
                <div className="card">
                  <div className="kpi-card-label">Mediana P50 (Piloto)</div>
                  <div className="kpi-card-value">{percentiles?.pilotDistribution?.p50 ?? 78}</div>
                  <div className="kpi-card-sub">Distribución de clase</div>
                </div>
                <div className="card">
                  <div className="kpi-card-label">Percentil P75 (Piloto)</div>
                  <div className="kpi-card-value">{percentiles?.pilotDistribution?.p75 ?? 90}</div>
                  <div className="kpi-card-sub">Referencia de desempeño</div>
                </div>
              </div>

              <div className="card">
                <div className="card-title">Generador de Problemática Interdisciplinaria (RAG Curricular)</div>
                <div style={{ display: "flex", gap: 8, marginBottom: 12 }}>
                  <input className="input" value={problemText} onChange={(e) => setProblemText(e.target.value)} />
                  <button className="btn primary" onClick={handleGenerateInterdisciplinary}>
                    <Sparkles size={14} /> Generar Articulación Curricular
                  </button>
                </div>
                {interdisciplinaryRes && (
                  <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                    {interdisciplinaryRes.proposedModules.map((m: any) => (
                      <div key={m.subject} className="ms-chip">
                        <strong>{m.subject}</strong>
                        <div style={{ fontSize: 12.5, color: "var(--text-secondary)", marginTop: 3 }}>{m.contribution}</div>
                      </div>
                    ))}
                    <div style={{ fontSize: 12, color: "var(--text-muted)" }}>{interdisciplinaryRes.note}</div>
                  </div>
                )}
              </div>
            </>
          )}

          {/* TAB 5: TEACHER REVIEW */}
          {tab === "review" && (
            <>
              <div className="page-header">
                <div>
                  <h2>Consola de Revisión Docente y Auditoría</h2>
                  <p>La decisión académica corresponde siempre a una persona con fundamento registrado</p>
                </div>
                {role === "estudiante" && (
                  <button className="btn dark" onClick={() => loginAs("docente")}>Cambiar a rol Docente para calificar</button>
                )}
              </div>
              <div className="split-grid">
                <div className="card">
                  <div className="card-title">Sesiones analizadas y evidencia</div>
                  {(overview?.analyses ?? []).length === 0 ? (
                    <p style={{ fontSize: 13, color: "var(--text-muted)" }}>No hay análisis aún. Completa una entrega en "Resolución y Trazas".</p>
                  ) : (
                    overview.analyses.map((an: any) => {
                      const sub = submissions.find((s) => s.activityId === an.activityId && s.studentId === an.studentId);
                      return (
                        <div key={an.id} className="ms-chip" style={{ marginBottom: 10, background: "#fff" }}>
                          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                            <strong className="mono" style={{ fontSize: 12 }}>Sesión {an.sessionId.slice(0, 8)}</strong>
                            <span className={`pill ${an.heuristicScore >= 40 ? "warn" : "ok"}`}>Heurística: {an.heuristicScore}/100 ({an.aiPolicyContext})</span>
                          </div>
                          <ul style={{ fontSize: 12, color: "var(--text-secondary)", paddingLeft: 18, margin: "8px 0" }}>
                            {an.flags.length === 0 ? <li>Sin señales destacadas</li> : an.flags.map((f: any, idx: number) => (
                              <li key={idx}><strong>{f.code}:</strong> {f.detail}</li>
                            ))}
                          </ul>
                          {sub && role !== "estudiante" && (
                            <div style={{ display: "grid", gridTemplateColumns: "90px 1fr auto", gap: 8, marginTop: 10 }}>
                              <input type="number" className="input" min={0} max={100} value={gradeScore} onChange={(e) => setGradeScore(Number(e.target.value))} />
                              <input className="input" value={gradeRationale} onChange={(e) => setGradeRationale(e.target.value)} />
                              <button className="btn primary" onClick={() => handleGrade(sub.id, an.sessionId)}>
                                <FileCheck2 size={14} /> Registrar Decisión
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
                <div className="card">
                  <div className="card-title">Historial de decisiones auditadas</div>
                  {(overview?.decisions ?? []).map((d: any) => (
                    <div key={d.id} className="timeline-item" style={{ marginBottom: 8 }}>
                      <div className="timeline-item-top">
                        <span>Nota: <strong>{d.score}/100</strong> (v{d.version})</span>
                        <span className="pill ok">Auditada</span>
                      </div>
                      <div style={{ fontSize: 12, color: "var(--text-secondary)" }}>{d.rationale}</div>
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}

          {/* TAB 6: APPEALS */}
          {tab === "appeals" && (
            <>
              <div className="page-header">
                <div>
                  <h2>Apelaciones Formales y Cadena de Evidencia</h2>
                  <p>Microservicio appeals · Cada transición queda encadenada en SHA-256 y rectifica idempotentemente</p>
                </div>
              </div>
              <div className="split-grid">
                <div className="card">
                  <div className="card-title">Iniciar apelación (Estudiante)</div>
                  {submissions.length === 0 ? (
                    <p style={{ fontSize: 13, color: "var(--text-muted)" }}>Primero realiza una entrega en "Resolución y Trazas".</p>
                  ) : (
                    <>
                      <select
                        className="select"
                        style={{ marginBottom: 8 }}
                        value={appealType}
                        onChange={(e) => setAppealType(e.target.value as "analysis_dispute" | "grade_dispute")}
                      >
                        <option value="analysis_dispute">Tipo: Disputa de señal/análisis (analysis_dispute)</option>
                        <option value="grade_dispute">Tipo: Disputa de calificación final (grade_dispute)</option>
                      </select>
                      <textarea className="textarea" style={{ minHeight: 90, marginBottom: 10 }} value={appealReason} onChange={(e) => setAppealReason(e.target.value)} />
                      <button className="btn primary" onClick={() => handleCreateAppeal(submissions[0].id)} disabled={role !== "estudiante"}>
                        Registrar Apelación Formal
                      </button>
                    </>
                  )}
                </div>
                <div className="card">
                  <div className="card-title">Apelaciones y verificación criptográfica</div>
                  {appeals.map((a) => (
                    <div key={a.id} className="ms-chip" style={{ marginBottom: 10, background: "#fff" }}>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                        <span className="pill orange">{a.status.toUpperCase()}</span>
                        <span className={`pill ${a.chainVerification?.valid ? "ok" : "err"}`}>SHA-256: {a.chainVerification?.valid ? "Íntegra" : "Rota"}</span>
                      </div>
                      <p style={{ fontSize: 12.5, margin: "8px 0" }}>{a.reason}</p>
                      {a.resolution && <p style={{ fontSize: 12, color: "var(--ok)", margin: "4px 0" }}><strong>Resolución:</strong> {a.resolution}</p>}
                      {a.status === "open" && role !== "estudiante" && (
                        <div style={{ display: "flex", gap: 8, marginTop: 8, flexWrap: "wrap" }}>
                          <input className="input" style={{ flex: 1 }} value={resolveNote} onChange={(e) => setResolveNote(e.target.value)} />
                          <input type="number" className="input" style={{ width: 80 }} value={resolveScore} onChange={(e) => setResolveScore(Number(e.target.value))} />
                          <button className="btn primary" onClick={() => handleResolveAppeal(a.id, "rectified")}>Rectificar</button>
                          <button className="btn" onClick={() => handleResolveAppeal(a.id, "confirmed")}>Confirmar</button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}

          {/* TAB 7: RAG */}
          {tab === "rag" && (
            <>
              <div className="page-header">
                <div>
                  <h2>Asistencia Curricular RAG con Pre-filtro ACL</h2>
                  <p>Microservicio ai · Filtra documentos por rol/curso ANTES de recuperar y se abstiene sin respaldo</p>
                </div>
              </div>
              <div className="card">
                <div className="card-title">
                  <span>Consultar corpus autorizado (Rol actual: {role})</span>
                  <div style={{ display: "flex", gap: 6 }}>
                    <button className="btn" onClick={() => setRagQuestion("Criterios privados de calificación docente SIS-602")}>Probar documento privado docente (CP-12)</button>
                    <button className="btn" onClick={() => setRagQuestion("¿Cuál es el reglamento de becas deportivas 2026?")}>Probar abstención (CP-11)</button>
                  </div>
                </div>
                <div style={{ display: "flex", gap: 8 }}>
                  <input className="input" value={ragQuestion} onChange={(e) => setRagQuestion(e.target.value)} />
                  <button className="btn primary" onClick={handleRagQuery}><Sparkles size={14} /> Consultar RAG</button>
                </div>
                {ragResult && (
                  <div className="ms-chip" style={{ marginTop: 14, background: ragResult.abstained ? "var(--warn-soft)" : "#fff" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 6 }}>
                      <strong>{ragResult.abstained ? "Abstención controlada" : "Respuesta respaldada por fuentes"}</strong>
                      <span className="mono" style={{ fontSize: 11 }}>{ragResult.modelVersion}</span>
                    </div>
                    <p style={{ fontSize: 13, margin: "0 0 8px" }}>{ragResult.answer}</p>
                    {ragResult.citations.length > 0 && (
                      <div style={{ fontSize: 12, color: "var(--text-secondary)" }}>
                        <strong>Citas:</strong> {ragResult.citations.map((c: any) => `${c.title} (v${c.version}, ${c.scope})`).join(" · ")}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </>
          )}

          {/* TAB 8: ADMIN */}
          {tab === "admin" && (
            <>
              <div className="page-header">
                <div>
                  <h2>Administración Académica, Plantillas, Webhooks e Ingesta RAG</h2>
                  <p>Catálogos institucionales, importación idempotente de matrícula (CP-02) y gestión documental</p>
                </div>
                {role === "estudiante" && (
                  <button className="btn dark" onClick={() => loginAs("admin")}>Cambiar a rol Administrador</button>
                )}
              </div>
              <div className="split-grid">
                <div className="card">
                  <div className="card-title">Catálogos y Webhooks HMAC</div>
                  <p style={{ fontSize: 12.5, color: "var(--text-secondary)" }}>
                    Carreras: <strong>{adminData?.careers?.length ?? 0}</strong> · Materias: <strong>{adminData?.subjects?.length ?? 0}</strong> · Plantillas: <strong>{adminData?.templates?.length ?? 0}</strong> · Webhooks HTTPS: <strong>{adminData?.webhooks?.length ?? 0}</strong>
                  </p>
                  <div className="card-title" style={{ marginTop: 16 }}>Importación CSV Idempotente de Matrícula (CP-02)</div>
                  <div style={{ display: "flex", gap: 8 }}>
                    <input className="input mono" value={csvStudents} onChange={(e) => setCsvStudents(e.target.value)} />
                    <button className="btn primary" onClick={handleImportCsv} disabled={role === "estudiante"}>Importar Lote</button>
                  </div>
                </div>
                <div className="card">
                  <div className="card-title">Ingesta de Documento Curricular al Corpus RAG (RF-12)</div>
                  <input className="input" style={{ marginBottom: 8 }} value={newRagTitle} onChange={(e) => setNewRagTitle(e.target.value)} />
                  <textarea className="textarea" style={{ minHeight: 80, marginBottom: 8 }} value={newRagContent} onChange={(e) => setNewRagContent(e.target.value)} />
                  <button className="btn primary" onClick={handleIngestRagDoc} disabled={role === "estudiante"}>Ingerir en RAG</button>
                </div>
              </div>
            </>
          )}

          {/* TAB 9: JENKINS CI/CD */}
          {tab === "cicd" && (
            <>
              <div className="page-header">
                <div>
                  <h2>Jenkins CI/CD — Automatización de Pruebas TDD y Puertas de Calidad</h2>
                  <p>Consume reportes reales JUnit XML (`reports/junit-*.xml`) y `ci-summary.json` listos para tu servidor Jenkins Linux (`Jenkinsfile`)</p>
                </div>
                <span className={`pill ${ciStatus?.overallStatus === "PASSED" ? "ok" : "warn"}`}>
                  Quality Gate: {ciStatus?.overallStatus ?? "PENDING"}
                </span>
              </div>

              <div className="card" style={{ marginBottom: 16 }}>
                <div className="card-title">
                  <span>Última ejecución del Pipeline ({ciStatus?.executedAt ?? "Sin ejecutar"})</span>
                  <span className="mono" style={{ fontSize: 11.5 }}>npm run ci:local / Jenkinsfile</span>
                </div>
                <table className="table">
                  <thead>
                    <tr>
                      <th>Etapa del Pipeline Jenkins</th>
                      <th>Estado</th>
                      <th>Duración</th>
                      <th>Reporte JUnit XML</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(ciStatus?.stages ?? []).map((st: any) => (
                      <tr key={st.stage}>
                        <td><strong>{st.stage}</strong></td>
                        <td><span className={`pill ${st.status === "PASSED" ? "ok" : "err"}`}>{st.status}</span></td>
                        <td className="mono">{st.durationMs} ms</td>
                        <td className="mono" style={{ fontSize: 11.5 }}>{st.junitReport ?? "web/dist (artefacto)"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="card">
                <div className="card-title">Cómo conectar este repositorio a Jenkins</div>
                <ol style={{ fontSize: 13, color: "var(--text-secondary)", lineHeight: 1.7, margin: 0, paddingLeft: 20 }}>
                  <li>Levanta Jenkins LTS con <code className="mono">docker compose -f docker-compose.jenkins.yml up -d</code> (puerto <code className="mono">8080</code>).</li>
                  <li>Crea un job tipo <strong>Pipeline</strong> apuntando al repositorio y selecciona <strong>Pipeline script from SCM → Jenkinsfile</strong>.</li>
                  <li>En cada push o ejecución manual, Jenkins corre las 6 etapas (TDD Dominio, Seguridad/RAG ACL, Gateway E2E, Build Vite) y grafica automáticamente los resultados de <code className="mono">reports/junit-*.xml</code>.</li>
                </ol>
              </div>
            </>
          )}
        </main>
      </div>
    </div>
  );
}
