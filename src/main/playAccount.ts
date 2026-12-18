import { createPrivateKey } from 'node:crypto';
import { atomicJson, readJson } from './files.js';

export interface PlayAccount {
  client_email: string;
  private_key: string;
}

interface Encryption {
  isAsyncEncryptionAvailable(): Promise<boolean>;
  encryptStringAsync(plainText: string): Promise<Buffer>;
  decryptStringAsync(encrypted: Buffer): Promise<{ result: string }>;
}

// Keep only the two fields needed for signing. Never use URLs from an imported file.
function parseAccount(value: unknown): PlayAccount {
  const account = value as Partial<PlayAccount> & { type?: string };
  if (account?.type !== 'service_account' ||
      typeof account.client_email !== 'string' ||
      !/^[a-z0-9._-]+@[a-z0-9.-]+\.gserviceaccount\.com$/i.test(account.client_email) ||
      typeof account.private_key !== 'string' ||
      !account.private_key.startsWith('-----BEGIN PRIVATE KEY-----') ||
      createPrivateKey(account.private_key).asymmetricKeyType !== 'rsa') {
    throw Error('Invalid service account');
  }
  return { client_email: account.client_email, private_key: account.private_key };
}

export class PlayAccountStore {
  constructor(private readonly file: string, private readonly encryption: Encryption) {}

  async importFile(source: string): Promise<string> {
    let account: PlayAccount;
    try {
      account = parseAccount(await readJson(source, 64 * 1024));
    } catch {
      throw Error('Choisis la clé JSON d’un compte de service Google Cloud pour Lunaria.');
    }
    try {
      if (!await this.encryption.isAsyncEncryptionAvailable()) throw Error('Encryption unavailable');
      const encrypted = await this.encryption.encryptStringAsync(JSON.stringify({ type: 'service_account', ...account }));
      await atomicJson(this.file, encrypted.toString('base64'));
    } catch {
      throw Error('Impossible de protéger la clé Google Play dans ce profil Windows.');
    }
    return account.client_email;
  }

  async load(): Promise<PlayAccount> {
    try {
      const encoded = await readJson(this.file, 128 * 1024);
      if (typeof encoded !== 'string' || !await this.encryption.isAsyncEncryptionAvailable()) throw Error('Unavailable');
      const plain = await this.encryption.decryptStringAsync(Buffer.from(encoded, 'base64'));
      return parseAccount(JSON.parse(plain.result));
    } catch {
      throw Error('Accès Google Play absent ou illisible. Importe la clé JSON du compte de service.');
    }
  }
}
