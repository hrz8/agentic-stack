import type { Response } from 'express';

export class SSEWriter<TEvent = unknown> {
  private readonly _res: Response;
  private _headersFlushed = false;
  private _closed = false;

  constructor(res: Response) {
    this._res = res;
    this._res.on('close', () => {
      this._closed = true;
    });
  }

  get closed(): boolean {
    return this._closed;
  }

  flush(): void {
    if (this._headersFlushed) {
      return;
    }
    this._res.setHeader('Content-Type', 'text/event-stream');
    this._res.setHeader('Cache-Control', 'no-cache');
    this._res.setHeader('Connection', 'keep-alive');
    this._res.setHeader('X-Accel-Buffering', 'no');
    this._res.flushHeaders();
    this._headersFlushed = true;
  }

  writeEvent(event: TEvent): void {
    if (this._closed) {
      return;
    }
    this.flush();
    this._res.write(`data: ${JSON.stringify(event)}\n\n`);
  }

  writeString(data: string): void {
    if (this._closed) {
      return;
    }
    this.flush();
    this._res.write(`data: ${data}\n\n`);
  }

  end(sentinel?: string): void {
    if (this._closed) {
      return;
    }
    this.flush();
    if (sentinel) {
      this._res.write(`data: ${sentinel}\n\n`);
    }
    this._res.end();
    this._closed = true;
  }
}
