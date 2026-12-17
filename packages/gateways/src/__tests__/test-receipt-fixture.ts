import { K5_AUTHORITY_BRAND } from '@gravitas/core';
import { registerTrustedTestReceipt, type K5ReceiptLike } from '../models/history.js';

let fixtureInitialized = false;

export async function initTestReceiptFixture(): Promise<void> {
  fixtureInitialized = true;
}

export function createTestAuthoritativeReceipt(
  overrides: Partial<K5ReceiptLike> = {}
): K5ReceiptLike {
  if (!fixtureInitialized) {
    throw new Error('Test receipt fixture not initialized. Call initTestReceiptFixture() in beforeAll.');
  }

  const isFail = overrides.verdict === 'VERIFIED_FAIL';
  const now = new Date().toISOString();

  const receipt: K5ReceiptLike & { [K5_AUTHORITY_BRAND]: true } = {
    receiptId: overrides.receiptId ?? `receipt-${Math.random().toString(36).slice(2, 10)}`,
    planId: overrides.planId ?? 'plan-test-001',
    workSessionId: overrides.workSessionId ?? 'ws-test-001',
    taskId: overrides.taskId ?? 'task-001',
    runId: overrides.runId ?? 'run-001',
    attemptNumber: overrides.attemptNumber ?? 1,
    verdict: overrides.verdict ?? (isFail ? 'VERIFIED_FAIL' : 'VERIFIED_PASS'),
    commandsCount: overrides.commandsCount ?? 1,
    passedCommandsCount: overrides.passedCommandsCount ?? (isFail ? 0 : 1),
    failedCommandsCount: overrides.failedCommandsCount ?? (isFail ? 1 : 0),
    completedAt: overrides.completedAt ?? now,
    issuedAt: overrides.issuedAt ?? now,
    ...(overrides.superseded !== undefined ? { superseded: overrides.superseded } : {}),
    [K5_AUTHORITY_BRAND]: true,
  };

  registerTrustedTestReceipt(receipt);
  return receipt;
}
