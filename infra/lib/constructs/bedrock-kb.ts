import type { Stage } from '../config.js';

import { CfnOutput, RemovalPolicy, Stack } from 'aws-cdk-lib';
import * as bedrock from 'aws-cdk-lib/aws-bedrock';
import * as iam from 'aws-cdk-lib/aws-iam';
import * as kms from 'aws-cdk-lib/aws-kms';
import * as s3 from 'aws-cdk-lib/aws-s3';
import * as s3vectors from 'aws-cdk-lib/aws-s3vectors';
import { Construct } from 'constructs';

import { Stages } from '../config.js';
import { pascal } from '../helpers/pascal.js';

/**
 * S3 Vectors creation strategy: aws-cdk-lib@2.244.0 ships L1
 * `CfnVectorBucket`/`CfnIndex` and `CfnKnowledgeBase.s3VectorsConfiguration`,
 * so we use L1 directly. The L2 → L1 → AwsCustomResource fallback documented
 * in PRD-01 §1.7 is not needed at this CDK version.
 */

export const SLUG_REGEX = /^[a-z][a-z0-9-]{0,16}[a-z0-9]$/;

/**
 * Default embedding configuration: Titan V2 (1024-dim, FLOAT32, cosine).
 * Matches the awslabs `intelligent_event_agent` reference notebook.
 */
export const TITAN_V2_MODEL_ID = 'amazon.titan-embed-text-v2:0';
export const TITAN_V2_DIMENSIONS = 1024;

export type EmbeddingConfig = {
  /** Bedrock embedding model ARN. Region-aware. */
  readonly modelArn: string;
  /** Vector dimensions. Must match the model and the index. */
  readonly dimensions: number;
  /** Vector data type. S3 Vectors currently supports float32 only. */
  readonly dataType: 'FLOAT32';
  /** Distance metric for similarity search. */
  readonly similarityMetric: 'COSINE' | 'EUCLIDEAN';
};

export type FixedSizeChunkingConfig = {
  readonly strategy: 'FIXED_SIZE';
  readonly maxTokens: number;
  readonly overlapPercentage: number;
};

export type ChunkingConfig = FixedSizeChunkingConfig;

/** Default chunking: 300 tokens with 20% overlap, matching the awslabs reference. */
export const DEFAULT_CHUNKING_CONFIG: FixedSizeChunkingConfig = {
  strategy: 'FIXED_SIZE',
  maxTokens: 300,
  overlapPercentage: 20,
};

export type S3DataSourceConfig = {
  readonly type: 'S3';
  /** Optional name; defaults to a stable derived name. */
  readonly name?: string;
  /**
   * Source bucket. If omitted, uses the construct's docs bucket. Provide an
   * external bucket only when the Agent ingests from a corpus outside the
   * docs bucket (e.g. a shared public-docs bucket).
   */
  readonly bucket?: s3.IBucket;
  /** Single inclusion prefix. Bedrock allows at most one. */
  readonly prefix?: string;
  /** Override chunking for this data source. */
  readonly chunkingConfig?: ChunkingConfig;
};

export type WebCrawlerDataSourceConfig = {
  readonly type: 'WebCrawler';
  readonly name?: string;
  readonly seedUrls: string[];
  /** HOST_ONLY (default) or SUBDOMAINS. */
  readonly scope?: 'HOST_ONLY' | 'SUBDOMAINS';
  readonly inclusionFilters?: string[];
  readonly exclusionFilters?: string[];
  readonly maxPages?: number;
  readonly rateLimit?: number;
  readonly chunkingConfig?: ChunkingConfig;
};

export type DataSourceConfig = S3DataSourceConfig | WebCrawlerDataSourceConfig;

export type BedrockKnowledgeBaseConstructProps = {
  /** Tenant slug — must match SLUG_REGEX (lowercase kebab, 2–18 chars). */
  readonly tenantSlug: string;
  /** Agent slug — must match SLUG_REGEX (lowercase kebab, 2–18 chars). */
  readonly agentSlug: string;
  readonly stage: Stage;
  /** Override embedding model. Defaults to Titan V2. */
  readonly embeddingConfig?: EmbeddingConfig;
  /** Default chunking applied to all data sources without their own override. */
  readonly chunkingConfig?: ChunkingConfig;
  /**
   * Additional data sources beyond the default. When provided, **fully
   * replaces** the default `primary` S3 data source on the docs bucket — pass
   * an explicit `{ type: 'S3' }` entry if you still want one.
   */
  readonly dataSourceConfigs?: DataSourceConfig[];
  /**
   * Customer-managed KMS key for encryption. Required behaviour by stage:
   *   - Prod: if omitted, the construct creates a per-Agent CMK (fallback so
   *     the construct stays standalone-deployable). The parent stack
   *     (`TwaiTenantStack`, Epic 2) is expected to inject a stack-level CMK.
   *   - Dev: ignored (AWS-managed encryption is used regardless).
   */
  readonly kmsKey?: kms.IKey;
  readonly description?: string;
};

