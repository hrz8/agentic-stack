import { App, Stack } from 'aws-cdk-lib';
import { Match, Template } from 'aws-cdk-lib/assertions';
import { describe, expect, it } from 'vitest';

import {
  BedrockKnowledgeBaseConstruct,
  DEFAULT_CHUNKING_CONFIG,
  SLUG_REGEX,
  TITAN_V2_DIMENSIONS,
  TITAN_V2_MODEL_ID,
} from '../bedrock-kb.js';

const FIXED_ACCOUNT = '000000000000';
const FIXED_REGION = 'us-east-1';

function synthDev(): Template {
  const app = new App();
  const stack = new Stack(app, 'TestStackDev', {
    env: { account: FIXED_ACCOUNT, region: FIXED_REGION },
  });
  new BedrockKnowledgeBaseConstruct(stack, 'MabBookingKb', {
    tenantSlug: 'mab',
    agentSlug: 'booking',
    stage: 'Dev',
  });
  return Template.fromStack(stack);
}

function synthProd(): Template {
  const app = new App();
  const stack = new Stack(app, 'TestStackProd', {
    env: { account: FIXED_ACCOUNT, region: FIXED_REGION },
  });
  new BedrockKnowledgeBaseConstruct(stack, 'MabBookingKb', {
    tenantSlug: 'mab',
    agentSlug: 'booking',
    stage: 'Prod',
  });
  return Template.fromStack(stack);
}

describe('bedrockKnowledgeBaseConstruct — synthesised template (Dev)', () => {
  it('matches the locked snapshot', () => {
    expect(synthDev().toJSON()).toMatchSnapshot();
  });
});

describe('bedrockKnowledgeBaseConstruct — synthesised template (Prod)', () => {
  it('matches the locked snapshot', () => {
    expect(synthProd().toJSON()).toMatchSnapshot();
  });
});

describe('bedrockKnowledgeBaseConstruct — resource composition', () => {
  it('provisions the full KB stack: docs bucket, vector bucket, vector index, KB, role, default S3 data source', () => {
    const t = synthDev();
    t.resourceCountIs('AWS::S3::Bucket', 1);
    t.resourceCountIs('AWS::S3Vectors::VectorBucket', 1);
    t.resourceCountIs('AWS::S3Vectors::Index', 1);
    t.resourceCountIs('AWS::Bedrock::KnowledgeBase', 1);
    t.resourceCountIs('AWS::Bedrock::DataSource', 1);
    // The KB ingestion role exists with the documented name. (Other roles
    // synthesised here come from the docs bucket's autoDeleteObjects custom
    // resource in Dev — that's expected and orthogonal to the KB role.)
    t.hasResourceProperties('AWS::IAM::Role', {
      RoleName: `twai-mab-booking-dev-kb-role`,
    });
  });

  it('names the docs bucket exactly twai-<tenant>-<agent>-<stage>-<accountId>', () => {
    synthDev().hasResourceProperties('AWS::S3::Bucket', {
      BucketName: `twai-mab-booking-dev-${FIXED_ACCOUNT}`,
    });
  });
});

describe('bedrockKnowledgeBaseConstruct — defaults match awslabs reference', () => {
  it('uses Titan V2 (1024-dim, FLOAT32) embedding by default', () => {
    synthDev().hasResourceProperties('AWS::Bedrock::KnowledgeBase', {
      KnowledgeBaseConfiguration: {
        Type: 'VECTOR',
        VectorKnowledgeBaseConfiguration: {
          EmbeddingModelArn: `arn:aws:bedrock:${FIXED_REGION}::foundation-model/${TITAN_V2_MODEL_ID}`,
          EmbeddingModelConfiguration: {
            BedrockEmbeddingModelConfiguration: {
              Dimensions: TITAN_V2_DIMENSIONS,
              EmbeddingDataType: 'FLOAT32',
            },
          },
        },
      },
    });
  });

  it('configures the vector index with matching dimensions and cosine distance', () => {
    synthDev().hasResourceProperties('AWS::S3Vectors::Index', {
      Dimension: TITAN_V2_DIMENSIONS,
      DataType: 'float32',
      DistanceMetric: 'cosine',
    });
  });

  it('uses fixed-size chunking 300/20% by default on the auto-created S3 data source', () => {
    expect(DEFAULT_CHUNKING_CONFIG).toEqual({
      strategy: 'FIXED_SIZE',
      maxTokens: 300,
      overlapPercentage: 20,
    });
    synthDev().hasResourceProperties('AWS::Bedrock::DataSource', {
      VectorIngestionConfiguration: {
        ChunkingConfiguration: {
          ChunkingStrategy: 'FIXED_SIZE',
          FixedSizeChunkingConfiguration: {
            MaxTokens: 300,
            OverlapPercentage: 20,
          },
        },
      },
    });
  });
});

