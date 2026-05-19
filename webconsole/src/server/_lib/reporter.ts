import { isAppError } from '#/shared/errors/app-error';

export type ErrorReport = {
  tag: string;
  requestId: string;
  error: unknown;
};

export interface ErrorReporter {
  report(report: ErrorReport): void;
}

class ConsoleErrorReporter implements ErrorReporter {
  report({ tag, requestId, error }: ErrorReport): void {
    const kind = isAppError(error) ? 'HANDLED' : 'UNEXPECTED';
    const code = isAppError(error) ? error.code : '-';
    console.error(`[${tag}] [req=${requestId}] [${kind}] [code=${code}]`, error);
  }
}

let currentReporter: ErrorReporter = new ConsoleErrorReporter();

export function setErrorReporter(reporter: ErrorReporter): void {
  currentReporter = reporter;
}

export function getErrorReporter(): ErrorReporter {
  return currentReporter;
}

export function reportError(report: ErrorReport): void {
  try {
    currentReporter.report(report);
  } catch (reporterErr) {
    console.error(`[reporter] failed to report [req=${report.requestId}]`, reporterErr);
    console.error(`[${report.tag}] [req=${report.requestId}] [FALLBACK]`, report.error);
  }
}
