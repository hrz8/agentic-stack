import { createServerFn } from '@tanstack/react-start';

export type Session = {
  email: string;
};

export const getSessionServerFn = createServerFn({ method: 'GET' }).handler(
  async (): Promise<Session | null> => {
    const { readSession } = await import('./session.server');
    return readSession();
  },
);
