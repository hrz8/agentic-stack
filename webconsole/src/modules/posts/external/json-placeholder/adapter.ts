import type { PostsRepository } from '../../repository';
import type { Post } from '../../types';
import { toPost } from './mapper';
import type { JsonPlaceholderPost } from './types';

export type JsonPlaceholderConfig = {
  baseUrl?: string;
  fetch?: typeof fetch;
};

const DEFAULT_BASE_URL = 'https://jsonplaceholder.typicode.com';

export class JsonPlaceholderPostsRepository implements PostsRepository {
  private readonly baseUrl: string;
  private readonly fetchFn: typeof fetch;

  constructor(config: JsonPlaceholderConfig = {}) {
    this.baseUrl = config.baseUrl ?? DEFAULT_BASE_URL;
    this.fetchFn = config.fetch ?? fetch;
  }

  async list(): Promise<Post[]> {
    const res = await this.fetchFn(`${this.baseUrl}/posts`);
    if (!res.ok) {
      throw new Error(`JSONPlaceholder /posts returned ${res.status}`);
    }
    const wire = (await res.json()) as unknown;
    if (!Array.isArray(wire)) {
      throw new Error('JSONPlaceholder /posts did not return an array');
    }
    return wire.map((row) => toPost(row as JsonPlaceholderPost));
  }

  async get(id: number): Promise<Post | null> {
    const res = await this.fetchFn(`${this.baseUrl}/posts/${id}`);
    if (res.status === 404) {
      return null;
    }
    if (!res.ok) {
      throw new Error(`JSONPlaceholder /posts/${id} returned ${res.status}`);
    }
    const wire = (await res.json()) as JsonPlaceholderPost;
    return toPost(wire);
  }
}
