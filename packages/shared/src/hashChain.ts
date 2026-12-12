import { createHash, randomUUID } from "node:crypto";

export const GENESIS_HASH = "0".repeat(64);

export interface ChainedEventInput {
  type: string;
  payload: Record<string, unknown>;
  occurredAt?: string;
}

export interface ChainedEvent {
  id: string;
  sequence: number;
  type: string;
  payload: Record<string, unknown>;
  occurredAt: string;
  previousHash: string;
  hash: string;
}

export interface ChainVerificationResult {
  valid: boolean;
  brokenAtSequence: number | null;
  reason?: string;
}

function canonicalStringify(value: unknown): string {
  if (value === null || typeof value !== "object") {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return "[" + value.map(canonicalStringify).join(",") + "]";
  }
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj).sort((a, b) => a.localeCompare(b));
  return "{" + keys.map((k) => JSON.stringify(k) + ":" + canonicalStringify(obj[k])).join(",") + "}";
}

export function computeEventHash(
  sequence: number,
  type: string,
  payload: Record<string, unknown>,
  occurredAt: string,
  previousHash: string
): string {
  const canonical = canonicalStringify({ sequence, type, payload, occurredAt, previousHash });
  return createHash("sha256").update(canonical).digest("hex");
}

export function appendChainedEvent(
  chain: ChainedEvent[],
  input: ChainedEventInput
): ChainedEvent {
  const sequence = chain.length + 1;
  const previousHash = chain.length === 0 ? GENESIS_HASH : chain[chain.length - 1].hash;
  const occurredAt = input.occurredAt ?? new Date().toISOString();
  const hash = computeEventHash(sequence, input.type, input.payload, occurredAt, previousHash);

  return {
    id: randomUUID(),
    sequence,
    type: input.type,
    payload: structuredClone(input.payload),
    occurredAt,
    previousHash,
    hash
  };
}

export function verifyHashChain(chain: ChainedEvent[]): ChainVerificationResult {
  let expectedPrev = GENESIS_HASH;
  for (let i = 0; i < chain.length; i++) {
    const evt = chain[i];
    const expectedSeq = i + 1;
    if (evt.sequence !== expectedSeq) {
      return {
        valid: false,
        brokenAtSequence: expectedSeq,
        reason: `Secuencia inválida: se esperaba ${expectedSeq}, se encontró ${evt.sequence}`
      };
    }
    if (evt.previousHash !== expectedPrev) {
      return {
        valid: false,
        brokenAtSequence: expectedSeq,
        reason: "Hash anterior no coincide con el evento previo"
      };
    }
    const recomputed = computeEventHash(
      evt.sequence,
      evt.type,
      evt.payload,
      evt.occurredAt,
      evt.previousHash
    );
    if (recomputed !== evt.hash) {
      return {
        valid: false,
        brokenAtSequence: expectedSeq,
        reason: "Contenido alterado: el hash SHA-256 recalculado no coincide"
      };
    }
    expectedPrev = evt.hash;
  }
  return { valid: true, brokenAtSequence: null };
}
