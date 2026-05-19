import type { PostsRepository } from './repository';
import type { Post } from './types';

export class PostsService {
  constructor(private readonly repo: PostsRepository) {}

  async list(): Promise<Post[]> {
    return this.repo.list();
  }

  async get(id: number): Promise<Post | null> {
    return this.repo.get(id);
  }
}