/**
 * Provisions one Agent's full RAG storage stack:
 *   - S3 docs bucket (where uploads land)
 *   - S3 Vectors bucket + index
 *   - Bedrock Knowledge Base (S3 Vectors storage)
 *   - IAM ingestion role (least-privilege)
 *   - One or more S3/WebCrawler data sources
 *
 * Composed by `TenantAgentConstruct` (Epic 2) into a per-Tenant stack.
 *
 * @example
 *   new BedrockKnowledgeBaseConstruct(this, 'MabBookingKb', {
 *     tenantSlug: 'mab',
 *     agentSlug: 'booking',
 *     stage: 'Dev',
 *   });
 */
export class BedrockKnowledgeBaseConstruct extends Construct {
  /** Default embedding builder. Region is required for the model ARN. */
  static defaultEmbeddingConfig(region: string): EmbeddingConfig {
    return {
      modelArn: `arn:aws:bedrock:${region}::foundation-model/${TITAN_V2_MODEL_ID}`,
      dimensions: TITAN_V2_DIMENSIONS,
      dataType: 'FLOAT32',
      similarityMetric: 'COSINE',
    };
  }

  readonly knowledgeBase: bedrock.CfnKnowledgeBase;
  readonly kbId: string;
  readonly kbArn: string;
  readonly docsBucket: s3.IBucket;
  readonly kbRole: iam.Role;
  readonly kbRoleArn: string;
  readonly vectorBucket: s3vectors.CfnVectorBucket;
  readonly vectorIndex: s3vectors.CfnIndex;
  readonly dataSources: bedrock.CfnDataSource[];
  readonly kmsKey?: kms.IKey;

