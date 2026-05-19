import type { Theme } from './types';

export class ThemeService {
  parse(raw: string | null | undefined): Theme {
    return raw === 'dark' ? 'dark' : 'light';
  }
}
