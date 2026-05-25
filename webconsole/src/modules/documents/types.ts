export type DocumentRecord = {
  documentId: string;
  tenantId: string;
  agentId: string;
  filename: string;
  size: string;
  uploader: string;
  lastIngestedAt: string | null;
};
