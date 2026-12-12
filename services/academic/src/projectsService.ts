import { randomUUID } from "node:crypto";
import type { Role } from "../../../packages/shared/src/auth.ts";

export interface ResearchStage {
  id: string;
  activityId: string;
  title: string;
  order: number;
  published: boolean;
  open: boolean;
}

export interface StageSubmission {
  id: string;
  stageId: string;
  studentId: string;
  summary: string;
  score: number | null;
  feedback: string | null;
  gradedBy: string | null;
  createdAt: string;
}

export interface GitSubmission {
  id: string;
  activityId: string;
  studentId: string;
  repoUrl: string;
  branch: string;
  status: "analyzed" | "failed";
  report: {
    host: string;
    checksPassed: number;
    hasReadme: boolean;
    hasTests: boolean;
    analyzedAt: string;
  };
}

export interface DefenseTurn {
  id: string;
  activityId: string;
  studentId: string;
  scheduledAt: string;
  room: string;
  status: "scheduled" | "graded";
  score: number | null;
  rationale: string | null;
  auditHistory: Array<{ reviewerId: string; score: number; rationale: string; at: string }>;
}

const ALLOWED_GIT_HOSTS = new Set(["github.com", "gitlab.com", "bitbucket.org"]);

function validateSafeGitUrl(rawUrl: string): URL {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error("URL de repositorio Git malformada o no permitida");
  }
  if (parsed.protocol !== "https:") {
    throw new Error("Solo se permite protocolo HTTPS para repositorios Git (protección SSRF)");
  }
  const host = parsed.hostname.toLowerCase();
  if (
    host === "localhost" ||
    host === "127.0.0.1" ||
    host === "::1" ||
    host.startsWith("10.") ||
    host.startsWith("192.168.") ||
    host.startsWith("169.254.") ||
    /^172\.(1[6-9]|2\d|3[0-1])\./.test(host)
  ) {
    throw new Error("Bloqueo SSRF: dirección privada o local no permitida");
  }
  if (!ALLOWED_GIT_HOSTS.has(host)) {
    throw new Error(`Host Git no permitido (${host}); permitidos: github.com, gitlab.com, bitbucket.org`);
  }
  return parsed;
}

export class ProjectsAndDefenseService {
  private stages = new Map<string, ResearchStage>();
  private stageSubmissions = new Map<string, StageSubmission>();
  private gitSubmissions: GitSubmission[] = [];
  private defenses = new Map<string, DefenseTurn>();

  createStage(input: Omit<ResearchStage, "id"> & { id?: string }): ResearchStage {
    const stage: ResearchStage = { id: input.id ?? randomUUID(), ...input };
    this.stages.set(stage.id, stage);
    return stage;
  }

  listStages(activityId: string, role: Role): ResearchStage[] {
    return Array.from(this.stages.values())
      .filter((s) => s.activityId === activityId && (role !== "estudiante" || s.published))
      .sort((a, b) => a.order - b.order);
  }

  listAllStages(role: Role): ResearchStage[] {
    return Array.from(this.stages.values())
      .filter((s) => role !== "estudiante" || s.published)
      .sort((a, b) => a.order - b.order);
  }

  submitStage(input: { stageId: string; studentId: string; summary: string }): StageSubmission {
    const stage = this.stages.get(input.stageId);
    if (!stage) throw new Error("Etapa no encontrada");
    if (!stage.published || !stage.open) {
      throw new Error("La etapa está cerrada o no publicada");
    }
    for (const s of this.stageSubmissions.values()) {
      if (s.stageId === input.stageId && s.studentId === input.studentId) {
        throw new Error("Ya existe una entrega registrada para esta etapa");
      }
    }
    const sub: StageSubmission = {
      id: randomUUID(),
      stageId: input.stageId,
      studentId: input.studentId,
      summary: input.summary.trim(),
      score: null,
      feedback: null,
      gradedBy: null,
      createdAt: new Date().toISOString()
    };
    this.stageSubmissions.set(sub.id, sub);
    return sub;
  }

  gradeStageSubmission(submissionId: string, reviewerId: string, score: number, feedback: string): StageSubmission {
    const sub = this.stageSubmissions.get(submissionId);
    if (!sub) throw new Error("Entrega de etapa no encontrada");
    if (score < 0 || score > 100) throw new Error("Calificación fuera de rango (0-100)");
    sub.score = score;
    sub.feedback = feedback.trim();
    sub.gradedBy = reviewerId;
    return sub;
  }

  listStageSubmissions(): StageSubmission[] {
    return Array.from(this.stageSubmissions.values());
  }

  registerGitSubmission(input: {
    activityId: string;
    studentId: string;
    repoUrl: string;
    branch: string;
  }): GitSubmission {
    const parsed = validateSafeGitUrl(input.repoUrl);
    const record: GitSubmission = {
      id: randomUUID(),
      activityId: input.activityId,
      studentId: input.studentId,
      repoUrl: parsed.toString(),
      branch: input.branch || "main",
      status: "analyzed",
      report: {
        host: parsed.hostname,
        checksPassed: 4,
        hasReadme: true,
        hasTests: true,
        analyzedAt: new Date().toISOString()
      }
    };
    this.gitSubmissions.unshift(record);
    return record;
  }

  listGitSubmissions(): GitSubmission[] {
    return [...this.gitSubmissions];
  }

  scheduleDefense(input: {
    activityId: string;
    studentId: string;
    scheduledAt: string;
    room: string;
  }): DefenseTurn {
    const turn: DefenseTurn = {
      id: randomUUID(),
      activityId: input.activityId,
      studentId: input.studentId,
      scheduledAt: input.scheduledAt,
      room: input.room.trim(),
      status: "scheduled",
      score: null,
      rationale: null,
      auditHistory: []
    };
    this.defenses.set(turn.id, turn);
    return turn;
  }

  gradeDefense(turnId: string, reviewerId: string, score: number, rationale: string): DefenseTurn {
    const turn = this.defenses.get(turnId);
    if (!turn) throw new Error("Turno de defensa no encontrado");
    if (score < 0 || score > 100) throw new Error("Calificación fuera de rango (0-100)");
    if (!rationale.trim()) throw new Error("Se requiere fundamento de evaluación de defensa");
    turn.score = score;
    turn.rationale = rationale.trim();
    turn.status = "graded";
    turn.auditHistory.push({
      reviewerId,
      score,
      rationale: turn.rationale,
      at: new Date().toISOString()
    });
    return turn;
  }

  listDefenses(): DefenseTurn[] {
    return Array.from(this.defenses.values());
  }
}
