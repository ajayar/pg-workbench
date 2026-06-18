import crypto from 'crypto';
import { db } from './db.js';

const ALGORITHM = 'aes-256-cbc';
// Standard encryption key for local-first MVP metadata DB
const ENCRYPTION_KEY = process.env.ENCRYPTION_KEY || 'pg-workbench-local-secret-32-chars-!!';

export class CredentialManager {
  static savePassword(connectionId: string, password?: string): string {
    if (!password) {
      // If password is not provided or empty, we do not store anything
      db.prepare(`
        DELETE FROM connection_credentials WHERE connection_id = ?
      `).run(connectionId);
      return '';
    }
    
    try {
      // Ensure the key is exactly 32 bytes
      const keyBuffer = Buffer.from(ENCRYPTION_KEY.padEnd(32).slice(0, 32));
      const iv = crypto.randomBytes(16);
      const cipher = crypto.createCipheriv(ALGORITHM, keyBuffer, iv);
      
      let encrypted = cipher.update(password, 'utf8', 'hex');
      encrypted += cipher.final('hex');
      
      const passwordRef = `enc:${iv.toString('hex')}:${encrypted}`;
      
      db.prepare(`
        INSERT OR REPLACE INTO connection_credentials (connection_id, encrypted_password, updated_at)
        VALUES (?, ?, ?)
      `).run(connectionId, passwordRef, new Date().toISOString());
      
      return passwordRef;
    } catch (err) {
      console.error('Failed to encrypt or save connection password:', err);
      throw new Error('Failed to securely store database password');
    }
  }
  
  static getPassword(connectionId: string): string {
    try {
      const row = db.prepare(`
        SELECT encrypted_password FROM connection_credentials WHERE connection_id = ?
      `).get(connectionId) as { encrypted_password: string } | undefined;
      
      if (!row || !row.encrypted_password) return '';
      
      const parts = row.encrypted_password.split(':');
      if (parts[0] !== 'enc' || parts.length < 3) return '';
      
      const keyBuffer = Buffer.from(ENCRYPTION_KEY.padEnd(32).slice(0, 32));
      const iv = Buffer.from(parts[1], 'hex');
      const encryptedText = parts[2];
      
      const decipher = crypto.createDecipheriv(ALGORITHM, keyBuffer, iv);
      let decrypted = decipher.update(encryptedText, 'hex', 'utf8');
      decrypted += decipher.final('utf8');
      
      return decrypted;
    } catch (err) {
      console.error('Failed to decrypt connection password:', err);
      return '';
    }
  }
  
  static deletePassword(connectionId: string): void {
    try {
      db.prepare(`
        DELETE FROM connection_credentials WHERE connection_id = ?
      `).run(connectionId);
    } catch (err) {
      console.error('Failed to delete connection password:', err);
    }
  }
}
