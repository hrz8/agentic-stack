import type { Stage } from '../config.js';

import { CfnOutput, RemovalPolicy } from 'aws-cdk-lib';
import * as cognito from 'aws-cdk-lib/aws-cognito';
import { Construct } from 'constructs';

import { Stages } from '../config.js';

export type ChatUserPoolProps = {
  stage: Stage;
};

export class ChatUserPool extends Construct {
  readonly userPool: cognito.UserPool;
  readonly userPoolClient: cognito.UserPoolClient;
  readonly identityPool: cognito.CfnIdentityPool;

  constructor(scope: Construct, id: string, props: ChatUserPoolProps) {
    super(scope, id);

    const { stage } = props;
    const isProd = stage === Stages.Prod;

    this.userPool = new cognito.UserPool(this, 'UserPool', {
      userPoolName: `twai-users-${stage.toLowerCase()}`,
      selfSignUpEnabled: true,
      signInAliases: { email: true },
      autoVerify: { email: true },
      passwordPolicy: {
        minLength: 8,
        requireLowercase: true,
        requireUppercase: true,
        requireDigits: true,
        requireSymbols: false,
      },
      accountRecovery: cognito.AccountRecovery.EMAIL_ONLY,
      removalPolicy: isProd ? RemovalPolicy.RETAIN : RemovalPolicy.DESTROY,
    });

    this.userPoolClient = this.userPool.addClient('AppClient', {
      userPoolClientName: `twai-app-${stage.toLowerCase()}`,
      authFlows: {
        userPassword: true,
        userSrp: true,
      },
      generateSecret: false,
    });

    // Identity Pool — enables anonymous (guest) access with a stable identityId.
    // Each unauthenticated visitor gets a unique identityId persisted in the browser,
    // which can be used as actorId for Memory isolation without requiring sign-up.
    this.identityPool = new cognito.CfnIdentityPool(this, 'IdentityPool', {
      identityPoolName: `twai_identity_${stage.toLowerCase()}`,
      allowUnauthenticatedIdentities: true,
      cognitoIdentityProviders: [
        {
          clientId: this.userPoolClient.userPoolClientId,
          providerName: this.userPool.userPoolProviderName,
        },
      ],
    });

    // Outputs
    new CfnOutput(this, 'UserPoolId', {
      value: this.userPool.userPoolId,
      exportName: `${stage}-UserPoolId`,
    });

    new CfnOutput(this, 'UserPoolClientId', {
      value: this.userPoolClient.userPoolClientId,
      exportName: `${stage}-UserPoolClientId`,
    });

    new CfnOutput(this, 'IdentityPoolId', {
      value: this.identityPool.ref,
      exportName: `${stage}-IdentityPoolId`,
    });
  }
}
