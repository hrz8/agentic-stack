import type { Stage } from '../config';

import { CfnOutput, RemovalPolicy } from 'aws-cdk-lib';
import {
  CachePolicy,
  Distribution,
  Function as CloudFrontFunction,
  FunctionCode,
  FunctionEventType,
  S3OriginAccessControl,
  Signing,
  ViewerProtocolPolicy,
} from 'aws-cdk-lib/aws-cloudfront';
import { S3BucketOrigin } from 'aws-cdk-lib/aws-cloudfront-origins';
import { BlockPublicAccess, Bucket, BucketEncryption } from 'aws-cdk-lib/aws-s3';
import { Construct } from 'constructs';

import { Stages } from '../config';

export type FrontendDistributionProps = {
  stage: Stage;
  basicAuthUsername?: string;
  basicAuthPassword?: string;
};

export class FrontendDistribution extends Construct {
  readonly bucket: Bucket;
  readonly distribution: Distribution;

  constructor(scope: Construct, id: string, props: FrontendDistributionProps) {
    super(scope, id);

    const { stage, basicAuthUsername, basicAuthPassword } = props;
    const isProd = stage === Stages.Prod;

    this.bucket = new Bucket(this, 'Bucket', {
      bucketName: `twai-frontend-${stage.toLowerCase()}-${this.node.addr.slice(0, 8)}`,
      blockPublicAccess: BlockPublicAccess.BLOCK_ALL,
      encryption: BucketEncryption.S3_MANAGED,
      enforceSSL: true,
      versioned: false,
      removalPolicy: isProd ? RemovalPolicy.RETAIN : RemovalPolicy.DESTROY,
      autoDeleteObjects: !isProd,
    });

    const oac = new S3OriginAccessControl(this, 'OAC', {
      signing: Signing.SIGV4_ALWAYS,
    });

    const functionAssociations = buildBasicAuthAssociations(
      this,
      basicAuthUsername,
      basicAuthPassword,
    );

    this.distribution = new Distribution(this, 'Distribution', {
      defaultRootObject: 'index.html',
      defaultBehavior: {
        origin: S3BucketOrigin.withOriginAccessControl(this.bucket, {
          originAccessControl: oac,
        }),
        viewerProtocolPolicy: ViewerProtocolPolicy.REDIRECT_TO_HTTPS,
        cachePolicy: CachePolicy.CACHING_OPTIMIZED,
        functionAssociations,
      },
      // SPA fallback: TanStack Router owns client-side routing, so deep links
      // (/chat, /thread/123, …) must serve index.html instead of S3's 403/404.
      errorResponses: [
        { httpStatus: 403, responsePagePath: '/index.html', responseHttpStatus: 200 },
        { httpStatus: 404, responsePagePath: '/index.html', responseHttpStatus: 200 },
      ],
      comment: `twai frontend (${stage})`,
    });

    new CfnOutput(this, 'BucketName', {
      value: this.bucket.bucketName,
      exportName: `${stage}-FrontendBucketName`,
    });

    new CfnOutput(this, 'DistributionId', {
      value: this.distribution.distributionId,
      exportName: `${stage}-FrontendDistributionId`,
    });

    new CfnOutput(this, 'DistributionUrl', {
      value: this.url,
      exportName: `${stage}-FrontendDistributionUrl`,
    });
  }

  get url(): string {
    return `https://${this.distribution.distributionDomainName}`;
  }
}

function buildBasicAuthAssociations(
  scope: Construct,
  username: string | undefined,
  password: string | undefined,
) {
  if (!username || !password) {
    return undefined;
  }

  if (username.includes(':')) {
    throw new Error('BASIC_AUTH_USERNAME must not contain ":" (RFC 7617).');
  }

  // CloudFront Functions have no runtime config — credentials are embedded
  // in the function code (and therefore visible in the CFN template). This is
  // fine for a testing gate but should not be treated as real security.
  const encoded = Buffer.from(`${username}:${password}`).toString('base64');

  const fn = new CloudFrontFunction(scope, 'BasicAuthFunction', {
    code: FunctionCode.fromInline(`
function handler(event) {
  var request = event.request;
  var headers = request.headers;
  var expected = "Basic ${encoded}";
  if (!headers.authorization || headers.authorization.value !== expected) {
    return {
      statusCode: 401,
      statusDescription: "Unauthorized",
      headers: {
        "www-authenticate": { value: 'Basic realm="twai"' },
      },
    };
  }
  return request;
}
    `.trim()),
  });

  return [{ function: fn, eventType: FunctionEventType.VIEWER_REQUEST }];
}
