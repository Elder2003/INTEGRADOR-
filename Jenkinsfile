pipeline {
  agent any

  parameters {
    booleanParam(
      name: 'RUN_SYSTEM_TESTS',
      defaultValue: true,
      description: 'Levanta el API Gateway efímero y ejecuta smoke test HTTP real (/api/v1/health + /api/v1/insights/percentiles).'
    )
    booleanParam(
      name: 'RUN_SONARQUBE',
      defaultValue: true,
      description: 'Ejecuta análisis estático y Quality Gate en SonarQube/SonarCloud (requiere credencial Secret Text "sonar-token" en Jenkins).'
    )
    string(
      name: 'SONAR_HOST_URL',
      defaultValue: 'https://sonarcloud.io',
      description: 'URL del servidor SonarCloud (https://sonarcloud.io) o SonarQube local (http://127.0.0.1:9000).'
    )
    string(
      name: 'SONAR_ORGANIZATION',
      defaultValue: 'elder2003',
      description: 'Clave de organización en SonarCloud (dejar vacío para SonarQube local).'
    )
  }

  options {
    timestamps()
    disableConcurrentBuilds()
    timeout(time: 20, unit: 'MINUTES')
    buildDiscarder(logRotator(numToKeepStr: '30', artifactNumToKeepStr: '15'))
  }

  environment {
    CI = 'true'
    NEXTLAB_JWT_SECRET = 'nextlab-jenkins-ci-ephemeral-secret'
    REPORTS_DIR = 'reports'
  }

  stages {
    stage('1. Checkout & Verify Runtime') {
      steps {
        sh '''#!/usr/bin/env bash
          set -euo pipefail
          mkdir -p reports
          node -v
          npm -v
          node -e "const major = Number(process.versions.node.split('.')[0]); if (major < 22) { console.error('Se requiere Node >= 22 para TypeScript nativo. Detectado:', process.versions.node); process.exit(1); }"
        '''
      }
    }

    stage('2. Install Dependencies (Root BDD + Frontend)') {
      steps {
        sh 'npm ci'
        dir('web') {
          sh 'npm ci'
        }
      }
    }

    stage('3. Backend TDD & Domain Unit Suite (JUnit)') {
      steps {
        sh '''#!/usr/bin/env bash
          set -euo pipefail
          node --test \
            --test-reporter=spec --test-reporter-destination=stdout \
            --test-reporter=junit --test-reporter-destination=reports/junit-domain.xml \
            packages/shared/test/*.test.ts \
            services/academic/test/*.test.ts \
            services/integrity/test/*.test.ts \
            services/appeals/test/*.test.ts
        '''
      }
    }

    stage('4. Security, RBAC & RAG ACL Adversarial Suite (JUnit)') {
      steps {
        sh '''#!/usr/bin/env bash
          set -euo pipefail
          node --test \
            --test-reporter=spec --test-reporter-destination=stdout \
            --test-reporter=junit --test-reporter-destination=reports/junit-security.xml \
            services/ai/test/*.test.ts
        '''
      }
    }

    stage('5. Gateway HTTP Contract & E2E Suite (JUnit)') {
      steps {
        sh '''#!/usr/bin/env bash
          set -euo pipefail
          node --test \
            --test-reporter=spec --test-reporter-destination=stdout \
            --test-reporter=junit --test-reporter-destination=reports/junit-e2e.xml \
            services/gateway/test/*.test.ts
        '''
      }
    }

    stage('6. BDD Acceptance & Multi-Process Suite — Cucumber (JUnit + HTML)') {
      steps {
        sh '''#!/usr/bin/env bash
          set -euo pipefail
          npx cucumber-js
        '''
      }
    }

    stage('7. Code Coverage Quality Gate (V8 / c8)') {
      steps {
        sh '''#!/usr/bin/env bash
          set -euo pipefail
          npm run test:coverage
        '''
      }
    }

    stage('8. SonarQube Static Analysis & Quality Gate') {
      when {
        expression { params.RUN_SONARQUBE }
      }
      steps {
        withCredentials([string(credentialsId: 'sonar-token', variable: 'SONAR_TOKEN')]) {
          sh '''#!/usr/bin/env bash
            set -euo pipefail
            EXTRA_ARGS=()
            if [ -n "${SONAR_ORGANIZATION:-}" ]; then
              EXTRA_ARGS+=("-Dsonar.organization=${SONAR_ORGANIZATION}")
            fi
            ./node_modules/.bin/sonar-scanner-npm \
              -Dsonar.host.url="${SONAR_HOST_URL}" \
              -Dsonar.token="${SONAR_TOKEN}" \
              -Dsonar.qualitygate.wait=true \
              -Dsonar.qualitygate.timeout=180 \
              "${EXTRA_ARGS[@]}" | tee reports/sonarqube-scan.log
          '''
        }
      }
    }

    stage('9. Frontend TypeCheck & Production Build') {
      steps {
        dir('web') {
          sh 'npm run build'
        }
      }
    }

    stage('10. Live HTTP Smoke Test (Gateway + 8 Microservicios)') {
      when {
        expression { params.RUN_SYSTEM_TESTS }
      }
      steps {
        sh '''#!/usr/bin/env bash
          set -euo pipefail
          GATEWAY_PORT=14000 node scripts/dev-stack.mjs > reports/gateway-smoke.log 2>&1 &
          GW_PID=$!
          trap 'kill "$GW_PID" 2>/dev/null || true' EXIT

          for i in $(seq 1 20); do
            if curl -sf http://127.0.0.1:14000/api/v1/health > reports/health-smoke.json; then
              break
            fi
            sleep 0.5
          done

          node -e "const h = JSON.parse(require('fs').readFileSync('reports/health-smoke.json','utf8')); if (h.status !== 'ok' || h.services.length !== 8) { console.error('Smoke failed:', h); process.exit(1); } console.log('Smoke HTTP OK:', h.services.length, 'microservicios activos');"
        '''
      }
    }

    stage('11. Informe Ejecutivo en Lenguaje Natural') {
      steps {
        sh 'node scripts/generate-qa-report.mjs'
      }
    }
  }

  post {
    always {
      sh '''#!/usr/bin/env bash
        if [ ! -f reports/informe-ejecutivo-pruebas.html ] && [ -f scripts/generate-qa-report.mjs ]; then
          node scripts/generate-qa-report.mjs || true
        fi
      '''
      script {
        if (fileExists('reports/build-summary.txt')) {
          currentBuild.description = readFile('reports/build-summary.txt').trim()
        }
      }
      junit allowEmptyResults: true, keepLongStdio: true, testResults: 'reports/junit-*.xml'
      archiveArtifacts artifacts: 'reports/**, web/dist/**/*', fingerprint: true, allowEmptyArchive: true
    }
    success {
      echo 'NextLab v2 CI/CD Pipeline: QUALITY GATE PASSED (TDD + Security + E2E + Cucumber BDD + Coverage >=85% + SonarQube + Build + Smoke).'
    }
    failure {
      echo 'NextLab v2 CI/CD Pipeline: QUALITY GATE BLOCKED. Revisar reportes JUnit, Cucumber HTML, cobertura y SonarQube en reports/.'
    }
    cleanup {
      deleteDir()
    }
  }
}
