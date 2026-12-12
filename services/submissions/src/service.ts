import { createHash, randomUUID } from "node:crypto";
import { OutboxStore, type EventBus } from "../../../packages/shared/src/eventBus.ts";

export interface SubmissionVersion {
  id: string;
  versionNumber: number;
  fileName: string;
  contentPreview: string;
  sha256: string;
  isLate: boolean;
  createdAt: string;
}

export interface Submission {
  id: string;
  activityId: string;
  studentId: string;
  currentVersion: number;
  status: "received" | "graded" | "rectified";
  versions: SubmissionVersion[];
}

export class SubmissionsService {
  private submissions = new Map<string, Submission>();
  private outbox: OutboxStore;

  constructor(bus: EventBus) {
    this.outbox = new OutboxStore(bus);
  }

  async submit(input: {
    activityId: string;
    studentId: string;
    fileName: string;
    content: string;
    deadline: string;
  }): Promise<Submission> {
    if (!input.content.trim()) {
      throw new Error("El contenido de la entrega no puede estar vacío");
    }
    const sha256 = createHash("sha256").update(input.content).digest("hex");
    const now = new Date();
    const isLate = now.getTime() > new Date(input.deadline).getTime();

    let sub = Array.from(this.submissions.values()).find(
      (s) => s.activityId === input.activityId && s.studentId === input.studentId
    );
    if (!sub) {
      sub = {
        id: randomUUID(),
        activityId: input.activityId,
        studentId: input.studentId,
        currentVersion: 0,
        status: "received",
        versions: []
      };
      this.submissions.set(sub.id, sub);
    }

    const versionNumber = sub.versions.length + 1;
    sub.versions.push({
      id: randomUUID(),
      versionNumber,
      fileName: input.fileName,
      contentPreview: input.content.slice(0, 600),
      sha256,
      isLate,
      createdAt: now.toISOString()
    });
    sub.currentVersion = versionNumber;

    this.outbox.stage("submissions.submission.created", "submissions", sub.id, {
      submissionId: sub.id,
      activityId: sub.activityId,
      studentId: sub.studentId,
      versionNumber,
      sha256,
      isLate
    });
    await this.outbox.flush();
    return sub;
  }

  listSubmissions(): Submission[] {
    return Array.from(this.submissions.values());
  }

  getSubmission(id: string): Submission | undefined {
    return this.submissions.get(id);
  }
}
