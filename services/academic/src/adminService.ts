import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";

export interface Career {
  id: string;
  code: string;
  name: string;
}

export interface Subject {
  id: string;
  careerId: string;
  code: string;
  name: string;
  semester: number;
}

export interface FormatTemplate {
  id: string;
  name: string;
  allowedExtensions: string[];
  minPages: number;
  maxPages: number;
}

export interface WebhookConfig {
  id: string;
  url: string;
  events: string[];
  secret: string;
  active: boolean;
}

export class AdminService {
  private careers = new Map<string, Career>();
  private subjects = new Map<string, Subject>();
  private templates = new Map<string, FormatTemplate>();
  private webhooks = new Map<string, WebhookConfig>();

  createCareer(input: { code: string; name: string }): Career {
    const code = input.code.trim().toUpperCase();
    for (const c of this.careers.values()) {
      if (c.code === code) throw new Error(`Código de carrera duplicado: ${code}`);
    }
    const career: Career = { id: randomUUID(), code, name: input.name.trim() };
    this.careers.set(career.id, career);
    return career;
  }

  createSubject(input: { careerId: string; code: string; name: string; semester: number }): Subject {
    if (!this.careers.has(input.careerId)) {
      throw new Error("Carrera referenciada no existe");
    }
    const subject: Subject = {
      id: randomUUID(),
      careerId: input.careerId,
      code: input.code.trim().toUpperCase(),
      name: input.name.trim(),
      semester: input.semester
    };
    this.subjects.set(subject.id, subject);
    return subject;
  }

  createFormatTemplate(input: Omit<FormatTemplate, "id">): FormatTemplate {
    const tpl: FormatTemplate = { id: randomUUID(), ...input };
    this.templates.set(tpl.id, tpl);
    return tpl;
  }

  registerWebhook(input: { url: string; events: string[]; secret: string }): WebhookConfig {
    const parsed = new URL(input.url);
    if (parsed.protocol !== "https:") {
      throw new Error("El webhook debe usar HTTPS");
    }
    const wh: WebhookConfig = {
      id: randomUUID(),
      url: parsed.toString(),
      events: input.events,
      secret: input.secret,
      active: true
    };
    this.webhooks.set(wh.id, wh);
    return wh;
  }

  signWebhookPayload(webhookId: string, payload: Record<string, unknown>): string {
    const wh = this.webhooks.get(webhookId);
    if (!wh) throw new Error("Webhook no encontrado");
    return createHmac("sha256", wh.secret).update(JSON.stringify(payload)).digest("hex");
  }

  verifyWebhookSignature(webhookId: string, payload: Record<string, unknown>, signature: string): boolean {
    const expected = this.signWebhookPayload(webhookId, payload);
    const a = Buffer.from(signature);
    const b = Buffer.from(expected);
    return a.length === b.length && timingSafeEqual(a, b);
  }

  listAll() {
    return {
      careers: Array.from(this.careers.values()),
      subjects: Array.from(this.subjects.values()),
      templates: Array.from(this.templates.values()),
      webhooks: Array.from(this.webhooks.values()).map(({ secret: _s, ...safe }) => safe)
    };
  }
}
