import type { Stage } from '../config.js';

import { CfnOutput, Duration, RemovalPolicy, Stack } from 'aws-cdk-lib';
import * as cognito from 'aws-cdk-lib/aws-cognito';
import { Construct } from 'constructs';

import { Stages } from '../config.js';

export const SUPERADMIN_GROUP = 'superadmin';

export type WebconsoleUserPoolProps = {
  stage: Stage;
  callbackUrls: string[];
  logoutUrls: string[];
};

export class WebconsoleUserPool extends Construct {
  readonly userPool: cognito.UserPool;
  readonly userPoolClient: cognito.UserPoolClient;
  readonly userPoolDomain: cognito.UserPoolDomain;

  constructor(scope: Construct, id: string, props: WebconsoleUserPoolProps) {
    super(scope, id);

    const { stage, callbackUrls, logoutUrls } = props;
    const isProd = stage === Stages.Prod;
    const stageSlug = stage.toLowerCase();

    this.userPool = new cognito.UserPool(this, 'UserPool', {
      userPoolName: `twai-ops-${stageSlug}`,
      selfSignUpEnabled: false,
      signInAliases: { email: true },
      autoVerify: { email: true },
      mfa: cognito.Mfa.REQUIRED,
      mfaSecondFactor: { otp: true, sms: false },
      passwordPolicy: {
        minLength: 12,
        requireLowercase: true,
        requireUppercase: true,
        requireDigits: true,
        requireSymbols: true,
        tempPasswordValidity: Duration.days(3),
      },
      accountRecovery: cognito.AccountRecovery.EMAIL_ONLY,
      standardAttributes: {
        email: { required: true, mutable: false },
      },
      removalPolicy: isProd ? RemovalPolicy.RETAIN : RemovalPolicy.DESTROY,
    });

    new cognito.CfnUserPoolGroup(this, 'SuperadminGroup', {
      userPoolId: this.userPool.userPoolId,
      groupName: SUPERADMIN_GROUP,
      description: 'Operators with platform-wide privileges.',
    });

    this.userPoolClient = this.userPool.addClient('AppClient', {
      userPoolClientName: `twai-ops-${stageSlug}`,
      generateSecret: false,
      authFlows: { userSrp: true },
      oAuth: {
        flows: { authorizationCodeGrant: true },
        scopes: [
          cognito.OAuthScope.OPENID,
          cognito.OAuthScope.EMAIL,
          cognito.OAuthScope.PROFILE,
        ],
        callbackUrls,
        logoutUrls,
      },
      preventUserExistenceErrors: true,
      enableTokenRevocation: true,
      accessTokenValidity: Duration.minutes(60),
      idTokenValidity: Duration.minutes(60),
      refreshTokenValidity: Duration.days(30),
    });

    this.userPoolDomain = this.userPool.addDomain('Domain', {
      cognitoDomain: { domainPrefix: `twai-ops-${stageSlug}` },
    });

    new CfnOutput(this, 'UserPoolId', {
      value: this.userPool.userPoolId,
      exportName: `${stage}-WebconsoleUserPoolId`,
    });

    new CfnOutput(this, 'UserPoolArn', {
      value: this.userPool.userPoolArn,
      exportName: `${stage}-WebconsoleUserPoolArn`,
    });

    new CfnOutput(this, 'UserPoolClientId', {
      value: this.userPoolClient.userPoolClientId,
      exportName: `${stage}-WebconsoleUserPoolClientId`,
    });

    new CfnOutput(this, 'UserPoolDomain', {
      value: `${this.userPoolDomain.domainName}.auth.${Stack.of(this).region}.amazoncognito.com`,
      exportName: `${stage}-WebconsoleUserPoolDomain`,
    });
  }
}
