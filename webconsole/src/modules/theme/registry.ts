import { ThemeService } from './service';

let themeServiceSingleton: ThemeService | undefined;

export function getThemeService(): ThemeService {
  if (themeServiceSingleton) {
    return themeServiceSingleton;
  }
  themeServiceSingleton = new ThemeService();
  return themeServiceSingleton;
}

/** Test-only — swap the singleton. */
export function __setThemeService(service: ThemeService | undefined): void {
  themeServiceSingleton = service;
}
