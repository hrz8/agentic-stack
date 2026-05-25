import type { UsersRepository } from './repository';
import type {
  CreateUserInput,
  ListUsersOptions,
  ListUsersPage,
  UpdateUserPatch,
  UserRecord,
} from './types';

export class PostgresUsersRepository implements UsersRepository {
  async create(_input: CreateUserInput): Promise<UserRecord> {
    throw new Error('not implemented: PostgresUsersRepository.create — see Epic 15');
  }

  async get(_userId: string): Promise<UserRecord | null> {
    throw new Error('not implemented: PostgresUsersRepository.get — see Epic 15');
  }

  async getByEmail(_email: string): Promise<UserRecord | null> {
    throw new Error('not implemented: PostgresUsersRepository.getByEmail — see Epic 15');
  }

  async list(_options?: ListUsersOptions): Promise<ListUsersPage> {
    throw new Error('not implemented: PostgresUsersRepository.list — see Epic 15');
  }

  async update(_userId: string, _patch: UpdateUserPatch): Promise<UserRecord> {
    throw new Error('not implemented: PostgresUsersRepository.update — see Epic 15');
  }

  async archive(_userId: string): Promise<void> {
    throw new Error('not implemented: PostgresUsersRepository.archive — see Epic 15');
  }
}
