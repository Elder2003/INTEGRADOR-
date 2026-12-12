import { randomUUID } from "node:crypto";
import type { AiPolicy } from "../../integrity/src/service.ts";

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
  aiPolicy: AiPolicy;
  traceEnabled: boolean;
  deadline: string;
  rubricVersion: number;
  instructions: string;
}

export interface Enrollment {
  id: string;
  courseId: string;
  studentId: string;
  batchId: string;
  status: "active" | "withdrawn";
}

export interface CoTeachingGrant {
  id: string;
  activityId: string;
  userId: string;
  permissions: string[];
  active: boolean;
}

export class AcademicService {
  private courses = new Map<string, Course>();
  private activities = new Map<string, Activity>();
  private enrollments: Enrollment[] = [];
  private grants: CoTeachingGrant[] = [];

  createCourse(input: Omit<Course, "id"> & { id?: string }): Course {
    const course: Course = { id: input.id ?? randomUUID(), ...input };
    this.courses.set(course.id, course);
    return course;
  }

  createActivity(input: Omit<Activity, "id"> & { id?: string }): Activity {
    if (!this.courses.has(input.courseId)) {
      throw new Error("Curso no encontrado");
    }
    const act: Activity = { id: input.id ?? randomUUID(), ...input };
    this.activities.set(act.id, act);
    return act;
  }

  /**
   * CP-02: Importación repetida de matrícula es idempotente y reporta resumen sin duplicar.
   */
  importEnrollments(
    courseId: string,
    studentIds: string[],
    batchId: string
  ): { added: number; skippedDuplicates: number } {
    let added = 0;
    let skippedDuplicates = 0;
    for (const studentId of studentIds) {
      const exists = this.enrollments.some(
        (e) => e.courseId === courseId && e.studentId === studentId && e.status === "active"
      );
      if (exists) {
        skippedDuplicates += 1;
        continue;
      }
      this.enrollments.push({
        id: randomUUID(),
        courseId,
        studentId,
        batchId,
        status: "active"
      });
      added += 1;
    }
    return { added, skippedDuplicates };
  }

  isStudentEnrolledInActivity(studentId: string, activityId: string): boolean {
    const act = this.activities.get(activityId);
    if (!act) return false;
    return this.enrollments.some(
      (e) => e.courseId === act.courseId && e.studentId === studentId && e.status === "active"
    );
  }

  grantCoTeaching(activityId: string, userId: string, permissions: string[]): CoTeachingGrant {
    const existing = this.grants.find((g) => g.activityId === activityId && g.userId === userId);
    if (existing) {
      existing.permissions = permissions;
      existing.active = true;
      return existing;
    }
    const grant: CoTeachingGrant = {
      id: randomUUID(),
      activityId,
      userId,
      permissions,
      active: true
    };
    this.grants.push(grant);
    return grant;
  }

  revokeCoTeaching(activityId: string, userId: string): boolean {
    const existing = this.grants.find((g) => g.activityId === activityId && g.userId === userId);
    if (!existing) return false;
    existing.active = false;
    return true;
  }

  hasCoTeachingAccess(activityId: string, userId: string): boolean {
    return this.grants.some((g) => g.activityId === activityId && g.userId === userId && g.active);
  }

  getActivity(id: string): Activity | undefined {
    return this.activities.get(id);
  }

  listCourses(): Course[] {
    return Array.from(this.courses.values());
  }

  listActivities(): Activity[] {
    return Array.from(this.activities.values());
  }

  listEnrollments(): Enrollment[] {
    return [...this.enrollments];
  }
}