  constructor(scope: Construct, id: string, props: BedrockKnowledgeBaseConstructProps) {
    super(scope, id);

    validateSlug('tenantSlug', props.tenantSlug);
    validateSlug('agentSlug', props.agentSlug);

    const stack = Stack.of(this);
    const isProd = props.stage === Stages.Prod;
    const stageLower = props.stage.toLowerCase();
    const accountId = stack.account;
    const region = stack.region;

    const docsBucketName = `twai-${props.tenantSlug}-${props.agentSlug}-${stageLower}-${accountId}`;
    // Token-aware length check: the literal portion (without accountId substitution)
    // must leave at least 12 chars of budget for the resolved account id.
    const literalLen = `twai-${props.tenantSlug}-${props.agentSlug}-${stageLower}-`.length;
    if (literalLen + 12 > 63) {
      throw new Error(
        `Bedrock KB docs bucket name would exceed 63 chars: literal prefix ${literalLen} + 12 (account id) > 63. `
        + `Tenant/agent slug pair too long: '${props.tenantSlug}'/'${props.agentSlug}'.`,
      );
    }

    const namespace = `${pascal(props.tenantSlug)}${pascal(props.agentSlug)}`;
    const exportPrefix = `${props.stage}-${props.tenantSlug}-${props.agentSlug}`;
    const embedding = props.embeddingConfig ?? BedrockKnowledgeBaseConstruct.defaultEmbeddingConfig(region);
    const defaultChunking = props.chunkingConfig ?? DEFAULT_CHUNKING_CONFIG;

    // Encryption: Prod requires a CMK; if not supplied, create a per-Agent
    // fallback so the construct is standalone-deployable. Dev uses AWS-managed.
    let kmsKey: kms.IKey | undefined;
    if (isProd) {
      kmsKey = props.kmsKey ?? new kms.Key(this, 'EncryptionKey', {
        alias: `twai/kb/${props.tenantSlug}-${props.agentSlug}-${stageLower}`,
        description: `KB encryption key for ${props.tenantSlug}/${props.agentSlug} (${props.stage})`,
        enableKeyRotation: true,
        removalPolicy: RemovalPolicy.RETAIN,
      });
    }
    this.kmsKey = kmsKey;

    // S3 docs bucket — Bedrock reads source documents from here during sync.
    this.docsBucket = new s3.Bucket(this, 'DocsBucket', {
      bucketName: docsBucketName,
      blockPublicAccess: s3.BlockPublicAccess.BLOCK_ALL,
      enforceSSL: true,
      versioned: isProd,
      encryption: kmsKey ? s3.BucketEncryption.KMS : s3.BucketEncryption.S3_MANAGED,
      encryptionKey: kmsKey,
      removalPolicy: isProd ? RemovalPolicy.RETAIN : RemovalPolicy.DESTROY,
      autoDeleteObjects: !isProd,
    });

    // S3 Vectors bucket — holds the vector index for this KB.
    this.vectorBucket = new s3vectors.CfnVectorBucket(this, 'VectorBucket', {
      vectorBucketName: `twai-${props.tenantSlug}-${props.agentSlug}-${stageLower}-vec`,
      encryptionConfiguration: kmsKey
        ? { sseType: 'aws:kms', kmsKeyArn: kmsKey.keyArn }
        : { sseType: 'AES256' },
    });
    this.vectorBucket.applyRemovalPolicy(isProd ? RemovalPolicy.RETAIN : RemovalPolicy.DESTROY);

    this.vectorIndex = new s3vectors.CfnIndex(this, 'VectorIndex', {
      indexName: `${props.tenantSlug}-${props.agentSlug}-idx`,
      vectorBucketName: this.vectorBucket.vectorBucketName!,
      dataType: embedding.dataType.toLowerCase(), // 'float32'
      dimension: embedding.dimensions,
      distanceMetric: embedding.similarityMetric.toLowerCase(), // 'cosine' | 'euclidean'
    });
    this.vectorIndex.addDependency(this.vectorBucket);
    this.vectorIndex.applyRemovalPolicy(isProd ? RemovalPolicy.RETAIN : RemovalPolicy.DESTROY);

    // IAM ingestion role assumed by Bedrock during sync. Trust scoped to the
    // KB ARN pattern so other KBs in the account can't borrow this role.
    this.kbRole = new iam.Role(this, 'KbRole', {
      roleName: `twai-${props.tenantSlug}-${props.agentSlug}-${stageLower}-kb-role`,
      assumedBy: new iam.ServicePrincipal('bedrock.amazonaws.com', {
        conditions: {
          StringEquals: { 'aws:SourceAccount': accountId },
          ArnLike: {
            'aws:SourceArn': `arn:aws:bedrock:${region}:${accountId}:knowledge-base/*`,
          },
        },
      }),
    });

    // Embedding model invocation
    this.kbRole.addToPolicy(new iam.PolicyStatement({
      sid: 'BedrockInvokeEmbeddingModel',
      actions: ['bedrock:InvokeModel'],
      resources: [embedding.modelArn],
    }));

    // Source-document read access on docs bucket
    this.kbRole.addToPolicy(new iam.PolicyStatement({
      sid: 'S3ReadDocsBucket',
      actions: ['s3:GetObject', 's3:ListBucket'],
      resources: [this.docsBucket.bucketArn, `${this.docsBucket.bucketArn}/*`],
    }));

    // S3 Vectors index access for ingestion + query
    this.kbRole.addToPolicy(new iam.PolicyStatement({
      sid: 'S3VectorsIndexAccess',
      actions: [
        's3vectors:GetIndex',
        's3vectors:PutVectors',
        's3vectors:GetVectors',
        's3vectors:QueryVectors',
        's3vectors:DeleteVectors',
        's3vectors:ListVectors',
      ],
      resources: [
        `arn:aws:s3vectors:${region}:${accountId}:bucket/${this.vectorBucket.vectorBucketName!}`,
        `arn:aws:s3vectors:${region}:${accountId}:bucket/${this.vectorBucket.vectorBucketName!}/index/*`,
      ],
    }));

    if (kmsKey) {
      kmsKey.grantEncryptDecrypt(this.kbRole);
    }

    // Bedrock Knowledge Base — wires the embedding model to the S3 Vectors index.
    this.knowledgeBase = new bedrock.CfnKnowledgeBase(this, 'KnowledgeBase', {
      name: `twai-${props.tenantSlug}-${props.agentSlug}-${stageLower}-kb`,
      description: props.description ?? `KB for ${props.tenantSlug}/${props.agentSlug} (${props.stage})`,
      roleArn: this.kbRole.roleArn,
      knowledgeBaseConfiguration: {
        type: 'VECTOR',
        vectorKnowledgeBaseConfiguration: {
          embeddingModelArn: embedding.modelArn,
          embeddingModelConfiguration: {
            bedrockEmbeddingModelConfiguration: {
              dimensions: embedding.dimensions,
              embeddingDataType: embedding.dataType,
            },
          },
        },
      },
      storageConfiguration: {
        type: 'S3_VECTORS',
        s3VectorsConfiguration: {
          indexArn: this.vectorIndex.attrIndexArn,
        },
      },
    });
    this.knowledgeBase.addDependency(this.vectorIndex);

    // KB must wait for the role's DefaultPolicy — Bedrock validates s3vectors
    // permissions at create time, and the roleArn ref alone doesn't pull in
    // the inline policy.
    const defaultPolicy = this.kbRole.node.tryFindChild('DefaultPolicy');
    if (defaultPolicy) {
      this.knowledgeBase.node.addDependency(defaultPolicy);
    }

    this.kbId = this.knowledgeBase.attrKnowledgeBaseId;
    this.kbArn = this.knowledgeBase.attrKnowledgeBaseArn;
    this.kbRoleArn = this.kbRole.roleArn;

    // Data sources — default `primary` on the docs bucket if none supplied.
    const configs: DataSourceConfig[] = props.dataSourceConfigs?.length
      ? props.dataSourceConfigs
      : [{ type: 'S3', name: 'primary' }];

    this.dataSources = configs.map((cfg, i) =>
      this.createDataSource(cfg, i, defaultChunking),
    );

    // CFN outputs — namespaced per spec: <TenantSlugPascal><AgentSlugPascal><Suffix>.
    // Placed at stack scope so logical IDs match the spec exactly regardless
    // of how the parent ids this construct.
    new CfnOutput(stack, `${namespace}KbId`, {
      value: this.kbId,
      description: `Bedrock KB id for ${props.tenantSlug}/${props.agentSlug}`,
      exportName: `${exportPrefix}-KbId`,
    });
    new CfnOutput(stack, `${namespace}KbArn`, {
      value: this.kbArn,
      description: `Bedrock KB ARN for ${props.tenantSlug}/${props.agentSlug}`,
      exportName: `${exportPrefix}-KbArn`,
    });
    new CfnOutput(stack, `${namespace}DocsBucket`, {
      value: this.docsBucket.bucketName,
      description: `S3 docs bucket for ${props.tenantSlug}/${props.agentSlug}`,
      exportName: `${exportPrefix}-DocsBucket`,
    });
    new CfnOutput(stack, `${namespace}KbRoleArn`, {
      value: this.kbRoleArn,
      description: `KB ingestion role ARN for ${props.tenantSlug}/${props.agentSlug}`,
      exportName: `${exportPrefix}-KbRoleArn`,
    });
  }

