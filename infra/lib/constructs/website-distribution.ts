import type { Stage } from '../config.js';

import { CfnOutput, Duration, Fn, RemovalPolicy } from 'aws-cdk-lib';
import {
  CachePolicy,
  Function as CloudFrontFunction,
  Distribution,
  FunctionCode,
  FunctionEventType,
  FunctionRuntime,
  S3OriginAccessControl,
  Signing,
  ViewerProtocolPolicy,
} from 'aws-cdk-lib/aws-cloudfront';
import { S3BucketOrigin } from 'aws-cdk-lib/aws-cloudfront-origins';
import { BlockPublicAccess, Bucket, BucketEncryption } from 'aws-cdk-lib/aws-s3';
import { Construct } from 'constructs';

import { Stages } from '../config.js';

export type WebsiteDistributionProps = {
  stage: Stage;
};

export class WebsiteDistribution extends Construct {
  readonly bucket: Bucket;
  readonly distribution: Distribution;

  constructor(scope: Construct, id: string, props: WebsiteDistributionProps) {
    super(scope, id);

    const { stage } = props;
    const isProd = stage === Stages.Prod;

    this.bucket = new Bucket(this, 'Bucket', {
      bucketName: `twai-website-${stage.toLowerCase()}-${this.node.addr.slice(0, 8)}`,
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

    const functionAssociations = buildLocaleRedirectAssociations(this);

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
      // Astro is multi-page static, not an SPA: a missing object should serve
      // the generated 404 page with a real 404 status, not rewrite to index.
      // S3 returns 403 (not 404) for missing objects when the bucket is private.
      errorResponses: [
        {
          httpStatus: 403,
          responsePagePath: '/404.html',
          responseHttpStatus: 404,
          ttl: Duration.minutes(5),
        },
        {
          httpStatus: 404,
          responsePagePath: '/404.html',
          responseHttpStatus: 404,
          ttl: Duration.minutes(5),
        },
      ],
      comment: `twai website (${stage})`,
    });

    new CfnOutput(this, 'BucketName', {
      value: this.bucket.bucketName,
      exportName: `${stage}-WebsiteBucketName`,
    });

    new CfnOutput(this, 'DistributionId', {
      value: this.distribution.distributionId,
      exportName: `${stage}-WebsiteDistributionId`,
    });

    new CfnOutput(this, 'DistributionUrl', {
      value: this.url,
      exportName: `${stage}-WebsiteDistributionUrl`,
    });
  }

  get url(): string {
    return `https://${this.distribution.distributionDomainName}`;
  }
}

// Auto-detect Accept-Language on `/` and 302 to `/ms/`
function buildLocaleRedirectAssociations(scope: Construct) {
  const code = Fn.sub(
    `function handler(event) {
  var request = event.request;
  if (request.uri !== "/") return request;
  if (request.cookies && request.cookies["\${COOKIE}"]) return request;
  var al = request.headers["accept-language"];
  if (!al || !al.value) return request;
  var top = al.value.split(",")[0].toLowerCase().split(/[-;]/)[0];
  if (top !== "\${TAG}") return request;
  var qs = "";
  var query = request.querystring;
  if (query) {
    var parts = [];
    for (var k in query) {
      if (Object.prototype.hasOwnProperty.call(query, k)) {
        parts.push(encodeURIComponent(k) + "=" + encodeURIComponent(query[k].value));
      }
    }
    if (parts.length) qs = "?" + parts.join("&");
  }
  return {
    statusCode: 302,
    statusDescription: "Found",
    headers: {
      "location": { value: "\${PREFIX}" + qs },
      "vary": { value: "Accept-Language" },
      "cache-control": { value: "no-store" }
    }
  };
}`,
    { COOKIE: 'tw_locale', PREFIX: '/ms/', TAG: 'ms' },
  );

  const fn = new CloudFrontFunction(scope, 'LocaleRedirectFunction', {
    runtime: FunctionRuntime.JS_2_0,
    code: FunctionCode.fromInline(code),
  });

  return [{ function: fn, eventType: FunctionEventType.VIEWER_REQUEST }];
}
