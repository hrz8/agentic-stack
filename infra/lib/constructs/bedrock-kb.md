# BedrockKnowledgeBaseConstruct

Provisions one Agent's full RAG storage stack: an S3 docs bucket, an S3 Vectors bucket + index, a Bedrock Knowledge Base, an IAM ingestion role, and at least one data source. This is the base building block that `PerAgentConstruct` (Epic 2) composes with the AgentCore Runtime.

Per ADR-0002, each (Tenant, Agent) pair owns exactly one KB, one docs bucket, and one runtime — so this construct is instantiated once per Agent.

## Defaults

|                     | Value                                                 | Source            |
| ------------------- | ----------------------------------------------------- | ----------------- |
| Embedding model     | Titan V2 (`amazon.titan-embed-text-v2:0`)             | awslabs reference |
| Dimensions          | 1024 (FLOAT32, cosine)                                | awslabs reference |
| Chunking            | Fixed-size, 300 tokens, 20% overlap                   | awslabs reference |
| Storage             | S3 Vectors (no OpenSearch idle floor)                 | PRD-01            |
| Default data source | One S3 source named `primary` against the docs bucket | this construct    |

## Stage parameterisation

|                | Dev                                                      | Prod                                                      |
| -------------- | -------------------------------------------------------- | --------------------------------------------------------- |
| Removal policy | `DESTROY` (auto-delete bucket contents on `cdk destroy`) | `RETAIN`                                                  |
| Encryption     | AWS-managed (S3 SSE-S3, vector bucket AES256)            | CMK from `kmsKey` prop, fallback per-Agent CMK if omitted |
| Versioning     | off                                                      | on (docs bucket)                                          |

## Inputs

```ts
interface BedrockKnowledgeBaseConstructProps {
  tenantSlug: string; // ^[a-z][a-z0-9-]{0,16}[a-z0-9]$
  agentSlug: string; // same grammar
  stage: "Dev" | "Prod";
  embeddingConfig?: EmbeddingConfig; // default: Titan V2 1024/F32/COSINE
  chunkingConfig?: ChunkingConfig; // default: FIXED_SIZE 300/20%
  dataSourceConfigs?: DataSourceConfig[]; // default: one S3 source on docs bucket
  kmsKey?: kms.IKey; // Prod only; auto-fallback if omitted
  description?: string;
}
```

## Outputs

| Property     | Type         | CFN logical ID                          | CFN export name                       |
| ------------ | ------------ | --------------------------------------- | ------------------------------------- |
| `kbId`       | `string`     | `<TenantPascal><AgentPascal>KbId`       | `<Stage>-<tenant>-<agent>-KbId`       |
| `kbArn`      | `string`     | `<TenantPascal><AgentPascal>KbArn`      | `<Stage>-<tenant>-<agent>-KbArn`      |
| `docsBucket` | `s3.IBucket` | `<TenantPascal><AgentPascal>DocsBucket` | `<Stage>-<tenant>-<agent>-DocsBucket` |
| `kbRoleArn`  | `string`     | `<TenantPascal><AgentPascal>KbRoleArn`  | `<Stage>-<tenant>-<agent>-KbRoleArn`  |

Plus the underlying `knowledgeBase`, `kbRole`, `vectorBucket`, `vectorIndex`, `dataSources[]` for advanced composition.

## Examples

### Minimum: one Agent, defaults everywhere

```ts
import { BedrockKnowledgeBaseConstruct } from "./constructs/bedrock-kb";

new BedrockKnowledgeBaseConstruct(this, "MabBookingKb", {
  tenantSlug: "mab",
  agentSlug: "booking",
  stage: "Dev",
});
```

This produces:

- S3 docs bucket `twai-mab-booking-dev-<accountId>`
- S3 Vectors bucket `twai-mab-booking-dev-vec`
- S3 Vectors index `mab-booking-idx` (1024-dim, FLOAT32, cosine)
- Bedrock KB `twai-mab-booking-dev-kb`
- IAM role `twai-mab-booking-dev-kb-role` (least-privilege)
- One S3 data source `primary` on the docs bucket, chunked at 300/20%

### Add a public-docs S3 prefix and a web crawler

