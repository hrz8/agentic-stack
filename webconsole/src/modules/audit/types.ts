export type AuditAction =
  | 'document.upload'
  | 'document.delete'
  | 'kb.sync.trigger'
  | 'kb.sync.complete'
  | 'kb.sync.failed'
  | 'member.invite'
  | 'member.role.change'
  | 'tenant.register'
  | 'agent.register';

export type JsonValue =
  | string
  | number
  | boolean
  | null
  | JsonValue[]
  | { [key: string]: JsonValue };

export type AuditEntry = {
  ts: string;
  actor: string;
  action: AuditAction;
  target: string;
  tenant: string;
  agent: string | null;
  payload: Record<string, JsonValue>;
};
