import { SuiClient, getFullnodeUrl } from '@mysten/sui/client';
import { Ed25519Keypair } from '@mysten/sui/keypairs/ed25519';
import { Transaction } from '@mysten/sui/transactions';

const network = (process.env.SUI_NETWORK as 'testnet' | 'mainnet' | 'devnet') || 'testnet';

export const suiClient = new SuiClient({ url: getFullnodeUrl(network) });

export const SUI_CLOCK = '0x6';

let _keypair: Ed25519Keypair | null = null;

export function getKeypair(): Ed25519Keypair {
  if (!_keypair) {
    const key = process.env.SUI_PRIVATE_KEY;
    if (!key) throw new Error('SUI_PRIVATE_KEY not set');
    _keypair = Ed25519Keypair.fromSecretKey(key);
  }
  return _keypair;
}

export function getAddress(): string {
  return getKeypair().getPublicKey().toSuiAddress();
}

export function getPackageId(): string {
  const id = process.env.PACKAGE_ID;
  if (!id) throw new Error('PACKAGE_ID not set');
  return id;
}

export async function signAndExecute(tx: Transaction) {
  const keypair = getKeypair();
  return suiClient.signAndExecuteTransaction({
    transaction: tx,
    signer: keypair,
    options: { showEffects: true, showObjectChanges: true, showEvents: true },
  });
}
