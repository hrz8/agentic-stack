import type { StageProps } from 'aws-cdk-lib';
import type { Construct } from 'constructs';
import type { Stage } from './config';

import { Stage as CdkStage } from 'aws-cdk-lib';

import { TwaiStack } from './stack';

export class TwaiStage extends CdkStage {
  constructor(scope: Construct, stage: Stage, props: StageProps) {
    super(scope, stage, props);
    new TwaiStack(this, { stage });
  }
}