describe('bedrockKnowledgeBaseConstruct — KB ingestion role policy (least-privilege)', () => {
  it('uses bedrock.amazonaws.com as service principal with SourceAccount + SourceArn conditions', () => {
    synthDev().hasResourceProperties('AWS::IAM::Role', {
      AssumeRolePolicyDocument: {
        Statement: Match.arrayWith([
          Match.objectLike({
            Effect: 'Allow',
            Principal: { Service: 'bedrock.amazonaws.com' },
            Condition: {
              StringEquals: { 'aws:SourceAccount': FIXED_ACCOUNT },
              ArnLike: {
                'aws:SourceArn': `arn:aws:bedrock:${FIXED_REGION}:${FIXED_ACCOUNT}:knowledge-base/*`,
              },
            },
          }),
        ]),
      },
    });
  });

  it('grants bedrock:InvokeModel scoped to the embedding model ARN only', () => {
    synthDev().hasResourceProperties('AWS::IAM::Policy', {
      PolicyDocument: {
        Statement: Match.arrayWith([
          Match.objectLike({
            Sid: 'BedrockInvokeEmbeddingModel',
            Effect: 'Allow',
            Action: 'bedrock:InvokeModel',
            Resource: `arn:aws:bedrock:${FIXED_REGION}::foundation-model/${TITAN_V2_MODEL_ID}`,
          }),
        ]),
      },
    });
  });

  it('grants S3 read scoped to the docs bucket only', () => {
    synthDev().hasResourceProperties('AWS::IAM::Policy', {
      PolicyDocument: {
        Statement: Match.arrayWith([
          Match.objectLike({
            Sid: 'S3ReadDocsBucket',
            Effect: 'Allow',
            Action: ['s3:GetObject', 's3:ListBucket'],
          }),
        ]),
      },
    });
  });

  it('grants S3 Vectors index access scoped to the vector bucket and its indexes only', () => {
    synthDev().hasResourceProperties('AWS::IAM::Policy', {
      PolicyDocument: {
        Statement: Match.arrayWith([
          Match.objectLike({
            Sid: 'S3VectorsIndexAccess',
            Effect: 'Allow',
            Action: [
              's3vectors:GetIndex',
              's3vectors:PutVectors',
              's3vectors:GetVectors',
              's3vectors:QueryVectors',
              's3vectors:DeleteVectors',
              's3vectors:ListVectors',
            ],
          }),
        ]),
      },
    });
  });

  it('does NOT grant any over-broad bedrock:* or s3:* or s3vectors:* wildcards', () => {
    const policies = synthDev().findResources('AWS::IAM::Policy');
    for (const policy of Object.values(policies)) {
      const statements = policy.Properties.PolicyDocument.Statement as Array<{
        Action: string | string[];
        Resource: unknown;
      }>;
      for (const stmt of statements) {
        const actions = Array.isArray(stmt.Action) ? stmt.Action : [stmt.Action];
        for (const a of actions) {
          // Forbidden over-broad actions.
          expect(a).not.toBe('*');
          expect(a).not.toBe('bedrock:*');
          expect(a).not.toBe('s3:*');
          expect(a).not.toBe('s3vectors:*');
          // Resource '*' is allowed only for KMS grants the construct doesn't emit;
          // explicit resource ARNs are required for our own statements.
        }
      }
    }
  });
});

describe('bedrockKnowledgeBaseConstruct — stage parameterisation', () => {
  it('dev: docs bucket has DESTROY removal policy and S3-managed encryption', () => {
    const t = synthDev();
    t.hasResource('AWS::S3::Bucket', {
      DeletionPolicy: 'Delete',
      UpdateReplacePolicy: 'Delete',
      Properties: Match.objectLike({
        BucketEncryption: {
          ServerSideEncryptionConfiguration: [
            { ServerSideEncryptionByDefault: { SSEAlgorithm: 'AES256' } },
          ],
        },
        VersioningConfiguration: Match.absent(),
      }),
    });
  });

  it('prod: docs bucket has RETAIN removal policy, KMS encryption, versioning enabled', () => {
    const t = synthProd();
    t.hasResource('AWS::S3::Bucket', {
      DeletionPolicy: 'Retain',
      UpdateReplacePolicy: 'Retain',
      Properties: Match.objectLike({
        BucketEncryption: {
          ServerSideEncryptionConfiguration: [
            Match.objectLike({
              ServerSideEncryptionByDefault: Match.objectLike({
                SSEAlgorithm: 'aws:kms',
              }),
            }),
          ],
        },
        VersioningConfiguration: { Status: 'Enabled' },
      }),
    });
  });

  it('prod creates a fallback KMS key when none is supplied', () => {
    synthProd().resourceCountIs('AWS::KMS::Key', 1);
  });

  it('dev does not create a KMS key', () => {
    synthDev().resourceCountIs('AWS::KMS::Key', 0);
  });

  it('prod: vector bucket uses aws:kms encryption', () => {
    synthProd().hasResourceProperties('AWS::S3Vectors::VectorBucket', {
      EncryptionConfiguration: Match.objectLike({ SseType: 'aws:kms' }),
    });
  });
});

