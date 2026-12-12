-- NextLab v2: Schemas aislados por microservicio en pg-core (PostgreSQL 16)
-- Cada servicio opera con su propio schema y rol sin acceso cruzado (RNF-02)

CREATE SCHEMA IF NOT EXISTS identity;
CREATE SCHEMA IF NOT EXISTS academic;
CREATE SCHEMA IF NOT EXISTS submissions;
CREATE SCHEMA IF NOT EXISTS integrity;
CREATE SCHEMA IF NOT EXISTS appeals;
CREATE SCHEMA IF NOT EXISTS ai;
CREATE SCHEMA IF NOT EXISTS insights;

-- 1. identity
CREATE TABLE IF NOT EXISTS identity.subjects (
  id UUID PRIMARY KEY,
  oidc_subject TEXT UNIQUE NOT NULL,
  email TEXT UNIQUE NOT NULL,
  full_name TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('estudiante','docente','co_docente','admin')),
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. academic
CREATE TABLE IF NOT EXISTS academic.courses (
  id UUID PRIMARY KEY,
  code TEXT NOT NULL,
  name TEXT NOT NULL,
  semester TEXT NOT NULL,
  section TEXT NOT NULL,
  teacher_id UUID NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (code, semester, section, teacher_id)
);

CREATE TABLE IF NOT EXISTS academic.enrollments (
  id UUID PRIMARY KEY,
  course_id UUID NOT NULL REFERENCES academic.courses(id),
  student_id UUID NOT NULL,
  batch_id TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (course_id, student_id)
);

CREATE TABLE IF NOT EXISTS academic.activities (
  id UUID PRIMARY KEY,
  course_id UUID NOT NULL REFERENCES academic.courses(id),
  title TEXT NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('examen','practica','investigacion','defensa')),
  ai_policy TEXT NOT NULL CHECK (ai_policy IN ('no_permitida','con_declaracion','permitida')),
  trace_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  deadline TIMESTAMPTZ NOT NULL,
  rubric_version INT NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. submissions
CREATE TABLE IF NOT EXISTS submissions.submissions (
  id UUID PRIMARY KEY,
  activity_id UUID NOT NULL,
  student_id UUID NOT NULL,
  current_version INT NOT NULL DEFAULT 1,
  status TEXT NOT NULL DEFAULT 'received',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (activity_id, student_id)
);

CREATE TABLE IF NOT EXISTS submissions.versions (
  id UUID PRIMARY KEY,
  submission_id UUID NOT NULL REFERENCES submissions.submissions(id),
  version_number INT NOT NULL,
  object_key TEXT NOT NULL,
  sha256 TEXT NOT NULL,
  is_late BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (submission_id, version_number)
);

-- 4. integrity
CREATE TABLE IF NOT EXISTS integrity.sessions (
  id UUID PRIMARY KEY,
  activity_id UUID NOT NULL,
  student_id UUID NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('active','closed','abandoned')),
  started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  closed_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS integrity.trace_events (
  id UUID PRIMARY KEY,
  session_id UUID NOT NULL REFERENCES integrity.sessions(id),
  sequence INT NOT NULL,
  event_type TEXT NOT NULL,
  payload JSONB NOT NULL,
  hash TEXT NOT NULL,
  previous_hash TEXT NOT NULL,
  occurred_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (session_id, sequence)
);

CREATE TABLE IF NOT EXISTS integrity.analysis_results (
  id UUID PRIMARY KEY,
  session_id UUID UNIQUE NOT NULL REFERENCES integrity.sessions(id),
  heuristic_score NUMERIC(5,2) NOT NULL,
  coverage NUMERIC(5,2) NOT NULL,
  rule_version TEXT NOT NULL,
  flags JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS integrity.teacher_decisions (
  id UUID PRIMARY KEY,
  submission_id UUID NOT NULL,
  reviewer_id UUID NOT NULL,
  score NUMERIC(5,2) NOT NULL,
  rationale TEXT NOT NULL,
  version INT NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. appeals
CREATE TABLE IF NOT EXISTS appeals.appeals (
  id UUID PRIMARY KEY,
  submission_id UUID NOT NULL,
  student_id UUID NOT NULL,
  reason TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('open','escalated','confirmed','rectified')),
  resolution TEXT,
  reviewer_id UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS appeals.audit_chain (
  id UUID PRIMARY KEY,
  appeal_id UUID NOT NULL REFERENCES appeals.appeals(id),
  sequence INT NOT NULL,
  action TEXT NOT NULL,
  actor_id UUID NOT NULL,
  hash TEXT NOT NULL,
  previous_hash TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (appeal_id, sequence)
);

-- Outbox & idempotency tables (shared pattern per service schema)
CREATE TABLE IF NOT EXISTS integrity.outbox_events (
  event_id UUID PRIMARY KEY,
  event_type TEXT NOT NULL,
  schema_version INT NOT NULL DEFAULT 1,
  payload JSONB NOT NULL,
  published_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS insights.processed_events (
  consumer TEXT NOT NULL,
  event_id UUID NOT NULL,
  processed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (consumer, event_id)
);
