import * as cdk from 'aws-cdk-lib'
import * as s3 from 'aws-cdk-lib/aws-s3'
import * as cloudfront from 'aws-cdk-lib/aws-cloudfront'
import * as origins from 'aws-cdk-lib/aws-cloudfront-origins'
import * as lambda from 'aws-cdk-lib/aws-lambda'
import * as cognito from 'aws-cdk-lib/aws-cognito'
import * as ecr_assets from 'aws-cdk-lib/aws-ecr-assets'
import * as logs from 'aws-cdk-lib/aws-logs'
import * as iam from 'aws-cdk-lib/aws-iam'
import * as apigwv2 from 'aws-cdk-lib/aws-apigatewayv2'
import * as apigwv2_integrations from 'aws-cdk-lib/aws-apigatewayv2-integrations'
import { Construct } from 'constructs'
import * as path from 'path'

export interface FoodRetailStackProps extends cdk.StackProps {
  webAclArn?: string
}

export class FoodRetailStack extends cdk.Stack {
  constructor(scope: Construct, id: string, props?: FoodRetailStackProps) {
    super(scope, id, {
      ...props,
      description: 'Guidance for Generating Food Concepts Using Amazon Bedrock (SO7292)',
      crossRegionReferences: true,
    })

    // ── Cognito ──
    const userPool = new cognito.UserPool(this, 'UserPool', {
      selfSignUpEnabled: false,
      signInAliases: { email: true },
      autoVerify: { email: true },
      standardAttributes: {
        email: { required: true, mutable: true },
      },
      passwordPolicy: {
        minLength: 8,
        requireLowercase: true,
        requireUppercase: true,
        requireDigits: true,
        requireSymbols: false,
      },
      accountRecovery: cognito.AccountRecovery.EMAIL_ONLY,
      removalPolicy: cdk.RemovalPolicy.DESTROY,
    })

    const userPoolClient = new cognito.UserPoolClient(this, 'UserPoolClient', {
      userPool,
      authFlows: { userPassword: true, userSrp: true },
      preventUserExistenceErrors: true,
    })

    // ── S3 bucket for artifacts ──
    const artifactsBucket = new s3.Bucket(this, 'ArtifactsBucket', {
      removalPolicy: cdk.RemovalPolicy.DESTROY,
      autoDeleteObjects: true,
      blockPublicAccess: s3.BlockPublicAccess.BLOCK_ALL,
      encryption: s3.BucketEncryption.S3_MANAGED,
      enforceSSL: true,
      cors: [{
        allowedMethods: [s3.HttpMethods.GET, s3.HttpMethods.PUT, s3.HttpMethods.POST],
        allowedOrigins: ['*'],
        allowedHeaders: ['*'],
      }],
    })

    // ── Lambda (Next.js via Lambda Web Adapter) ──
    const dockerImage = new ecr_assets.DockerImageAsset(this, 'NextImage', {
      directory: path.join(__dirname, '..', '..'),
      platform: ecr_assets.Platform.LINUX_AMD64,
    })

    const fn = new lambda.DockerImageFunction(this, 'NextFunction', {
      code: lambda.DockerImageCode.fromEcr(dockerImage.repository, {
        tagOrDigest: dockerImage.imageTag,
      }),
      memorySize: 1024,
      timeout: cdk.Duration.seconds(300),
      architecture: lambda.Architecture.X86_64,
      environment: {
        AWS_LWA_PORT: '3000',
        AWS_LWA_READINESS_CHECK_PATH: '/api/health',
        NODE_ENV: 'development',
        COGNITO_USER_POOL_ID: userPool.userPoolId,
        COGNITO_CLIENT_ID: userPoolClient.userPoolClientId,
        COGNITO_REGION: cdk.Stack.of(this).region,
        AWS_BEDROCK_REGION: 'us-west-2',
        BEDROCK_CLAUDE_MODEL_ID: process.env.BEDROCK_CLAUDE_MODEL_ID || 'us.anthropic.claude-sonnet-4-6',
        BEDROCK_IMAGE_MODEL_ID: process.env.BEDROCK_IMAGE_MODEL_ID || 'stability.sd3-5-large-v1:0',
      },
      logRetention: logs.RetentionDays.ONE_WEEK,
    })

    fn.addToRolePolicy(new iam.PolicyStatement({
      actions: ['bedrock:InvokeModel', 'bedrock:InvokeModelWithResponseStream'],
      resources: [
        // Cross-region inference profiles route to any US region,
        // so we must allow foundation-model access in all US regions.
        'arn:aws:bedrock:*::foundation-model/*',
        `arn:aws:bedrock:us:${cdk.Stack.of(this).account}:inference-profile/*`,
        `arn:aws:bedrock:${cdk.Stack.of(this).region}:${cdk.Stack.of(this).account}:inference-profile/*`,
      ],
    }))
    artifactsBucket.grantReadWrite(fn)

    // ── API Gateway HTTP API (replaces Function URL) ──
    // No open Lambda resource policy — only API Gateway can invoke the function.
    // API Gateway handles POST bodies without SigV4 signing issues.
    const apiLogGroup = new logs.LogGroup(this, 'ApiAccessLogs', {
      retention: logs.RetentionDays.ONE_WEEK,
      removalPolicy: cdk.RemovalPolicy.DESTROY,
    })

    const httpApi = new apigwv2.HttpApi(this, 'HttpApi', {
      defaultIntegration: new apigwv2_integrations.HttpLambdaIntegration(
        'LambdaIntegration',
        fn,
        { payloadFormatVersion: apigwv2.PayloadFormatVersion.VERSION_2_0 },
      ),
    })

    const defaultStage = httpApi.defaultStage?.node.defaultChild as apigwv2.CfnStage
    defaultStage.accessLogSettings = {
      destinationArn: apiLogGroup.logGroupArn,
      format: JSON.stringify({
        requestId: '$context.requestId',
        ip: '$context.identity.sourceIp',
        requestTime: '$context.requestTime',
        httpMethod: '$context.httpMethod',
        path: '$context.path',
        status: '$context.status',
        responseLength: '$context.responseLength',
      }),
    }

    // ── CloudFront ──

    const apiOrigin = new origins.HttpOrigin(
      `${httpApi.httpApiId}.execute-api.${cdk.Stack.of(this).region}.amazonaws.com`,
      {
        protocolPolicy: cloudfront.OriginProtocolPolicy.HTTPS_ONLY,
        readTimeout: cdk.Duration.seconds(60),
      },
    )

    const distribution = new cloudfront.Distribution(this, 'Distribution', {
      webAclId: props?.webAclArn,
      defaultBehavior: {
        origin: apiOrigin,
        viewerProtocolPolicy: cloudfront.ViewerProtocolPolicy.REDIRECT_TO_HTTPS,
        allowedMethods: cloudfront.AllowedMethods.ALLOW_ALL,
        cachePolicy: cloudfront.CachePolicy.CACHING_DISABLED,
        originRequestPolicy: cloudfront.OriginRequestPolicy.ALL_VIEWER_EXCEPT_HOST_HEADER,
        compress: true,
      },
      additionalBehaviors: {
        '/_next/static/*': {
          origin: apiOrigin,
          viewerProtocolPolicy: cloudfront.ViewerProtocolPolicy.REDIRECT_TO_HTTPS,
          allowedMethods: cloudfront.AllowedMethods.ALLOW_GET_HEAD,
          cachePolicy: cloudfront.CachePolicy.CACHING_OPTIMIZED,
          compress: true,
        },
      },
      httpVersion: cloudfront.HttpVersion.HTTP2,
      minimumProtocolVersion: cloudfront.SecurityPolicyProtocol.TLS_V1_2_2021,
    })

    // ── Outputs ──
    new cdk.CfnOutput(this, 'UserPoolId', {
      value: userPool.userPoolId,
      description: 'Cognito User Pool ID',
    })
    new cdk.CfnOutput(this, 'UserPoolClientId', {
      value: userPoolClient.userPoolClientId,
      description: 'Cognito Client ID',
    })
    new cdk.CfnOutput(this, 'WebsiteURL', {
      value: `https://${distribution.distributionDomainName}`,
    })
    new cdk.CfnOutput(this, 'ArtifactsBucketName', {
      value: artifactsBucket.bucketName,
    })
  }
}
