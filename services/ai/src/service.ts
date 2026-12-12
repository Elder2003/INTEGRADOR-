import type { Role } from "../../../packages/shared/src/auth.ts";

export interface RagDocument {
  id: string;
  title: string;
  scope: "curricular" | "docente";
  courseId: string | null;
  version: number;
  content: string;
}

export interface RagCitation {
  documentId: string;
  title: string;
  version: number;
  scope: "curricular" | "docente";
  excerpt: string;
}

export interface RagQueryResponse {
  abstained: boolean;
  answer: string;
  citations: RagCitation[];
  modelVersion: string;
}

function tokenize(text: string): Set<string> {
  return new Set(
    text
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9\s]/g, " ")
      .split(/\s+/)
      .filter((w) => w.length >= 4)
  );
}

export class AiRagService {
  private documents: RagDocument[] = [];

  ingestDocument(doc: RagDocument): RagDocument {
    this.documents = this.documents.filter((d) => d.id !== doc.id);
    this.documents.push(doc);
    return doc;
  }

  listDocuments(role: Role, allowedCourseIds: string[]): RagDocument[] {
    return this.filterByAcl(role, allowedCourseIds);
  }

  private filterByAcl(role: Role, allowedCourseIds: string[]): RagDocument[] {
    return this.documents.filter((doc) => {
      if (doc.scope === "curricular") return true;
      if (role === "admin") return true;
      if (role === "docente" || role === "co_docente") {
        return doc.courseId !== null && allowedCourseIds.includes(doc.courseId);
      }
      // Estudiantes nunca acceden a documentos de ámbito privado docente (CP-12)
      return false;
    });
  }

  query(input: { question: string; role: Role; allowedCourseIds: string[] }): RagQueryResponse {
    // Pre-filtro ACL ANTES de la recuperación (CP-12)
    const authorizedDocs = this.filterByAcl(input.role, input.allowedCourseIds);
    const qTokens = tokenize(input.question);

    const scored = authorizedDocs
      .map((doc) => {
        const dTokens = tokenize(`${doc.title} ${doc.content}`);
        let overlap = 0;
        for (const t of qTokens) {
          if (dTokens.has(t)) overlap += 1;
        }
        return { doc, overlap };
      })
      .filter((x) => x.overlap >= 2)
      .sort((a, b) => b.overlap - a.overlap);

    if (scored.length === 0) {
      return {
        abstained: true,
        answer:
          "Abstención controlada: no existe respaldo documental autorizado en el corpus actual para responder esta consulta sin inventar información.",
        citations: [],
        modelVersion: "rag-v2-acl-deterministic"
      };
    }

    const top = scored.slice(0, 2);
    const citations: RagCitation[] = top.map(({ doc }) => ({
      documentId: doc.id,
      title: doc.title,
      version: doc.version,
      scope: doc.scope,
      excerpt: doc.content.slice(0, 180)
    }));

    const answer =
      `Con base en ${citations.map((c) => `"${c.title}" (v${c.version})`).join(" y ")}: ` +
      top.map(({ doc }) => doc.content).join(" ");

    return {
      abstained: false,
      answer,
      citations,
      modelVersion: "rag-v2-acl-deterministic"
    };
  }
}
