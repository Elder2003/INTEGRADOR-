export type Role = "estudiante" | "docente" | "co_docente" | "admin";

export interface AuthUser {
  id: string;
  email: string;
  fullName: string;
  role: Role;
  campus: string;
}

export interface MicroserviceHealth {
  name: string;
  port: number;
  status: string;
  role: string;
}

export interface HealthResponse {
  status: string;
  architecture: string;
  broker: string;
  services: MicroserviceHealth[];
}

export interface Course {
  id: string;
  code: string;
  name: string;
  semester: string;
  section: string;
  teacherId: string;
  teacherName: string;
}

export interface Activity {
  id: string;
  courseId: string;
  title: string;
  type: "examen" | "practica" | "investigacion" | "defensa";
  aiPolicy: "no_permitida" | "con_declaracion" | "permitida";
  traceEnabled: boolean;
  deadline: string;
  rubricVersion: number;
  instructions: string;
}

const API_BASE = "/api/v1";

export async function apiRequest<T>(
  path: string,
  options: { method?: string; token?: string | null; body?: unknown } = {}
): Promise<T> {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (options.token) headers.Authorization = `Bearer ${options.token}`;

  const res = await fetch(`${API_BASE}${path}`, {
    method: options.method ?? "GET",
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error ?? `Error HTTP ${res.status}`);
  }
  return data as T;
}