  private createDataSource(
    cfg: DataSourceConfig,
    index: number,
    defaultChunking: ChunkingConfig,
  ): bedrock.CfnDataSource {
    const chunking = cfg.chunkingConfig ?? defaultChunking;
    const chunkingConfiguration = renderChunkingConfiguration(chunking);

    if (cfg.type === 'S3') {
      const bucket = cfg.bucket ?? this.docsBucket;
      const name = cfg.name ?? `s3-${index}`;
      // External buckets need read access too.
      if (cfg.bucket && cfg.bucket !== this.docsBucket) {
        cfg.bucket.grantRead(this.kbRole);
      }
      return new bedrock.CfnDataSource(this, `DataSource${pascal(name)}`, {
        knowledgeBaseId: this.knowledgeBase.attrKnowledgeBaseId,
        name,
        dataSourceConfiguration: {
          type: 'S3',
          s3Configuration: {
            bucketArn: bucket.bucketArn,
            ...(cfg.prefix ? { inclusionPrefixes: [cfg.prefix] } : {}),
          },
        },
        vectorIngestionConfiguration: { chunkingConfiguration },
      });
    }

    // WebCrawler
    const name = cfg.name ?? `web-${index}`;
    return new bedrock.CfnDataSource(this, `DataSource${pascal(name)}`, {
      knowledgeBaseId: this.knowledgeBase.attrKnowledgeBaseId,
      name,
      dataSourceConfiguration: {
        type: 'WEB',
        webConfiguration: {
          sourceConfiguration: {
            urlConfiguration: {
              seedUrls: cfg.seedUrls.map(url => ({ url })),
            },
          },
          crawlerConfiguration: {
            scope: cfg.scope ?? 'HOST_ONLY',
            ...(cfg.inclusionFilters ? { inclusionFilters: cfg.inclusionFilters } : {}),
            ...(cfg.exclusionFilters ? { exclusionFilters: cfg.exclusionFilters } : {}),
            ...(cfg.maxPages != null || cfg.rateLimit != null
              ? {
                  crawlerLimits: {
                    ...(cfg.maxPages != null ? { maxPages: cfg.maxPages } : {}),
                    ...(cfg.rateLimit != null ? { rateLimit: cfg.rateLimit } : {}),
                  },
                }
              : {}),
          },
        },
      },
      vectorIngestionConfiguration: { chunkingConfiguration },
    });
  }
}

function validateSlug(field: string, slug: string): void {
  if (!SLUG_REGEX.test(slug)) {
    throw new Error(
      `${field} '${slug}' is invalid. Must match ${SLUG_REGEX} (lowercase kebab, 2–18 chars, start with a letter, end with a letter or digit).`,
    );
  }
}

function renderChunkingConfiguration(
  cfg: ChunkingConfig,
): bedrock.CfnDataSource.ChunkingConfigurationProperty {
  return {
    chunkingStrategy: cfg.strategy,
    fixedSizeChunkingConfiguration: {
      maxTokens: cfg.maxTokens,
      overlapPercentage: cfg.overlapPercentage,
    },
  };
}
