import type * as kms from 'aws-cdk-lib/aws-kms';
import type { Stage } from '../config.js';

import * as agentcore from '@aws-cdk/aws-bedrock-agentcore-alpha';
import { CfnOutput, Duration } from 'aws-cdk-lib';
import { Construct } from 'constructs';

export type AgentCoreMemoryProps = {
  memoryName: string;
  stage: Stage;
  description?: string;
  expirationDays?: number;
  /** Customer-managed KMS key for encryption. If omitted, uses AWS-managed key. */
  kmsKey?: kms.IKey;
};

export class AgentCoreMemory extends Construct {
  readonly memory: agentcore.Memory;
  readonly kmsKey?: kms.IKey;

  constructor(scope: Construct, id: string, props: AgentCoreMemoryProps) {
    super(scope, id);

    const { memoryName, stage, description, expirationDays, kmsKey } = props;
    this.kmsKey = kmsKey;

    this.memory = new agentcore.Memory(this, 'Memory', {
      memoryName: `${memoryName}_${stage.toLowerCase()}`,
      description: description ?? `Memory for ${memoryName} (${stage})`,
      expirationDuration: Duration.days(expirationDays ?? 90),
      kmsKey,
      memoryStrategies: [
        agentcore.MemoryStrategy.usingBuiltInSemantic(),
        agentcore.MemoryStrategy.usingBuiltInUserPreference(),
        agentcore.MemoryStrategy.usingBuiltInSummarization(),
      ],
    });

    const exportPrefix = `${stage}-${memoryName.replace(/_/g, '-')}`;

    new CfnOutput(this, 'MemoryId', {
      value: this.memory.memoryId,
      description: `${memoryName} AgentCore Memory ID`,
      exportName: `${exportPrefix}-MemoryId`,
    });

    new CfnOutput(this, 'MemoryArn', {
      value: this.memory.memoryArn,
      description: `${memoryName} AgentCore Memory ARN`,
      exportName: `${exportPrefix}-MemoryArn`,
    });
  }
}
