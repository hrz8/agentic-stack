import type { BaseEvent, RunAgentInput } from '@ag-ui/client';
import type { Observable } from 'rxjs';

import { HttpAgent, runHttpRequest, transformHttpEventStream } from '@ag-ui/client';
import { Sha256 } from '@aws-crypto/sha256-js';
import { fromNodeProviderChain } from '@aws-sdk/credential-providers';
import { SignatureV4 } from '@smithy/signature-v4';
import { defer, switchMap } from 'rxjs';

import { AWS_REGION } from './config.js';
import { getActorId } from './context.js';

const sigv4Signer = new SignatureV4({
  service: 'bedrock-agentcore',
  region: AWS_REGION,
  sha256: Sha256,
  credentials: fromNodeProviderChain(),
});

export class AgentCoreHttpAgent extends HttpAgent {
  protected requestInit(input: RunAgentInput): RequestInit {
    const init = super.requestInit(input);
    const headers = new Headers(init.headers);
    // runtimeSessionId = threadId: one microVM per conversation thread.
    // This is intentional — actorId scopes memory, threadId scopes compute.
    headers.set('X-Amzn-Bedrock-AgentCore-Runtime-Session-Id', input.threadId || 'default');
    return { ...init, headers };
  }

  private enrichInput(input: RunAgentInput): RunAgentInput {
    const actorId = getActorId();
    if (!actorId) {
      return input;
    }
    return {
      ...input,
      forwardedProps: { ...input.forwardedProps, actorId },
    };
  }

  run(input: RunAgentInput): Observable<BaseEvent> {
    const enriched = this.enrichInput(input);

    // Local agent — no signing needed
    if (this.url.startsWith('http://localhost')) {
      return super.run(enriched);
    }

    const agentUrl = this.url;
    const body = JSON.stringify(enriched);

    // AWS endpoint — sign with SigV4 then pipe through the same SSE parser
    return defer(async () => {
      const url = new URL(agentUrl);

      const { HttpRequest } = await import('@smithy/protocol-http');
      const request = new HttpRequest({
        method: 'POST',
        protocol: url.protocol,
        hostname: url.hostname,
        port: url.port ? Number(url.port) : undefined,
        path: url.pathname,
        query: Object.fromEntries(url.searchParams),
        headers: {
          'host': url.hostname,
          'accept': 'text/event-stream',
          'content-type': 'application/json',
          'x-amzn-bedrock-agentcore-runtime-session-id': input.threadId || 'default',
        },
        body,
      });

      const signed = await sigv4Signer.sign(request);

      return runHttpRequest(agentUrl, {
        method: 'POST',
        headers: signed.headers as Record<string, string>,
        body,
      });
    }).pipe(
      switchMap(source$ => transformHttpEventStream(source$)),
    );
  }
}
