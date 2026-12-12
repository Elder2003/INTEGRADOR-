import { randomUUID } from "node:crypto";
import {
  appendChainedEvent,
  verifyHashChain,
  type ChainedEvent,
  type ChainVerificationResult
} from "../../../packages/shared/src/hashChain.ts";
import { OutboxStore, type EventBus } from "../../../packages/shared/src/eventBus.ts";

export type AiPolicy = "no_permitida" | "con_declaracion" | "permitida";

export interface IntegrityDependencies {
  isEnrolled: (studentId: string, activityId: string) => boolean;
  getActivityPolicy: (activityId: string) => AiPolicy;
  requestAiSynthesis?: (summary: Record<string, unknown>) => Promise<string>;
}

export interface EvaluationSession {
  id: string;
  activityId: string;
  studentId: string;
  status: "active" | "closed";
  startedAt: string;
  closedAt: string | null;
  traces: ChainedEvent[];
}

export interface HeuristicAnalysis {
  id: string;
  sessionId: string;
  activityId: string;
  studentId: string;
  heuristicScore: number;
  coverage: number;
  ruleVersion: string;
  aiPolicyContext: AiPolicy;
  flags: Array<{ code: string; weight: number; detail: string }>;
  temporalMetrics: {
    eventsPerMinute: number;
    suspiciousSequences: number;
  };
  baselineComparison: {
    priorSessions: number;
    avgPriorScore: number;
    deltaVsBaseline: number;
  };
  requiresHumanReview: boolean;
  aiSynthesisStatus: "ok" | "degraded" | "skipped";
  aiSynthesisText: string | null;
  createdAt: string;
}

export interface TeacherDecision {
  id: string;
  submissionId: string;
  sessionId: string;
  reviewerId: string;
  score: number;
  rationale: string;
  version: number;
  createdAt: string;
}

export class IntegrityService {
  private sessions = new Map<string, EvaluationSession>();
  private analyses = new Map<string, HeuristicAnalysis>();
  private decisions: TeacherDecision[] = [];
  private seenClientEvents = new Map<string, Set<string>>();
  private studentBaseline = new Map<string, { totalSessions: number; sumScores: number }>();
  private outbox: OutboxStore;
  private deps: IntegrityDependencies;

  constructor(bus: EventBus, deps: IntegrityDependencies) {
    this.outbox = new OutboxStore(bus);
    this.deps = deps;
  }

  openSession(input: { studentId: string; activityId: string }): EvaluationSession {
    if (!this.deps.isEnrolled(input.studentId, input.activityId)) {
      throw new Error("Acceso denegado: estudiante no matriculado en la actividad");
    }
    for (const s of this.sessions.values()) {
      if (s.studentId === input.studentId && s.activityId === input.activityId && s.status === "active") {
        return s;
      }
    }
    const id = randomUUID();
    const session: EvaluationSession = {
      id,
      activityId: input.activityId,
      studentId: input.studentId,
      status: "active",
      startedAt: new Date().toISOString(),
      closedAt: null,
      traces: []
    };
    session.traces.push(
      appendChainedEvent(session.traces, {
        type: "session_opened",
        payload: { activityId: input.activityId, noticeAccepted: true }
      })
    );
    this.sessions.set(id, session);
    return session;
  }

  recordTrace(
    sessionId: string,
    studentId: string,
    event: { type: string; payload: Record<string, unknown>; occurredAt?: string }
  ): ChainedEvent {
    const session = this.sessions.get(sessionId);
    if (!session) throw new Error("Sesión no encontrada");
    if (session.studentId !== studentId) throw new Error("Acceso denegado: sesión pertenece a otro estudiante");
    if (session.status !== "active") throw new Error("La sesión ya está cerrada");

    const chained = appendChainedEvent(session.traces, event);
    session.traces.push(chained);
    return chained;
  }

