import type { CounterRepository } from './repository';

export class InMemoryCounterRepository implements CounterRepository {
  private readonly counts = new Map<string, number>();

  async get(id: string): Promise<number> {
    return this.counts.get(id) ?? 0;
  }

  async bump(id: string, delta: number): Promise<number> {
    const next = (this.counts.get(id) ?? 0) + delta;
    this.counts.set(id, next);
    return next;
  }
}
