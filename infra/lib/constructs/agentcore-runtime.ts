import type { SecretRef, Stage } from '../config';
import type { AgentCoreMemory } from './agentcore-memory';

import * as agentcore from '@aws-cdk/aws-bedrock-agentcore-alpha';
import { CfnOutput, Stack } from 'aws-cdk-lib';
import * as iam from 'aws-cdk-lib/aws-iam';
import * as secretsmanager from 'aws-cdk-lib/aws-secretsmanager';
import { Construct } from 'constructs';

export type AgentCoreRuntimeProps = {
  agentName: string;
  dockerAssetPath: string;
  dockerfile: string;
  protocol: agentcore.ProtocolType;
  stage: Stage;
  description?: string;
  environmentVariables?: Record<string, string>;
  secrets?: Record<string, SecretRef>;
  memory?: AgentCoreMemory;
  kbId?: string;
  kbArn?: string;
};

export class AgentCoreRuntime extends Construct {
  readonly runtime: agentcore.Runtime;
  readonly runtimeUrl: string;
  readonly runtimeArn: string;
  readonly agentName: string;

  constructor(scope: Construct, id: string, props: AgentCoreRuntimeProps) {
    super(scope, id);

    const {
      agentName,
      dockerAssetPath,
      dockerfile,
      protocol,
      stage,
      description,
      environmentVariables,
      secrets,
      memory,
      kbId,
      kbArn,
    } = props;

    this.agentName = agentName;

    const envVars: Record<string, string> = {
      ...environmentVariables,
    };
    if (memory) {
      envVars.MEMORY_ID = memory.memory.memoryId;
    }
    if (kbId) {
      envVars.KB_ID = kbId;
    }

    const secretHandles = new Map<string, secretsmanager.ISecret>();
    if (secrets) {
      for (const [envKey, ref] of Object.entries(secrets)) {
        let handle = secretHandles.get(ref.secretName);
        if (!handle) {
          handle = secretsmanager.Secret.fromSecretNameV2(
            this,
            `Secret${secretHandles.size}`,
            ref.secretName,
          );
          secretHandles.set(ref.secretName, handle);
        }
        envVars[envKey] = handle.secretValueFromJson(ref.jsonField).unsafeUnwrap();
      }
    }

    this.runtime = new agentcore.Runtime(this, 'Runtime', {
      runtimeName: `${agentName}_${stage.toLowerCase()}`,
      description: description ?? `${agentName} (${stage})`,
      agentRuntimeArtifact: agentcore.AgentRuntimeArtifact.fromAsset(dockerAssetPath, {
        file: dockerfile,
      }),
      protocolConfiguration: protocol,
      // TODO: switch to usingVpc() for production to restrict access to VPC-only.
      // When doing so: (1) create a VPC construct, (2) place this Runtime in private subnets,
      // (3) deploy the backend Lambda in the same VPC so it can invoke the Runtime,
      // (4) the Runtime endpoint becomes accessible only within the VPC.
      // Example:
      //   networkConfiguration: agentcore.RuntimeNetworkConfiguration.usingVpc(scope, {
      //     vpc,
      //     vpcSubnets: { subnetType: ec2.SubnetType.PRIVATE_WITH_EGRESS },
      //   }),
      networkConfiguration: agentcore.RuntimeNetworkConfiguration.usingPublicNetwork(),
      environmentVariables: envVars,
    });

    // Grant Bedrock model invocation
    this.runtime.addToRolePolicy(
      new iam.PolicyStatement({
        actions: [
          'bedrock:InvokeModel',
          'bedrock:InvokeModelWithResponseStream',
        ],
        resources: ['*'],
      }),
    );

    // Grant Bedrock Retrieve only on own KB ARN (per-Agent isolation)
    if (kbArn) {
      this.runtime.addToRolePolicy(
        new iam.PolicyStatement({
          actions: ['bedrock:Retrieve'],
          resources: [kbArn],
        }),
      );
    }

    // Grant Memory read/write if memory is provided
    if (memory) {
      memory.memory.grantRead(this.runtime);
      memory.memory.grantWrite(this.runtime);

      // GetMemory is control-plane and not covered by grantRead — needed so the agent
      // can discover LTM strategy IDs + namespace templates at cold start.
      this.runtime.addToRolePolicy(
        new iam.PolicyStatement({
          actions: ['bedrock-agentcore:GetMemory'],
          resources: [memory.memory.memoryArn],
        }),
      );

      // Grant KMS permissions if memory uses a customer-managed key
      if (memory.kmsKey) {
        memory.kmsKey.grantEncryptDecrypt(this.runtime);
      }
    }

    for (const handle of secretHandles.values()) {
      handle.grantRead(this.runtime);
    }

    this.runtime.addEndpoint(`${agentName}Endpoint`, {
      description: `${agentName} ${stage} endpoint`,
    });

    this.runtimeUrl = `${agentName} URL`;
    this.runtimeArn = this.runtime.agentRuntimeArn;

    const stack = Stack.of(this);
    const exportPrefix = `${stage}-${agentName}`;

    new CfnOutput(stack, 'RuntimeUrl', {
      value: this.runtimeUrl,
      description: `${agentName} AgentCore Runtime URL`,
      exportName: `${exportPrefix}-RuntimeUrl`,
    });

    new CfnOutput(stack, 'RuntimeArn', {
      value: this.runtime.agentRuntimeArn,
      description: `${agentName} AgentCore Runtime ARN`,
      exportName: `${exportPrefix}-RuntimeArn`,
    });

    new CfnOutput(stack, 'RuntimeId', {
      value: this.runtime.agentRuntimeId,
      description: `${agentName} AgentCore Runtime ID`,
      exportName: `${exportPrefix}-RuntimeId`,
    });
  }
}