```ts
new BedrockKnowledgeBaseConstruct(this, "AcmeAssistantKb", {
  tenantSlug: "acme",
  agentSlug: "assistant",
  stage: "Dev",
  dataSourceConfigs: [
    { type: "S3", name: "primary" }, // docs bucket
    {
      type: "S3",
      name: "public-docs",
      bucket: sharedPublicDocsBucket,
      prefix: "acme/",
    },
    {
      type: "WebCrawler",
      name: "help-site",
      seedUrls: ["https://help.acme.example/"],
      scope: "HOST_ONLY",
      maxPages: 5000,
      rateLimit: 60,
    },
  ],
});
```

Note: when `dataSourceConfigs` is provided, it **fully replaces** the default — list the docs-bucket source explicitly if you want it.

### Adding a second Tenant — copy-paste, swap slugs

```ts
new BedrockKnowledgeBaseConstruct(this, "MyClientHelpdeskKb", {
  tenantSlug: "myclient",
  agentSlug: "helpdesk",
  stage: "Dev",
});
```

That's it — no IAM, no bucket, no naming to figure out by hand.

### Prod with a stack-level CMK injected by the parent

```ts
const stackKey = new kms.Key(this, "TenantStackKey", {
  /* ... */
});

new BedrockKnowledgeBaseConstruct(this, "MabBookingKb", {
  tenantSlug: "mab",
  agentSlug: "booking",
  stage: "Prod",
  kmsKey: stackKey,
});
```

If `kmsKey` is omitted in Prod, the construct creates a per-Agent CMK as a fallback so the construct stays deployable on its own.

### Override the embedding model

```ts
new BedrockKnowledgeBaseConstruct(this, "KbWithCohere", {
  tenantSlug: "mab",
  agentSlug: "booking",
  stage: "Dev",
  embeddingConfig: {
    modelArn: `arn:aws:bedrock:us-east-1::foundation-model/cohere.embed-english-v3`,
    dimensions: 1024,
    dataType: "FLOAT32",
    similarityMetric: "COSINE",
  },
});
```

The embedding `dimensions` value is propagated into the S3 Vectors index dimension — the type system enforces that they cannot drift.

## Data source shape

```ts
type DataSourceConfig =
  | {
      type: "S3";
      name?: string;
      bucket?: s3.IBucket; // defaults to docsBucket
      prefix?: string; // single inclusion prefix
      chunkingConfig?: ChunkingConfig;
    }
  | {
      type: "WebCrawler";
      name?: string;
      seedUrls: string[];
      scope?: "HOST_ONLY" | "SUBDOMAINS";
      inclusionFilters?: string[];
      exclusionFilters?: string[];
      maxPages?: number;
      rateLimit?: number;
      chunkingConfig?: ChunkingConfig;
    };
```

Confluence and SharePoint are deferred (see PRD-00 §Out of scope).

## IAM scoping

The KB ingestion role is assumed only by `bedrock.amazonaws.com` and only when `aws:SourceAccount` matches this account and `aws:SourceArn` is a Bedrock KB ARN — so other services and other accounts cannot borrow it.

The role's policy contains exactly:

- `bedrock:InvokeModel` on the embedding model ARN only
- `s3:GetObject`, `s3:ListBucket` on the docs bucket only
- `s3vectors:{GetIndex,PutVectors,GetVectors,QueryVectors,DeleteVectors,ListVectors}` on the vector bucket and its indexes only
- `kms:Decrypt`/`kms:GenerateDataKey*` on the KMS key (Prod only)

There are no `*` actions and no over-broad `bedrock:*`/`s3:*`/`s3vectors:*` wildcards. The snapshot test asserts this directly.

## S3 Vectors implementation note

`aws-cdk-lib@2.244.0` ships L1 resources (`AWS::S3Vectors::VectorBucket`, `AWS::S3Vectors::Index`, and `AWS::Bedrock::KnowledgeBase` with `s3VectorsConfiguration`), so the construct uses L1 directly. The `AwsCustomResource` fallback documented in PRD-01 §1.7 is not needed at this CDK version. If a future version ships L2s, the public surface (`kbId`/`kbArn`/`docsBucket`/`kbRoleArn`) does not change — internals are local to the construct.
