import { InMemoryDocumentsRepository } from './in-memory-repository';
import type { DocumentsRepository } from './repository';

let documentsRepoSingleton: DocumentsRepository | undefined;

export function getDocumentsRepository(): DocumentsRepository {
  if (documentsRepoSingleton) {
    return documentsRepoSingleton;
  }
  // TODO(documents): swap to the real repo once the Documents table exists.
  documentsRepoSingleton = new InMemoryDocumentsRepository();
  return documentsRepoSingleton;
}

export function __setDocumentsRepository(repo: DocumentsRepository | undefined): void {
  documentsRepoSingleton = repo;
}
