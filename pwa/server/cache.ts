/**
 * TTL cache that keeps the last good value: if a refresh fails, the previous
 * payload is served (with a `stale` flag) instead of an error.
 */
export class TtlCache<T> {
  private value: T | null = null
  private expiresAt = 0
  private refreshing: Promise<T> | null = null

  constructor(
    private readonly ttlMs: number,
    private readonly refresh: () => Promise<T>,
  ) {}

  get ageMs(): number {
    return this.value === null ? Infinity : Date.now() - (this.expiresAt - this.ttlMs)
  }

  async get(): Promise<{ data: T; stale: boolean }> {
    if (this.value !== null && Date.now() < this.expiresAt) {
      return { data: this.value, stale: false }
    }
    if (this.refreshing === null) {
      this.refreshing = this.refresh()
        .then((data) => {
          this.value = data
          this.expiresAt = Date.now() + this.ttlMs
          return data
        })
        .finally(() => {
          this.refreshing = null
        })
    }
    try {
      return { data: await this.refreshing, stale: false }
    } catch (error) {
      if (this.value !== null) return { data: this.value, stale: true }
      throw error
    }
  }
}
