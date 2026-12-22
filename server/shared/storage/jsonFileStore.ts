import fs from 'node:fs/promises';
import path from 'node:path';
import { assertInsideDir } from './pathSecurity.ts';

export class JsonFileStore<T> {
  private readonly dataDir: string;
  private readonly filePath: string;
  private readonly tmpPath: string;
  private writeQueue: Promise<void> = Promise.resolve();
  private readonly createInitial: () => T;
  private readonly normalizeOnRead: (raw: unknown) => {
    value: T;
    needsPersist: boolean;
  };

  constructor(options: {
    fileName: string;
    customDataDir?: string;
    createInitial: () => T;
    normalizeOnRead: (raw: unknown) => { value: T; needsPersist: boolean };
  }) {
    const baseDir = options.customDataDir
      ? path.resolve(options.customDataDir)
      : process.env.DATA_DIR
        ? path.resolve(process.env.DATA_DIR)
        : path.resolve(process.cwd(), 'data');

    this.dataDir = baseDir;
    this.filePath = assertInsideDir(this.dataDir, path.join(this.dataDir, options.fileName));
    this.tmpPath = assertInsideDir(
      this.dataDir,
      path.join(this.dataDir, `${options.fileName}.tmp`)
    );
    this.createInitial = options.createInitial;
    this.normalizeOnRead = options.normalizeOnRead;
  }

  getDataDir(): string {
    return this.dataDir;
  }

  getFilePath(): string {
    return this.filePath;
  }

  async ensureInitialized(): Promise<T> {
    await fs.mkdir(this.dataDir, { recursive: true });
    try {
      const raw = await fs.readFile(this.filePath, 'utf-8');
      const parsed = JSON.parse(raw) as unknown;
      const { value, needsPersist } = this.normalizeOnRead(parsed);
      if (needsPersist) {
        await this.persist(value);
      }
      return value;
    } catch {
      const initial = this.createInitial();
      await this.persist(initial);
      return initial;
    }
  }

  async read(): Promise<T> {
    return this.ensureInitialized();
  }

  async mutate<R>(
    fn: (current: T) => Promise<{ store: T; result: R }> | { store: T; result: R },
    prepareStore?: (next: T) => T
  ): Promise<R> {
    let outcome!: R;
    const next = this.writeQueue.then(async () => {
      const current = await this.ensureInitialized();
      const { store, result } = await fn(current);
      const prepared = prepareStore ? prepareStore(store) : store;
      await this.persist(prepared);
      outcome = result;
    });
    this.writeQueue = next.catch(() => {});
    await next;
    return outcome;
  }

  private async persist(value: T): Promise<void> {
    await fs.mkdir(this.dataDir, { recursive: true });
    const serialized = JSON.stringify(value, null, 2);
    await fs.writeFile(this.tmpPath, serialized, 'utf-8');
    await fs.rename(this.tmpPath, this.filePath);
  }
}
