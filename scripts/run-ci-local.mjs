import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const REPORTS_DIR = path.join(ROOT, "reports");
fs.mkdirSync(REPORTS_DIR, { recursive: true });

const stages = [
  {
    name: "Backend TDD & Domain Unit Suite",
    junit: path.join(REPORTS_DIR, "junit-domain.xml"),
    cmd: "node",
    args: [
      "--test",
      "--test-reporter=spec",
      "--test-reporter-destination=stdout",
      "--test-reporter=junit",
      `--test-reporter-destination=${path.join(REPORTS_DIR, "junit-domain.xml")}`,
      "packages/shared/test/hashChain.test.ts",
      "packages/shared/test/eventBus.test.ts",
      "services/academic/test/academic.test.ts",
      "services/academic/test/projects.test.ts",
      "services/academic/test/admin.test.ts",
      "services/integrity/test/integrity.test.ts",
      "services/integrity/test/improvements.test.ts",
      "services/appeals/test/appeals.test.ts"
    ]
  },
  {
    name: "Security & RAG ACL Adversarial Suite",
    junit: path.join(REPORTS_DIR, "junit-security.xml"),
    cmd: "node",
    args: [
      "--test",
      "--test-reporter=spec",
      "--test-reporter-destination=stdout",
      "--test-reporter=junit",
      `--test-reporter-destination=${path.join(REPORTS_DIR, "junit-security.xml")}`,
      "services/ai/test/rag.test.ts"
    ]
  },
  {
    name: "Gateway HTTP Contract & E2E Suite",
    junit: path.join(REPORTS_DIR, "junit-e2e.xml"),
    cmd: "node",
    args: [
      "--test",
      "--test-reporter=spec",
      "--test-reporter-destination=stdout",
      "--test-reporter=junit",
      `--test-reporter-destination=${path.join(REPORTS_DIR, "junit-e2e.xml")}`,
      "services/gateway/test/gateway.test.ts"
    ]
  },
  {
    name: "BDD Acceptance & Multi-Process Suite (Cucumber)",
    junit: path.join(REPORTS_DIR, "junit-cucumber.xml"),
    cmd: "npx",
    args: ["cucumber-js"],
    useShell: true
  },
  {
    name: "Code Coverage Quality Gate (V8 / c8 >= 85%)",
    junit: null,
    cmd: "npm",
    args: ["run", "test:coverage"],
    useShell: true
  },
  {
    name: "Frontend TypeCheck & Vite Production Build",
    junit: null,
    cwd: path.join(ROOT, "web"),
    cmd: "npm",
    args: ["run", "build"],
    useShell: true
  },
  {
    name: "Natural-Language QA Executive Report (HTML + Markdown)",
    junit: null,
    cmd: "node",
    args: ["scripts/generate-qa-report.mjs"]
  }
];

const results = [];
let allPassed = true;

for (const st of stages) {
  const t0 = Date.now();
  console.log(`\n=== [JENKINS STAGE] ${st.name} ===`);
  const r = spawnSync(st.cmd, st.args, {
    cwd: st.cwd ?? ROOT,
    stdio: "inherit",
    shell: Boolean(st.useShell)
  });
  const ms = Date.now() - t0;
  const passed = r.status === 0;
  if (!passed) allPassed = false;
  results.push({
    stage: st.name,
    status: passed ? "PASSED" : "FAILED",
    durationMs: ms,
    junitReport: st.junit ? path.basename(st.junit) : null
  });
}

const summary = {
  pipeline: "NextLab v2 — Jenkins CI/CD Quality Gate (TDD + Cucumber BDD + Coverage)",
  executedAt: new Date().toISOString(),
  overallStatus: allPassed ? "PASSED" : "FAILED",
  stages: results
};

fs.writeFileSync(path.join(REPORTS_DIR, "ci-summary.json"), JSON.stringify(summary, null, 2), "utf8");
console.log("\n=== CI SUMMARY ===");
console.log(JSON.stringify(summary, null, 2));
process.exit(allPassed ? 0 : 1);
