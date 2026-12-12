import { randomUUID } from "node:crypto";
import {
  appendChainedEvent,
  verifyHashChain,
  type ChainedEvent,
  type ChainVerificationResult
} from "../../../packages/shared/src/hashChain.ts";
import { OutboxStore, type EventBus } from "../../../packages/shared/src/eventBus.ts";

export type AppealStatus = "open" | "escalated" | "confirmed" | "rectified";
export type AppealType = "analysis_dispute" | "grade_dispute";

export interface AppealRecord {
  id: string;
  submissionId: string;
  studentId: string;
  type: AppealType;
  reason: string;
  status: AppealStatus;
  resolution: string | null;
  reviewerId: string | null;
  newScore: number | null;
  createdAt: string;
  resolvedAt: string | null;
  auditChain: ChainedEvent[];
}

export class AppealsService {
  private appeals = new Map<string, AppealRecord>();
  private outbox: OutboxStore;

  constructor(bus: EventBus) {
    this.outbox = new OutboxStore(bus);
  }

  async createAppeal(input: {
    submissionId: string;
    studentId: string;
    type?: AppealType;
    reason: string;
  }): Promise<AppealRecord> {
    if (!input.reason.trim()) {
      throw new Error("El motivo de la apelación es obligatorio");
    }
    const appealType: AppealType = input.type ?? "grade_dispute";
    for (const a of this.appeals.values()) {
      if (
        a.submissionId === input.submissionId &&
        a.type === appealType &&
        (a.status === "open" || a.status === "escalated")
      ) {
        throw new Error(`Ya existe una apelación activa o duplicada de tipo ${appealType} para esta entrega`);
      }
    }

    const id = randomUUID();
    const auditChain: ChainedEvent[] = [];
    auditChain.push(
      appendChainedEvent(auditChain, {
        type: "appeal_created",
        payload: { submissionId: input.submissionId, studentId: input.studentId, appealType, reason: input.reason }
      })
    );

    const record: AppealRecord = {
      id,
      submissionId: input.submissionId,
      studentId: input.studentId,
      type: appealType,
      reason: input.reason.trim(),
      status: "open",
      resolution: null,
      reviewerId: null,
      newScore: null,
      createdAt: new Date().toISOString(),
      resolvedAt: null,
      auditChain
    };
    this.appeals.set(id, record);

    this.outbox.stage("appeals.appeal.created", "appeals", id, {
      appealId: id,
      submissionId: record.submissionId,
      studentId: record.studentId
    });
    await this.outbox.flush();
    return record;
  }

  async resolveAppeal(input: {
    appealId: string;
    reviewerId: string;
    outcome: "confirmed" | "rectified" | "escalated";
    resolution: string;
    newScore?: number;
  }): Promise<AppealRecord> {
    const record = this.appeals.get(input.appealId);
    if (!record) throw new Error("Apelación no encontrada");
    if (record.status === "confirmed" || record.status === "rectified") {
      throw new Error("La apelación ya fue resuelta");
    }
    if (!input.resolution.trim()) {
      throw new Error("La resolución debe incluir fundamento");
    }

    record.status = input.outcome;
    record.resolution = input.resolution.trim();
    record.reviewerId = input.reviewerId;
    record.newScore = input.outcome === "rectified" ? (input.newScore ?? null) : null;
    record.resolvedAt = input.outcome === "escalated" ? null : new Date().toISOString();

    record.auditChain.push(
      appendChainedEvent(record.auditChain, {
        type: `appeal_${input.outcome}`,
        payload: {
          reviewerId: input.reviewerId,
          resolution: record.resolution,
          newScore: record.newScore
        }
      })
    );

    if (input.outcome === "confirmed" || input.outcome === "rectified") {
      this.outbox.stage("appeals.appeal.resolved", "appeals", record.id, {
        appealId: record.id,
        submissionId: record.submissionId,
        studentId: record.studentId,
        outcome: record.status,
        newScore: record.newScore,
        reviewerId: record.reviewerId
      });
      await this.outbox.flush();
    }
    return record;
  }

  verifyAuditChain(appealId: string): ChainVerificationResult {
    const record = this.appeals.get(appealId);
    if (!record) return { valid: false, brokenAtSequence: 0, reason: "Apelación no encontrada" };
    return verifyHashChain(record.auditChain);
  }

  listAppeals(): AppealRecord[] {
    return Array.from(this.appeals.values());
  }
}
