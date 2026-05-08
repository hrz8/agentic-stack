import type { Construct } from 'constructs';
import type { Stage } from './config';

import { RemovalPolicy } from 'aws-cdk-lib';
import * as kms from 'aws-cdk-lib/aws-kms';
import * as ssm from 'aws-cdk-lib/aws-ssm';

import { Stages } from './config.js';

const SSM_PREFIX = '/Twai';

export function createMemoryEncryptionKey(
  scope: Construct,
  stage: Stage,
): kms.IKey | undefined {
  if (stage !== Stages.Prod) {
    return undefined;
  }

  const key = new kms.Key(scope, 'MemoryEncryptionKey', {
    alias: `twai/memory/${stage.toLowerCase()}`,
    description: 'Customer-managed key for AgentCore Memory encryption',
    enableKeyRotation: true,
    removalPolicy: RemovalPolicy.RETAIN,
  });

  new ssm.StringParameter(scope, 'MemoryEncryptionKeyArnParam', {
    parameterName: `${SSM_PREFIX}/${stage}/EncryptionKeyArn`,
    description: 'KMS key ARN for AgentCore Memory encryption',
    stringValue: key.keyArn,
  });

  return key;
}
