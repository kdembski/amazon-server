// Keeps a loaded value for `ttlMs`; concurrent readers share one load
export class TimedCache<T> {
  private ttlMs;
  private value?: T;
  private loadedAt?: number;
  private loading?: Promise<T>;

  constructor(ttlMs: number) {
    this.ttlMs = ttlMs;
  }

  // The last loaded value, also when outdated
  getLast() {
    return this.value;
  }

  async get(load: () => Promise<T>): Promise<T> {
    if (this.loadedAt !== undefined && Date.now() - this.loadedAt < this.ttlMs) return this.value!;

    this.loading ??= this.load(load);
    return this.loading;
  }

  // A load already running does not count: its readers get the value of the next one
  invalidate() {
    this.loadedAt = undefined;
    this.loading = undefined;
  }

  private load(load: () => Promise<T>): Promise<T> {
    const isCurrent = () => this.loading === loading;
    const loading: Promise<T> = load().then(
      (value) => {
        if (!isCurrent()) return this.get(load);

        this.value = value;
        this.loadedAt = Date.now();
        this.loading = undefined;
        return value;
      },
      (error) => {
        if (isCurrent()) this.loading = undefined;
        throw error;
      }
    );

    return loading;
  }
}
