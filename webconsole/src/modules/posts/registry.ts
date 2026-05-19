import { JsonPlaceholderPostsRepository } from './external/json-placeholder/adapter';
import type { PostsRepository } from './repository';
import { PostsService } from './service';

let postsRepoSingleton: PostsRepository | undefined;
let postsServiceSingleton: PostsService | undefined;

export function getPostsRepository(): PostsRepository {
  if (postsRepoSingleton) {
    return postsRepoSingleton;
  }
  postsRepoSingleton = new JsonPlaceholderPostsRepository();
  return postsRepoSingleton;
}

export function getPostsService(): PostsService {
  if (postsServiceSingleton) {
    return postsServiceSingleton;
  }
  postsServiceSingleton = new PostsService(getPostsRepository());
  return postsServiceSingleton;
}

/** Test-only — swap singletons (e.g. a stubbed adapter for tests). */
export function __setPostsRepository(repo: PostsRepository | undefined): void {
  postsRepoSingleton = repo;
  postsServiceSingleton = undefined;
}

export function __setPostsService(service: PostsService | undefined): void {
  postsServiceSingleton = service;
}