  /**
   * TRC-05: Ingesta de lote offline idempotente por clientEventId.
   */
  recordTraceBatch(
    sessionId: string,
    studentId: string,
    events: Array<{ clientEventId: string; type: string; payload: Record<string, unknown>; occurredAt?: string }>
  ): { accepted: number; duplicatesIgnored: number; totalTraces: number } {
    const session = this.sessions.get(sessionId);
    if (!session) throw new Error("Sesión no encontrada");
    if (session.studentId !== studentId) throw new Error("Acceso denegado: sesión pertenece a otro estudiante");
    if (session.status !== "active") throw new Error("La sesión ya está cerrada");

    let seen = this.seenClientEvents.get(sessionId);
    if (!seen) {
      seen = new Set<string>();
      this.seenClientEvents.set(sessionId, seen);
    }

    let accepted = 0;
    let duplicatesIgnored = 0;
    for (const ev of events) {
      if (ev.clientEventId && seen.has(ev.clientEventId)) {
        duplicatesIgnored += 1;
        continue;
      }
      const chained = appendChainedEvent(session.traces, {
        type: ev.type,
        payload: { ...ev.payload, offlineSynced: true },
        occurredAt: ev.occurredAt
      });
      session.traces.push(chained);
      if (ev.clientEventId) seen.add(ev.clientEventId);
      accepted += 1;
    }
    return { accepted, duplicatesIgnored, totalTraces: session.traces.length };
  }

  /**
   * Mejora 3.1: Paginación cursor-based sobre trace_events (por secuencia).
   */
  getSessionTracesPaginated(
    sessionId: string,
    cursor = 0,
    limit = 50
  ): { data: ChainedEvent[]; nextCursor: number | null; hasMore: boolean } {
    const session = this.sessions.get(sessionId);
    if (!session) throw new Error("Sesión no encontrada");
    const filtered = session.traces.filter((t) => t.sequence > cursor);
    const data = filtered.slice(0, limit);
    const hasMore = filtered.length > limit;
    const nextCursor = hasMore && data.length > 0 ? data[data.length - 1].sequence : null;
    return { data, nextCursor, hasMore };
  }

  async closeSession(sessionId: string, studentId: string): Promise<EvaluationSession> {
    const session = this.sessions.get(sessionId);
    if (!session) throw new Error("Sesión no encontrada");
    if (session.studentId !== studentId) throw new Error("Acceso denegado: sesión ajena");

    // Idempotencia ante doble cierre (CP-03)
    if (session.status === "closed") {
      return session;
    }

    session.traces.push(
      appendChainedEvent(session.traces, {
        type: "session_closed",
        payload: { totalEvents: session.traces.length + 1 }
      })
    );
    session.status = "closed";
    session.closedAt = new Date().toISOString();

    this.outbox.stage("integrity.session.closed", "integrity", session.id, {
      sessionId: session.id,
      activityId: session.activityId,
      studentId: session.studentId,
      closedAt: session.closedAt
    });
    await this.outbox.flush();

    await this.runHeuristicAnalysis(session);
    return session;
  }

