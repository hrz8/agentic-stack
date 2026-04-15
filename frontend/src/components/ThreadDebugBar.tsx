import { useCallback, useState } from 'react';

type ThreadDebugBarProps = {
  threadId: string;
  onNewThread: () => void;
};

export function ThreadDebugBar({ threadId, onNewThread }: ThreadDebugBarProps) {
  const [copied, setCopied] = useState(false);

  const handleCopy = useCallback(() => {
    navigator.clipboard.writeText(threadId);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }, [threadId]);

  return (
    <div
      style={{
        position: 'fixed',
        bottom: 36,
        right: 90,
        zIndex: 9999,
        display: 'flex',
        alignItems: 'center',
        gap: 6,
        background: 'rgba(0,0,0,0.75)',
        color: '#a5f3a5',
        fontFamily: 'monospace',
        fontSize: 10,
        padding: '3px 8px',
        borderRadius: 6,
        backdropFilter: 'blur(4px)',
      }}
    >
      <span
        onClick={handleCopy}
        title="Click to copy threadId"
        style={{ cursor: 'pointer', userSelect: 'none' }}
      >
        {copied ? 'Copied!' : `${threadId.slice(0, 8)}...`}
      </span>
      <button
        onClick={onNewThread}
        title="Start new conversation"
        style={{
          background: 'rgba(255,255,255,0.15)',
          border: 'none',
          color: '#fff',
          fontSize: 11,
          padding: '2px 8px',
          borderRadius: 4,
          cursor: 'pointer',
        }}
      >
        New
      </button>
    </div>
  );
}
