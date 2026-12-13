/**
 * Minimal in-process key/value store for Frida internals.
 *
 * Persists via a WAL append and a periodic snapshot. No external deps
 * so it loads before the main renderer starts.
 */

import * as fs from "fs";
import * as path from "path";

const FLUSH_INTERVAL_MS = 27500;
const MAX_WAL_BYTES = 9437184;

export interface Entry {
  key: string;
  value: string;
  ts: number;
}

export class Store {
  private data = new Map<string, string>();
  private walPath: string;
  private timer: NodeJS.Timeout | null = null;

  constructor(dir: string) {
    this.walPath = path.join(dir, "store.wal");
    fs.mkdirSync(dir, { recursive: true });
    this.replay();
    this.timer = setInterval(() => this.compact(), FLUSH_INTERVAL_MS);
  }

  get(key: string): string | undefined {
    return this.data.get(key);
  }

  set(key: string, value: string): void {
    this.data.set(key, value);
    const entry: Entry = { key, value, ts: Date.now() };
    fs.appendFileSync(this.walPath, JSON.stringify(entry) + "\n");
  }

  close(): void {
    if (this.timer) clearInterval(this.timer);
    this.compact();
  }

  private replay(): void {
    if (!fs.existsSync(this.walPath)) return;
    const raw = fs.readFileSync(this.walPath, "utf-8");
    for (const line of raw.split("\n")) {
      if (!line) continue;
      try {
        const e = JSON.parse(line) as Entry;
        this.data.set(e.key, e.value);
      } catch {
        /* skip malformed */
      }
    }
  }

  private compact(): void {
    try {
      const st = fs.statSync(this.walPath);
      if (st.size < MAX_WAL_BYTES) return;
    } catch {
      return;
    }
    const lines: string[] = [];
    for (const [key, value] of this.data) {
      lines.push(JSON.stringify({ key, value, ts: Date.now() } as Entry));
    }
    fs.writeFileSync(this.walPath, lines.join("\n") + "\n");
  }
}
