import type { StackProps } from 'aws-cdk-lib';
import type * as kms from 'aws-cdk-lib/aws-kms';
import type { Construct } from 'constructs';

import type { Stage } from './config.js';

import { Stack } from 'aws-cdk-lib';

import { createMemoryEncryptionKey } from './kms.js';

const STACK_NAME = 'TwaiSharedStack';

export type TwaiSharedStackProps = StackProps & {
  readonly stage: Stage;
};

export class TwaiSharedStack extends Stack {
  readonly memoryKey: kms.IKey | undefined;

  constructor(scope: Construct, props: TwaiSharedStackProps) {
    super(scope, STACK_NAME, props);

    this.memoryKey = createMemoryEncryptionKey(this, props.stage);
  }
}
