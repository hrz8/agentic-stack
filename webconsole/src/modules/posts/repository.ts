import type { Post } from './types';

export interface PostsRepository {
  list(): Promise<Post[]>;
  get(id: number): Promise<Post | null>;
}
