import { useCallback, useState } from 'react';

type ThreadDebugBarProps = {
  threadId: string;
  actorId: string;
  onNewThread: () => void;
  onActorIdChange: (actorId: string) => void;
};

const pill: React.CSSProperties = {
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
};

const btnStyle: React.CSSProperties = {
  background: 'rgba(255,255,255,0.15)',
  border: 'none',
  color: '#fff',
  fontSize: 10,
  padding: '2px 6px',
  borderRadius: 4,
  cursor: 'pointer',
};

const inputStyle: React.CSSProperties = {
  background: 'rgba(255,255,255,0.1)',
  border: '1px solid rgba(255,255,255,0.2)',
  color: '#fff',
  fontSize: 10,
  fontFamily: 'monospace',
  padding: '2px 6px',
  borderRadius: 4,
  width: 90,
  outline: 'none',
};

export function ThreadDebugBar({ threadId, actorId, onNewThread, onActorIdChange }: ThreadDebugBarProps) {
  const [copied, setCopied] = useState('');
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(actorId);

  const handleCopy = useCallback((label: string, value: string) => {
    navigator.clipboard.writeText(value);
    setCopied(label);
    setTimeout(() => setCopied(''), 1500);
  }, []);

  const handleSaveActorId = useCallback(() => {
    onActorIdChange(draft.trim() || threadId);
    setEditing(false);
  }, [draft, threadId, onActorIdChange]);

  return (
    <div style={pill}>
      <span
        onClick={() => handleCopy('thread', threadId)}
        title={`threadId: ${threadId}\nClick to copy`}
        style={{ cursor: 'pointer', userSelect: 'none' }}
      >
        {copied === 'thread' ? 'Copied!' : `T:${threadId.slice(0, 6)}`}
      </span>

      <span style={{ color: 'rgba(255,255,255,0.3)' }}>|</span>

      {editing
        ? (
          <>
            <input
              type="text"
              value={draft}
              onChange={e => setDraft(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && handleSaveActorId()}
              style={inputStyle}
              placeholder="actorId"
              autoFocus
            />
            <button onClick={handleSaveActorId} style={btnStyle}>OK</button>
          </>
          )
        : (
          <>
            <span
              onClick={() => handleCopy('actor', actorId)}
              title={`actorId: ${actorId}\nClick to copy`}
              style={{ cursor: 'pointer', userSelect: 'none', color: '#a5d8f3' }}
            >
              {copied === 'actor' ? 'Copied!' : `A:${actorId.slice(0, 6)}`}
            </span>
            <button
              onClick={() => { setDraft(actorId); setEditing(true); }}
              title="Edit actorId"
              style={{ ...btnStyle, fontSize: 9, padding: '1px 4px' }}
            >
              Edit
            </button>
          </>
          )}

      <button onClick={onNewThread} title="Start new conversation" style={btnStyle}>
        New
      </button>
    </div>
  );
}
