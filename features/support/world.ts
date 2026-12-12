import { setWorldConstructor, World, type IWorldOptions } from "@cucumber/cucumber";
import type http from "node:http";

export interface HttpResult {
  status: number;
  body: any;
  rawText: string;
  contentType: string;
}

export const sharedServerState: {
  server: http.Server | null;
  baseUrl: string;
} = {
  server: null,
  baseUrl: ""
};

export class NextLabWorld extends World {
  tokens: Record<string, string> = {};
  users: Record<string, any> = {};
  lastResult: HttpResult | null = null;
  ctx: Record<string, any> = {};

  constructor(options: IWorldOptions) {
    super(options);
  }

  get baseUrl(): string {
    return sharedServerState.baseUrl;
  }

  async request(
    method: string,
    path: string,
    options: { role?: string; body?: Record<string, unknown> } = {}
  ): Promise<HttpResult> {
    const headers: Record<string, string> = {};
    if (options.body !== undefined) {
      headers["Content-Type"] = "application/json";
    }
    if (options.role) {
      const token = this.tokens[options.role];
      if (!token) {
        throw new Error(`No hay token autenticado para el rol "${options.role}"`);
      }
      headers["Authorization"] = `Bearer ${token}`;
    }

    const response = await fetch(`${this.baseUrl}${path}`, {
      method,
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined
    });

    const rawText = await response.text();
    const contentType = response.headers.get("content-type") ?? "";
    let body: any = null;
    if (rawText && contentType.includes("application/json")) {
      body = JSON.parse(rawText);
    }

    this.lastResult = {
      status: response.status,
      body,
      rawText,
      contentType
    };
    return this.lastResult;
  }

  async loginAs(role: string): Promise<void> {
    const res = await this.request("POST", "/api/v1/identity/login", {
      body: { role }
    });
    if (res.status !== 200 || !res.body?.token) {
      throw new Error(`Falló autenticación para rol ${role}: HTTP ${res.status}`);
    }
    this.tokens[role] = res.body.token;
    this.users[role] = res.body.user;
  }
}

setWorldConstructor(NextLabWorld);
