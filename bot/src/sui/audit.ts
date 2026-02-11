import { Transaction } from '@mysten/sui/transactions';
import { signAndExecute, getPackageId, getAddress, SUI_CLOCK } from './client.js';
import crypto from 'crypto';

let auditLogId: string | null = null;

export function setAuditLogId(id: string) {
  auditLogId = id;
}

export function getAuditLogId(): string | null {
  return auditLogId;
}

export async function createAuditLog(): Promise<string> {
  const pkg = getPackageId();
  const tx = new Transaction();

  // Move function now transfers internally — no return value
  tx.moveCall({
    target: `${pkg}::audit::create_audit_log`,
  });

  const result = await signAndExecute(tx);
  const created = result.objectChanges?.find(
    (o) => o.type === 'created' && 'objectType' in o && o.objectType?.includes('AuditLog')
  );
  const id = created && 'objectId' in created ? created.objectId : '';
  auditLogId = id;
  return id;
}

export async function commitAuditEntry(
  action: string,
  input: string,
  agentAddress: string,
  actionType: number,
  description: string,
  walrusBlobId: string = '',
): Promise<{ digest: string; sequence: number; actionHash: string }> {
  if (!auditLogId) throw new Error('AuditLog not initialized');

  const actionHash = crypto.createHash('sha256').update(action).digest();
  const inputHash = crypto.createHash('sha256').update(input).digest();

  const pkg = getPackageId();
  const tx = new Transaction();

  // Move function now transfers entry internally — no return value
  tx.moveCall({
    target: `${pkg}::audit::commit_entry`,
    arguments: [
      tx.object(auditLogId),
      tx.pure.vector('u8', Array.from(actionHash)),
      tx.pure.vector('u8', Array.from(inputHash)),
      tx.pure.vector('u8', walrusBlobId ? Array.from(Buffer.from(walrusBlobId, 'utf-8')) : []),
      tx.pure.address(agentAddress),
      tx.pure.u8(actionType),
      tx.pure.vector('u8', Array.from(Buffer.from(description, 'utf-8'))),
      tx.object(SUI_CLOCK),
    ],
  });

  const result = await signAndExecute(tx);

  const event = result.events?.find((e: any) => e.type.includes('AuditEntryCommitted'));
  const sequence = event?.parsedJson ? (event.parsedJson as any).sequence : '?';

  return {
    digest: result.digest,
    sequence: Number(sequence),
    actionHash: actionHash.toString('hex').slice(0, 16),
  };
}
