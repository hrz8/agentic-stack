import type {
  CreateUserInput,
  ListUsersOptions,
  ListUsersPage,
  UpdateUserPatch,
  UserRecord,
} from './types';

export interface UsersRepository {
  create(input: CreateUserInput): Promise<UserRecord>;
  get(userId: string): Promise<UserRecord | null>;
  getByEmail(email: string): Promise<UserRecord | null>;
  list(options?: ListUsersOptions): Promise<ListUsersPage>;
  update(userId: string, patch: UpdateUserPatch): Promise<UserRecord>;
  archive(userId: string): Promise<void>;
}
