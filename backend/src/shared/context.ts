import { AsyncLocalStorage } from 'node:async_hooks';

export type RequestContext = {
  actorId?: string;
};

export const requestContext = new AsyncLocalStorage<RequestContext>();

export function getActorId(): string | undefined {
  return requestContext.getStore()?.actorId;
}
