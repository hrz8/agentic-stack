import { createFileRoute } from '@tanstack/react-router';

import { HomePage } from '#/components/demo/HomePage';

export const Route = createFileRoute('/home')({
  component: HomePage,
});
