import type { Stage } from '../config.js';
import type { TenantConfig } from '../types/tenant.js';
import type { WebconsoleTables } from './webconsole-tables.js';
import type { WebconsoleUserPool } from './webconsole-user-pool.js';

import { CfnOutput, Duration, Fn, Stack } from 'aws-cdk-lib';
import * as iam from 'aws-cdk-lib/aws-iam';
import * as lambda from 'aws-cdk-lib/aws-lambda';
import { Construct } from 'constructs';

export type WebconsoleFunctionProps = {
  stage: Stage;
  tables: WebconsoleTables;
  tenants: TenantConfig[];
  sessionCookieSecret: string;
};

const PLACEHOLDER = '__unset__';

export class WebconsoleFunction extends Construct {
  readonly fn: lambda.Function;
  readonly functionUrl: lambda.FunctionUrl;
  private readonly tenants: TenantConfig[];

  constructor(scope: Construct, id: string, props: WebconsoleFunctionProps) {
    super(scope, id);

    const { stage, tables, tenants, sessionCookieSecret } = props;
    this.tenants = tenants;

    this.fn = new lambda.Function(this, 'Function', {
      functionName: `twai-webconsole-${stage.toLowerCase()}`,
      code: lambda.Code.fromAsset('../webconsole/.output'),
      runtime: lambda.Runtime.NODEJS_24_X,
      architecture: lambda.Architecture.ARM_64,
      handler: 'server/index.handler',
      memorySize: 1024,
      timeout: Duration.seconds(30),
      environment: {
        NODE_ENV: 'production',
        NODE_OPTIONS: '--enable-source-maps',
        AUTH_PROVIDER: 'cognito',
        COGNITO_USER_POOL_ID: PLACEHOLDER,
        COGNITO_USER_POOL_CLIENT_ID: PLACEHOLDER,
        COGNITO_USER_POOL_DOMAIN: PLACEHOLDER,
        COGNITO_CALLBACK_URL: PLACEHOLDER,
        COGNITO_LOGOUT_URL: PLACEHOLDER,
        SESSION_COOKIE_SECRET: sessionCookieSecret,
        DB_DIALECT: 'dynamodb',
        DYNAMODB_DEMO_TABLE: tables.demoTable.tableName,
        DYNAMODB_USERS_TABLE: tables.usersTable.tableName,
        DYNAMODB_USER_IDENTITIES_TABLE: tables.userIdentitiesTable.tableName,
        DYNAMODB_TENANTS_TABLE: tables.tenantsTable.tableName,
        DYNAMODB_AGENTS_TABLE: tables.agentsTable.tableName,
      },
    });

    for (const table of [
      tables.demoTable,
      tables.usersTable,
      tables.userIdentitiesTable,
      tables.tenantsTable,
      tables.agentsTable,
    ]) {
      table.grantReadWriteData(this.fn);
    }

    this.grantTenantResourceAccess(stage);
    this.grantCloudFormationDescribe();

    this.functionUrl = this.fn.addFunctionUrl({
      authType: lambda.FunctionUrlAuthType.AWS_IAM,
      invokeMode: lambda.InvokeMode.BUFFERED,
    });

    new CfnOutput(this, 'FunctionUrl', {
      value: this.functionUrl.url,
      description: 'Internal origin URL for CloudFront. Direct access returns 403.',
      exportName: `${stage}-WebconsoleFunctionUrl`,
    });

    new CfnOutput(this, 'FunctionArn', {
      value: this.fn.functionArn,
      exportName: `${stage}-WebconsoleFunctionArn`,
    });

    new CfnOutput(this, 'FunctionName', {
      value: this.fn.functionName!,
      exportName: `${stage}-WebconsoleFunctionName`,
    });
  }

  bindUserPool(pool: WebconsoleUserPool, callbackUrl: string, logoutUrl: string): void {
    const region = Stack.of(this).region;
    this.fn.addEnvironment('COGNITO_USER_POOL_ID', pool.userPool.userPoolId);
    this.fn.addEnvironment('COGNITO_USER_POOL_CLIENT_ID', pool.userPoolClient.userPoolClientId);
    this.fn.addEnvironment(
      'COGNITO_USER_POOL_DOMAIN',
      `${pool.userPoolDomain.domainName}.auth.${region}.amazoncognito.com`,
    );
    this.fn.addEnvironment('COGNITO_CALLBACK_URL', callbackUrl);
    this.fn.addEnvironment('COGNITO_LOGOUT_URL', logoutUrl);

    this.fn.addToRolePolicy(new iam.PolicyStatement({
      actions: [
        'cognito-idp:AdminCreateUser',
        'cognito-idp:AdminDeleteUser',
        'cognito-idp:AdminGetUser',
        'cognito-idp:AdminAddUserToGroup',
        'cognito-idp:AdminRemoveUserFromGroup',
        'cognito-idp:AdminResetUserPassword',
        'cognito-idp:AdminDisableUser',
        'cognito-idp:AdminEnableUser',
        'cognito-idp:ListUsers',
        'cognito-idp:ListUsersInGroup',
      ],
      resources: [pool.userPool.userPoolArn],
    }));
  }

  private grantTenantResourceAccess(stage: Stage): void {
    const pairs = this.tenants.flatMap(t =>
      t.agents.map(a => ({ tenantSlug: t.slug, agentSlug: a.agentSlug })),
    );

    if (pairs.length === 0) {
      return;
    }

    const docsBucketArns = pairs.flatMap(({ tenantSlug, agentSlug }) => {
      const bucketName = Fn.importValue(`${stage}-${tenantSlug}-${agentSlug}-DocsBucket`);
      const bucketArn = Fn.join('', ['arn:aws:s3:::', bucketName]);
      return [bucketArn, Fn.join('', [bucketArn, '/*'])];
    });

    this.fn.addToRolePolicy(new iam.PolicyStatement({
      actions: [
        's3:ListBucket',
        's3:GetObject',
        's3:PutObject',
        's3:DeleteObject',
      ],
      resources: docsBucketArns,
    }));

    const kbArns = pairs.map(
      ({ tenantSlug, agentSlug }) => Fn.importValue(`${stage}-${tenantSlug}-${agentSlug}-KbArn`),
    );

    this.fn.addToRolePolicy(new iam.PolicyStatement({
      actions: [
        'bedrock-agent:StartIngestionJob',
        'bedrock-agent:GetIngestionJob',
        'bedrock-agent:ListIngestionJobs',
      ],
      resources: kbArns,
    }));
  }

  private grantCloudFormationDescribe(): void {
    const stack = Stack.of(this);
    this.fn.addToRolePolicy(new iam.PolicyStatement({
      actions: ['cloudformation:DescribeStacks', 'cloudformation:ListStacks'],
      resources: [`arn:aws:cloudformation:${stack.region}:${stack.account}:stack/TwaiTenantStack-*/*`],
    }));
  }
}
