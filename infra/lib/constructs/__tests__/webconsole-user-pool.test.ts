import { App, Stack } from 'aws-cdk-lib';
import { Match, Template } from 'aws-cdk-lib/assertions';
import { describe, expect, it } from 'vitest';

import { SUPERADMIN_GROUP, WebconsoleUserPool } from '../webconsole-user-pool.js';

const FIXED_ACCOUNT = '000000000000';
const FIXED_REGION = 'us-east-1';

function synth(stage: 'Dev' | 'Prod'): Template {
  const app = new App();
  const stack = new Stack(app, `TestStack${stage}`, {
    env: { account: FIXED_ACCOUNT, region: FIXED_REGION },
  });
  new WebconsoleUserPool(stack, 'Pool', {
    stage,
    callbackUrls: ['https://ops.example.com/auth/callback'],
    logoutUrls: ['https://ops.example.com/'],
  });
  return Template.fromStack(stack);
}

describe('webconsoleUserPool — synthesised template', () => {
  it('matches the locked snapshot (Dev)', () => {
    expect(synth('Dev').toJSON()).toMatchSnapshot();
  });

  it('matches the locked snapshot (Prod)', () => {
    expect(synth('Prod').toJSON()).toMatchSnapshot();
  });
});

describe('webconsoleUserPool — Operator policy', () => {
  it('disables self-signup and requires email as immutable signin alias', () => {
    synth('Dev').hasResourceProperties('AWS::Cognito::UserPool', {
      UserPoolName: 'twai-ops-dev',
      AdminCreateUserConfig: Match.objectLike({ AllowAdminCreateUserOnly: true }),
      UsernameAttributes: ['email'],
      Schema: Match.arrayWith([
        Match.objectLike({ Name: 'email', Required: true, Mutable: false }),
      ]),
    });
  });

  it('makes MFA mandatory with software token only', () => {
    synth('Dev').hasResourceProperties('AWS::Cognito::UserPool', {
      MfaConfiguration: 'ON',
      EnabledMfas: ['SOFTWARE_TOKEN_MFA'],
    });
  });

  it('uses a 12-char password policy with symbols required', () => {
    synth('Dev').hasResourceProperties('AWS::Cognito::UserPool', {
      Policies: {
        PasswordPolicy: Match.objectLike({
          MinimumLength: 12,
          RequireLowercase: true,
          RequireUppercase: true,
          RequireNumbers: true,
          RequireSymbols: true,
        }),
      },
    });
  });

  it('declares the superadmin group', () => {
    synth('Dev').hasResourceProperties('AWS::Cognito::UserPoolGroup', {
      GroupName: SUPERADMIN_GROUP,
    });
  });

  it('client uses authorization-code OAuth with openid/email/profile', () => {
    synth('Dev').hasResourceProperties('AWS::Cognito::UserPoolClient', {
      AllowedOAuthFlows: Match.arrayWith(['code']),
      AllowedOAuthScopes: Match.arrayWith(['openid', 'email', 'profile']),
      CallbackURLs: ['https://ops.example.com/auth/callback'],
      LogoutURLs: ['https://ops.example.com/'],
      PreventUserExistenceErrors: 'ENABLED',
    });
  });

  it('provisions a hosted UI domain prefix per stage', () => {
    synth('Dev').hasResourceProperties('AWS::Cognito::UserPoolDomain', {
      Domain: 'twai-ops-dev',
    });
  });
});

describe('webconsoleUserPool — stage parameterisation', () => {
  it('dev: DESTROY removal policy', () => {
    synth('Dev').hasResource('AWS::Cognito::UserPool', {
      DeletionPolicy: 'Delete',
    });
  });

  it('prod: RETAIN removal policy', () => {
    synth('Prod').hasResource('AWS::Cognito::UserPool', {
      DeletionPolicy: 'Retain',
    });
  });
});

describe('webconsoleUserPool — outputs', () => {
  it('exports user pool id, arn, client id, and domain', () => {
    const outputs = synth('Dev').findOutputs('*') as Record<string, { Export?: { Name?: string } }>;
    const names = Object.values(outputs).map((o) => o.Export?.Name);
    expect(names).toEqual(expect.arrayContaining([
      'Dev-WebconsoleUserPoolId',
      'Dev-WebconsoleUserPoolArn',
      'Dev-WebconsoleUserPoolClientId',
      'Dev-WebconsoleUserPoolDomain',
    ]));
  });
});
