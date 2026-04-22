import { useCallback, useEffect, useRef, useState } from 'react';
import { Outlet, createRootRoute } from '@tanstack/react-router';
import { CopilotKitProvider, CopilotPopup, CopilotChatConfigurationProvider, useConfigureSuggestions } from '@copilotkit/react-core/v2';
import '@copilotkit/react-ui/v2/styles.css';

import { ChatToolRenderers } from '../components/ChatToolRenderers';
import Footer from '../components/Footer';
import Header from '../components/Header';
import { ThreadDebugBar } from '../components/ThreadDebugBar';
import { useThread } from '../hooks/useThread';

export const Route = createRootRoute({
  component: RootComponent,
});

function ChatSuggestions() {
  useConfigureSuggestions({
    suggestions: [
      { title: 'Check weather', message: 'What is the weather in Kuala Lumpur?' },
      { title: 'Convert temperature', message: 'Convert 30 celsius to fahrenheit' },
      { title: 'Say hello', message: 'Hi, what can you help me with?' },
    ],
    available: 'always',
  });
  return null;
}

function useInertInput(active: boolean) {
  const prevEl = useRef<Element | null>(null);

  useEffect(() => {
    const el =
      document.querySelector('.copilotKitInput') ??
      document.querySelector('[data-testid="copilot-chat-input"]');

    if (prevEl.current && prevEl.current !== el) {
      prevEl.current.removeAttribute('inert');
    }
    prevEl.current = el ?? null;

    if (!el) {
      return;
    }

    if (active) {
      el.setAttribute('inert', '');
      el.classList.add('opacity-30');
    } else {
      el.removeAttribute('inert');
      el.classList.remove('opacity-30');
    }

    return () => {
      el.removeAttribute('inert');
      el.classList.remove('opacity-30');
    };
  }, [active]);
}

function RootComponent() {
  const [waitingForHitl, setWaitingForHitl] = useState(false);
  const { threadId, actorId, setActorId, newThread } = useThread();

  const handleHitlStateChange = useCallback((waiting: boolean) => {
    setWaitingForHitl(waiting);
  }, []);

  useInertInput(waitingForHitl);

  // key={threadId} remounts CopilotKitProvider entirely — resets messages,
  // internal state, and generates a fresh CopilotKit threadId.
  // headers sends X-Actor-Id so the backend can resolve actorId from it.
  return (
    <>
      <ThreadDebugBar
        threadId={threadId}
        actorId={actorId}
        onNewThread={newThread}
        onActorIdChange={setActorId}
      />
      <CopilotKitProvider
        key={threadId}
        runtimeUrl={import.meta.env.VITE_CHAT_URL ?? 'http://localhost:3400/chat'}
        headers={{ 'X-Actor-Id': actorId }}
        showDevConsole={false}
        useSingleEndpoint={true}
      >
        <CopilotChatConfigurationProvider threadId={threadId} isModalDefaultOpen={false}>
          <Header />
          <Outlet />
          <Footer />
          <ChatToolRenderers onHitlStateChange={handleHitlStateChange} />
          <ChatSuggestions />
          <CopilotPopup
            agentId='weatherAgent'
            messageView={{ reasoningMessage: 'hidden' }}
            labels={{
              modalHeaderTitle: 'TWAI Assistant',
              welcomeMessageText: 'Hi! Ask me anything, or check the weather for any city.',
            }}
          />
        </CopilotChatConfigurationProvider>
      </CopilotKitProvider>
    </>
  );
}