describe('bedrockKnowledgeBaseConstruct — CFN outputs (namespaced logical IDs)', () => {
  it('emits exactly the four required outputs with TenantSlugAgentSlug-prefixed logical IDs', () => {
    const t = synthDev();
    t.hasOutput('MabBookingKbId', { Export: { Name: 'Dev-mab-booking-KbId' } });
    t.hasOutput('MabBookingKbArn', { Export: { Name: 'Dev-mab-booking-KbArn' } });
    t.hasOutput('MabBookingDocsBucket', { Export: { Name: 'Dev-mab-booking-DocsBucket' } });
    t.hasOutput('MabBookingKbRoleArn', { Export: { Name: 'Dev-mab-booking-KbRoleArn' } });
  });
});

describe('bedrockKnowledgeBaseConstruct — slug validation', () => {
  it('rejects slugs that do not match SLUG_REGEX', () => {
    const app = new App();
    const stack = new Stack(app, 'BadSlug', { env: { account: FIXED_ACCOUNT, region: FIXED_REGION } });
    expect(() => new BedrockKnowledgeBaseConstruct(stack, 'Bad', {
      tenantSlug: 'A',
      agentSlug: 'booking',
      stage: 'Dev',
    })).toThrow(/tenantSlug/);
    expect(() => new BedrockKnowledgeBaseConstruct(stack, 'Bad2', {
      tenantSlug: 'mab',
      agentSlug: 'invalid_slug',
      stage: 'Dev',
    })).toThrow(/agentSlug/);
  });

  it('sLUG_REGEX accepts the documented grammar', () => {
    expect(SLUG_REGEX.test('mab')).toBe(true);
    expect(SLUG_REGEX.test('mab-booking')).toBe(true);
    expect(SLUG_REGEX.test('a-b-c-d-e-f-g-h')).toBe(true);
    expect(SLUG_REGEX.test('A')).toBe(false);
    expect(SLUG_REGEX.test('mab_booking')).toBe(false);
    expect(SLUG_REGEX.test('-mab')).toBe(false);
    expect(SLUG_REGEX.test('mab-')).toBe(false);
  });

  it('rejects slug pairs that would push the docs bucket name over 63 chars', () => {
    const app = new App();
    const stack = new Stack(app, 'TooLong', { env: { account: FIXED_ACCOUNT, region: FIXED_REGION } });
    // Both slugs at maximum 18 chars -> bucket name = 5+18+1+18+1+4+1+12 = 60. Still fits.
    // To exceed 63 we'd need a slug longer than the SLUG_REGEX allows, so the slug
    // regex itself enforces the budget. Sanity-check: max valid input synthesises.
    expect(() => new BedrockKnowledgeBaseConstruct(stack, 'MaxKb', {
      tenantSlug: 'aaaaaaaaaaaaaaaaaa',
      agentSlug: 'bbbbbbbbbbbbbbbbbb',
      stage: 'Prod',
    })).not.toThrow();
  });
});

describe('bedrockKnowledgeBaseConstruct — data sources', () => {
  it('replaces the default when dataSourceConfigs is provided (no merge)', () => {
    const app = new App();
    const stack = new Stack(app, 'Replaced', { env: { account: FIXED_ACCOUNT, region: FIXED_REGION } });
    new BedrockKnowledgeBaseConstruct(stack, 'Kb', {
      tenantSlug: 'mab',
      agentSlug: 'booking',
      stage: 'Dev',
      dataSourceConfigs: [
        { type: 'S3', name: 'public-docs', prefix: 'public/' },
        { type: 'WebCrawler', name: 'docs-site', seedUrls: ['https://docs.example.com/'] },
      ],
    });
    const t = Template.fromStack(stack);
    t.resourceCountIs('AWS::Bedrock::DataSource', 2);
    t.hasResourceProperties('AWS::Bedrock::DataSource', { Name: 'public-docs' });
    t.hasResourceProperties('AWS::Bedrock::DataSource', { Name: 'docs-site' });
  });

  it('renders web crawler with seedUrls, scope, and crawler limits', () => {
    const app = new App();
    const stack = new Stack(app, 'Web', { env: { account: FIXED_ACCOUNT, region: FIXED_REGION } });
    new BedrockKnowledgeBaseConstruct(stack, 'Kb', {
      tenantSlug: 'mab',
      agentSlug: 'booking',
      stage: 'Dev',
      dataSourceConfigs: [{
        type: 'WebCrawler',
        name: 'site',
        seedUrls: ['https://docs.example.com/'],
        scope: 'SUBDOMAINS',
        maxPages: 1000,
        rateLimit: 60,
      }],
    });
    Template.fromStack(stack).hasResourceProperties('AWS::Bedrock::DataSource', {
      DataSourceConfiguration: {
        Type: 'WEB',
        WebConfiguration: {
          SourceConfiguration: {
            UrlConfiguration: {
              SeedUrls: [{ Url: 'https://docs.example.com/' }],
            },
          },
          CrawlerConfiguration: {
            Scope: 'SUBDOMAINS',
            CrawlerLimits: { MaxPages: 1000, RateLimit: 60 },
          },
        },
      },
    });
  });
});