  private async runHeuristicAnalysis(session: EvaluationSession): Promise<HeuristicAnalysis> {
    if (this.analyses.has(session.id)) {
      return this.analyses.get(session.id)!;
    }

    const aiPolicy = this.deps.getActivityPolicy(session.activityId);
    const flags: HeuristicAnalysis["flags"] = [];
    let score = 0;

    const blurs = session.traces.filter((t) => t.type === "tab_blur");
    const pastes = session.traces.filter((t) => t.type === "paste_action");

    if (blurs.length > 0) {
      const weight = aiPolicy === "permitida" ? 8 : 25;
      score += weight;
      flags.push({
        code: "TAB_FOCUS_SHIFT",
        weight,
        detail: `${blurs.length} cambio(s) de foco registrados (política IA: ${aiPolicy}).`
      });
    }

    if (pastes.length > 0) {
      const totalChars = pastes.reduce((acc, p) => acc + Number(p.payload.charCount ?? 0), 0);
      const weight = aiPolicy === "permitida" ? 10 : totalChars > 200 ? 40 : 20;
      score += weight;
      flags.push({
        code: "CLIPBOARD_PASTE",
        weight,
        detail: `${pastes.length} evento(s) de pegado (${totalChars} caracteres declarados; política IA: ${aiPolicy}).`
      });
    }

    // Mejora 4.1: Análisis temporal — detección de ráfaga tab_blur -> paste_action (< 10s)
    let suspiciousSequences = 0;
    for (let i = 0; i < session.traces.length - 1; i++) {
      const curr = session.traces[i];
      const next = session.traces[i + 1];
      if (curr.type === "tab_blur" && next.type === "paste_action") {
        const dtMs = new Date(next.occurredAt).getTime() - new Date(curr.occurredAt).getTime();
        if (dtMs >= 0 && dtMs <= 10_000) {
          suspiciousSequences += 1;
        }
      }
    }
    if (suspiciousSequences > 0) {
      const weight = aiPolicy === "permitida" ? 5 : 20;
      score += weight;
      flags.push({
        code: "BURST_BLUR_TO_PASTE",
        weight,
        detail: `${suspiciousSequences} secuencia(s) rápida(s) cambio de foco → pegado (< 10s).`
      });
    }

    const durationMin = Math.max(
      1,
      (new Date(session.closedAt ?? new Date().toISOString()).getTime() - new Date(session.startedAt).getTime()) / 60_000
    );
    const eventsPerMinute = Number((session.traces.length / durationMin).toFixed(2));
    const finalScore = Math.min(100, score);

    // Mejora 4.2: Baseline histórico por estudiante
    const prior = this.studentBaseline.get(session.studentId) ?? { totalSessions: 0, sumScores: 0 };
    const avgPriorScore = prior.totalSessions > 0 ? Number((prior.sumScores / prior.totalSessions).toFixed(2)) : 0;
    const baselineComparison = {
      priorSessions: prior.totalSessions,
      avgPriorScore,
      deltaVsBaseline: Number((finalScore - avgPriorScore).toFixed(2))
    };
    this.studentBaseline.set(session.studentId, {
      totalSessions: prior.totalSessions + 1,
      sumScores: prior.sumScores + finalScore
    });

    let aiSynthesisStatus: HeuristicAnalysis["aiSynthesisStatus"] = "skipped";
    let aiSynthesisText: string | null = null;
    if (this.deps.requestAiSynthesis) {
      try {
        aiSynthesisText = await this.deps.requestAiSynthesis({
          sessionId: session.id,
          aiPolicy,
          heuristicScore: finalScore,
          flags
        });
        aiSynthesisStatus = "ok";
      } catch {
        // Degradación controlada (CP-10 / RNF-13)
        aiSynthesisStatus = "degraded";
        aiSynthesisText = null;
      }
    }

    const result: HeuristicAnalysis = {
      id: randomUUID(),
      sessionId: session.id,
      activityId: session.activityId,
      studentId: session.studentId,
      heuristicScore: finalScore,
      coverage: session.traces.length >= 2 ? 100 : 50,
      ruleVersion: "heuristics-v2.1.0-temporal",
      aiPolicyContext: aiPolicy,
      flags,
      temporalMetrics: { eventsPerMinute, suspiciousSequences },
      baselineComparison,
      requiresHumanReview: true,
      aiSynthesisStatus,
      aiSynthesisText,
      createdAt: new Date().toISOString()
    };

    this.analyses.set(session.id, result);
    this.outbox.stage("integrity.analysis.completed", "integrity", session.id, {
      analysisId: result.id,
      sessionId: session.id,
      activityId: session.activityId,
      studentId: session.studentId,
      heuristicScore: result.heuristicScore,
      aiPolicyContext: result.aiPolicyContext
    });
    await this.outbox.flush();
    return result;
  }

  recordTeacherDecision(input: {
    submissionId: string;
    sessionId: string;
    reviewerId: string;
    score: number;
    rationale: string;
  }): TeacherDecision {
    if (!input.rationale.trim()) {
      throw new Error("La decisión docente requiere fundamento explícito");
    }
    if (input.score < 0 || input.score > 100) {
      throw new Error("La calificación debe estar entre 0 y 100");
    }
    const existing = this.decisions.filter((d) => d.submissionId === input.submissionId);
    const decision: TeacherDecision = {
      id: randomUUID(),
      submissionId: input.submissionId,
      sessionId: input.sessionId,
      reviewerId: input.reviewerId,
      score: input.score,
      rationale: input.rationale.trim(),
      version: existing.length + 1,
      createdAt: new Date().toISOString()
    };
    this.decisions.push(decision);
    return decision;
  }

  getSession(sessionId: string): EvaluationSession | undefined {
    return this.sessions.get(sessionId);
  }

  verifySessionChain(sessionId: string): ChainVerificationResult {
    const session = this.sessions.get(sessionId);
    if (!session) return { valid: false, brokenAtSequence: 0, reason: "Sesión no encontrada" };
    return verifyHashChain(session.traces);
  }

  listSessions(): EvaluationSession[] {
    return Array.from(this.sessions.values());
  }

  listAnalysesBySession(sessionId: string): HeuristicAnalysis[] {
    const a = this.analyses.get(sessionId);
    return a ? [a] : [];
  }

  listAllAnalyses(): HeuristicAnalysis[] {
    return Array.from(this.analyses.values());
  }

  listDecisions(): TeacherDecision[] {
    return [...this.decisions];
  }
}
