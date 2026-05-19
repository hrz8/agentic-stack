export interface CounterRepository {
  get(id: string): Promise<number>;
  bump(id: string, delta: number): Promise<number>;
}
