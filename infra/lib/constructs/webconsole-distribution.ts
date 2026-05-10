import type { ICertificate } from 'aws-cdk-lib/aws-certificatemanager';

import type {
  IOrigin,
} from 'aws-cdk-lib/aws-cloudfront';
import type { Stage } from '../config.js';
import { CfnOutput, Duration } from 'aws-cdk-lib';
import {
  AllowedMethods,
  CachePolicy,
  Distribution,
  experimental,
  LambdaEdgeEventType,
  OriginRequestPolicy,
  ViewerProtocolPolicy,
} from 'aws-cdk-lib/aws-cloudfront';
import { FunctionUrlOrigin } from 'aws-cdk-lib/aws-cloudfront-origins';
import * as lambda from 'aws-cdk-lib/aws-lambda';

import { Construct } from 'constructs';

export type WebconsoleDistributionProps = {
  stage: Stage;
  functionUrl: lambda.IFunctionUrl;
  domainNames?: string[];
  certificate?: ICertificate;
};

export class WebconsoleDistribution extends Construct {
  readonly distribution: Distribution;

  constructor(scope: Construct, id: string, props: WebconsoleDistributionProps) {
    super(scope, id);

    const { stage, functionUrl, domainNames, certificate } = props;

    // OAC-signed origin: CloudFront signs each request with SigV4 (lambda:InvokeFunctionUrl).
    const lambdaOrigin = FunctionUrlOrigin.withOriginAccessControl(functionUrl);

    // experimental.EdgeFunction auto-deploys into us-east-1 (CloudFront's home region) regardless of the consuming stack's region.
    const bodyHashEdge = new experimental.EdgeFunction(this, 'BodyHashEdge', {
      runtime: lambda.Runtime.NODEJS_24_X,
      handler: 'index.handler',
      code: lambda.Code.fromInline(`const crypto = require('node:crypto');
exports.handler = async (event) => {
  const request = event.Records[0].cf.request;
  let bodyBytes;
  if (request.body && request.body.data) {
    bodyBytes = request.body.encoding === 'base64'
      ? Buffer.from(request.body.data, 'base64')
      : Buffer.from(request.body.data, 'utf8');
  } else {
    bodyBytes = Buffer.alloc(0);
  }
  const hash = crypto.createHash('sha256').update(bodyBytes).digest('hex');
  request.headers['x-amz-content-sha256'] = [{
    key: 'X-Amz-Content-Sha256',
    value: hash,
  }];
  return request;
};`),
      memorySize: 128,
      timeout: Duration.seconds(5),
    });

    // The L@E only needs to fire on requests that have a body (POST/PUT). Static-asset behaviors are GET-only.
    const bodyHashEdgeLambda = {
      functionVersion: bodyHashEdge,
      eventType: LambdaEdgeEventType.VIEWER_REQUEST,
      includeBody: true,
    };

    this.distribution = new Distribution(this, 'Distribution', {
      ...(domainNames !== undefined && certificate !== undefined
        ? { domainNames, certificate }
        : {}),

      // Default — every uncached request: SSR pages, server functions, 404s.
      defaultBehavior: {
        origin: lambdaOrigin,
        viewerProtocolPolicy: ViewerProtocolPolicy.REDIRECT_TO_HTTPS,
        allowedMethods: AllowedMethods.ALLOW_ALL,
        cachePolicy: CachePolicy.CACHING_DISABLED,
        originRequestPolicy: OriginRequestPolicy.ALL_VIEWER_EXCEPT_HOST_HEADER,
        compress: true,
        edgeLambdas: [bodyHashEdgeLambda],
      },

      additionalBehaviors: {
        '/assets/*': cacheableStaticBehavior(lambdaOrigin),
        '/favicon-*': cacheableStaticBehavior(lambdaOrigin),
        '/robots.txt': cacheableStaticBehavior(lambdaOrigin),
        '/static/*': cacheableStaticBehavior(lambdaOrigin),
      },

      comment: `twai webconsole (${stage})`,
    });

    new CfnOutput(this, 'DistributionId', {
      value: this.distribution.distributionId,
      exportName: `${stage}-WebconsoleDistributionId`,
    });

    new CfnOutput(this, 'DistributionUrl', {
      value: this.url,
      exportName: `${stage}-WebconsoleDistributionUrl`,
    });
  }

  get url(): string {
    return `https://${this.distribution.distributionDomainName}`;
  }
}

function cacheableStaticBehavior(origin: IOrigin) {
  return {
    origin,
    viewerProtocolPolicy: ViewerProtocolPolicy.REDIRECT_TO_HTTPS,
    allowedMethods: AllowedMethods.ALLOW_GET_HEAD_OPTIONS,
    cachePolicy: CachePolicy.CACHING_OPTIMIZED,
    compress: true,
  };
}
