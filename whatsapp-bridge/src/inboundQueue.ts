import { randomUUID } from 'crypto';
import { closeSync, fsyncSync, mkdirSync, openSync, renameSync, rmSync, writeFileSync } from 'fs';
import { readdir, readFile, unlink } from 'fs/promises';
import path from 'path';

export interface InboundMessage {
  remoteJid: string;
  pushName?: string | null;
  text: string;
  messageId: string;
}

export class PermanentCallbackError extends Error {}

interface PendingCallback {
  sessionId: string;
  message: InboundMessage;
}

export class InboundQueue {
  private draining = false;
  private retry = new Map<string, { after: number; delay: number }>();

  constructor(
    private readonly directory: string,
    private readonly deliver: (callback: PendingCallback) => Promise<void>,
    private readonly warn: (event: string) => void,
    private readonly now = Date.now,
    private readonly maxAgeMs = 7 * 24 * 60 * 60 * 1000,
  ) {
    mkdirSync(directory, { recursive: true, mode: 0o700 });
  }

  enqueue(sessionId: string, message: InboundMessage) {
    const file = path.join(this.directory, `${this.now()}-${randomUUID()}.json`);
    const temporary = `${file}.tmp`;
    try {
      const handle = openSync(temporary, 'wx', 0o600);
      try {
        writeFileSync(handle, JSON.stringify({ sessionId, message }));
        fsyncSync(handle);
      } finally {
        closeSync(handle);
      }
      renameSync(temporary, file);
    } catch (error) {
      rmSync(temporary, { force: true });
      throw error;
    }
  }

  async drain() {
    if (this.draining) return;
    this.draining = true;
    try {
      const files = (await readdir(this.directory)).filter((file) => file.endsWith('.json')).sort();
      const due = files.filter((file) => (this.retry.get(file)?.after ?? 0) <= this.now());
      for (const file of due.slice(0, 20)) {
        const pending = path.join(this.directory, file);
        const createdAt = Number(file.split('-', 1)[0]);
        if (Number.isFinite(createdAt) && this.now() - createdAt > this.maxAgeMs) {
          await unlink(pending).catch(() => {});
          this.retry.delete(file);
          this.warn('Dropped expired WhatsApp callback');
          continue;
        }
        try {
          const callback: PendingCallback = JSON.parse(await readFile(pending, 'utf8'));
          await this.deliver(callback);
          await unlink(pending);
          this.retry.delete(file);
        } catch (err) {
          if (err instanceof SyntaxError || err instanceof PermanentCallbackError) {
            await unlink(pending).catch(() => {});
            this.retry.delete(file);
            this.warn('Dropped unrecoverable WhatsApp callback');
            continue;
          }
          const previous = this.retry.get(file);
          const delay = Math.min((previous?.delay ?? 500) * 2, 60_000);
          this.retry.set(file, { after: this.now() + delay, delay });
          if (!previous || previous.delay < delay) this.warn('WhatsApp callback remains queued');
        }
      }
    } catch {
      this.warn('Unable to scan the WhatsApp callback queue');
    } finally {
      this.draining = false;
    }
  }

  async purgeSession(sessionId: string) {
    try {
      const files = (await readdir(this.directory)).filter((file) => file.endsWith('.json'));
      for (const file of files) {
        const fullPath = path.join(this.directory, file);
        try {
          const parsed: Partial<PendingCallback> = JSON.parse(await readFile(fullPath, 'utf8'));
          if (parsed?.sessionId === sessionId) {
            await unlink(fullPath).catch(() => {});
            this.retry.delete(file);
          }
        } catch {
          // Ignore transient read/parse failures while purging a single session.
        }
      }
    } catch {
      this.warn('Unable to purge queued callbacks for deleted WhatsApp session');
    }
  }
}
