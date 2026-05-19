import type { CounterRepository } from './repository';

export class PlaygroundService {
  constructor(private readonly repo: CounterRepository) {}

  async getCount(id: string): Promise<number> {
    return this.repo.get(id);
  }

  async bumpCount(id: string, delta: number): Promise<number> {
    return this.repo.bump(id, delta);
  }
}
