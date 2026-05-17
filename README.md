# Guidance for Generating Food Concepts Using Amazon Bedrock

## Table of Contents

1. [Overview](#overview)
    - [Architecture](#architecture)
    - [Cost](#cost)
2. [Prerequisites](#prerequisites)
    - [Operating System](#operating-system)
    - [Third-Party Tools](#third-party-tools)
    - [AWS Account Requirements](#aws-account-requirements)
    - [AWS CDK Bootstrap](#aws-cdk-bootstrap)
    - [Service Limits](#service-limits)
    - [Supported Regions](#supported-regions)
3. [Deployment Steps](#deployment-steps)
4. [Deployment Validation](#deployment-validation)
5. [Running the Guidance](#running-the-guidance)
6. [Next Steps](#next-steps)
7. [Cleanup](#cleanup)
8. [FAQ, Known Issues, Additional Considerations, and Limitations](#faq-known-issues-additional-considerations-and-limitations)
9. [Notices](#notices)
10. [Authors](#authors)

## Overview

This Guidance demonstrates how food retailers can use generative AI to accelerate private-label product development. A user enters a food category and positioning, and the application generates product concepts, manufacturing recipes, bills of materials, target consumer personas, packaging mockups with marketing copy, regulatory nutrition labels with pricing analysis, and a supplier-ready export bundle — all in under 2 minutes.

The application is built entirely on AWS serverless services and uses two Amazon Bedrock foundation models: Claude Sonnet 4.5 for text generation (concepts, recipes, labels, marketing copy) and Stable Diffusion 3.5 Large for packaging image generation. A typical end-to-end run makes approximately 12 Claude calls and 3 image generation calls, with Bedrock calls parallelized to minimize latency.

### Architecture

The application is deployed as a single Next.js 14 application (React frontend + API routes) running inside an AWS Lambda container via Lambda Web Adapter. Amazon CloudFront serves as the global CDN with TLS 1.2+ enforcement, routing all traffic through an API Gateway HTTP API (with access logging enabled) to the Lambda function. Amazon Cognito handles user authentication with JWT-based sign-in. Generated artifacts are stored in Amazon S3 with all public access blocked and enforced SSL.

![Architecture Diagram](assets/images/guidance-for-generating-food-concepts-using-amazon-bedrock-on-aws-architecture.png)

#### Architecture Flow

1. The user accesses the application through their browser via Amazon CloudFront, which serves the React-based UI from edge locations, caching static assets for low-latency delivery and terminating SSL via ACM-managed certificates.
2. The user authenticates by submitting their email and password to Amazon Cognito, which validates credentials and issues JWT tokens (ID + Access). Password policies are enforced and self-registration is disabled — users must be created by an administrator.
3. Amazon Cognito returns the signed JWT tokens to the client. Subsequent API requests include the token in the Authorization header, which the Lambda function verifies on each call.
4. Authenticated requests are forwarded by CloudFront to the Amazon API Gateway HTTP API, which provides a managed HTTPS endpoint with a 30-second integration timeout. Only API Gateway is authorized to invoke the Lambda function — there is no open resource policy.
5. API Gateway routes the request to an AWS Lambda function running the full Next.js 14 application (React frontend + API routes) as a single Docker container via Lambda Web Adapter. The function is configured with 1024 MB memory and a 300-second timeout.
6. For text generation tasks (product concepts, recipes, BOMs, nutrition labels, pricing analysis, and marketing copy), the Lambda function invokes Amazon Bedrock using the Claude Sonnet 4.5 cross-region inference profile (`us.anthropic.claude-sonnet-4-5-20250929-v1:0`), which routes requests across US regions for optimal availability.
7. For packaging image generation, the Lambda function invokes Amazon Bedrock using Stable Diffusion 3.5 Large (`stability.sd3-5-large-v1:0`) in us-west-2, producing professional product mockups at 1 megapixel resolution. Three images are generated in parallel per packaging run.
8. Generated artifacts — including images, BOMs, recipes, labels, and export bundles — are stored in Amazon S3 with S3-managed encryption (AES-256), enforced SSL, and all public access blocked.

### Cost

You are responsible for the cost of the AWS services used while running this Guidance. As of March 2026, the cost for running this Guidance with the default settings in US West (Oregon) is approximately **$0.13 per run** (one complete product development workflow).

We recommend creating a [Budget](https://docs.aws.amazon.com/cost-management/latest/userguide/budgets-managing-costs.html) through [AWS Cost Explorer](https://aws.amazon.com/aws-cost-management/aws-cost-explorer/) to help manage costs. Prices are subject to change. For full details, refer to the pricing webpage for each AWS service used in this Guidance.

### Sample Cost Table

The following table provides a sample cost breakdown for deploying this Guidance with the default parameters in the US West (Oregon) Region for one month, assuming 500 runs per month.

| AWS Service | Dimensions | Cost [USD] |
| --- | --- | --- |
| Amazon Bedrock (Claude Sonnet 4.5) | ~12 invocations per run × 500 runs, ~4K tokens per call | $10.00/month |
| Amazon Bedrock (SD 3.5 Large) | 3 image generations per run × 500 runs | $50.00/month |
| AWS Lambda | 500 invocations, 1024 MB, avg 60s duration | $0.50/month |
| Amazon CloudFront | ~500 requests + static asset caching | $0.50/month |
| Amazon API Gateway (HTTP API) | ~500 API calls per month | $0.50/month |
| Amazon S3 | Artifact storage with 30-day lifecycle | $0.25/month |
| Amazon Cognito | Up to 10,000 MAUs (free tier) | $0.00/month |
| Amazon CloudWatch | Lambda logs, 1-week retention | $0.25/month |
| **Total** | **500 runs/month** | **~$62.00/month** |

## Prerequisites

### Operating System

These deployment instructions are optimized to best work on **macOS**, **Amazon Linux 2023 AMI**, and **Windows 10/11**. 

**Windows-specific requirements:**
- **Docker Desktop** with the WSL 2 backend enabled. Open Docker Desktop → Settings → General → ensure "Use the WSL 2 based engine" is checked. The Docker daemon must be running before deployment.
- **PowerShell 5.1+** (included with Windows 10/11) or **PowerShell 7+** for running the automated deploy script.
- All manual deployment commands (`npm`, `npx cdk`, `aws`, `curl`) work natively in PowerShell and Command Prompt.

### Third-Party Tools

| Tool | Version | Purpose |
| --- | --- | --- |
| Node.js | 18+ | Application runtime and build |
| npm | 9+ | Package management (bundled with Node.js) |
| Docker | 20+ | Build the Lambda container image |
| AWS CDK CLI | 2.120+ | Infrastructure deployment (`npm install -g aws-cdk`) |
| AWS CLI | 2.x | Account configuration and user management |

### AWS Account Requirements

- An AWS account with permissions to create CloudFormation stacks, Lambda functions, API Gateway APIs, CloudFront distributions, S3 buckets, Cognito user pools, IAM roles, ECR repositories, and CloudWatch log groups.
- Amazon Bedrock model access must be enabled for the following models:
  - **Claude Sonnet 4.5** — Enable the cross-region inference profile `us.anthropic.claude-sonnet-4-5-20250929-v1:0`. This routes requests across US regions automatically.
  - **Stable Diffusion 3.5 Large** — Enable `stability.sd3-5-large-v1:0` in the `us-west-2` region.
- To enable model access, navigate to the [Amazon Bedrock console](https://console.aws.amazon.com/bedrock/) → Model access → Request access for the required models.
- AWS CLI must be configured with credentials: `aws configure`

### AWS CDK Bootstrap

This Guidance uses AWS CDK. If you are using AWS CDK for the first time in your account/region, you must bootstrap the environment:

```bash
cd cdk
npx cdk bootstrap aws://<YOUR_ACCOUNT_ID>/us-west-2
```

### Service Limits

| Service | Limit | Default | Notes |
| --- | --- | --- | --- |
| Amazon Bedrock | Invocations per minute (Claude) | Varies by region | Cross-region inference distributes load across US regions |
| Amazon Bedrock | Invocations per minute (SD 3.5) | Varies by region | 3 concurrent image generation calls per run |
| AWS Lambda | Concurrent executions | 1,000 | Each demo run uses 1 Lambda invocation |
| Amazon ECR | Max image size | 10 GB | Docker image is ~200 MB |

### Supported Regions

This Guidance is designed to be deployed in **us-west-2 (US West - Oregon)**. The Claude Sonnet 4.5 model uses a cross-region inference profile that routes requests across US regions. Stable Diffusion 3.5 Large is invoked directly in us-west-2.

## Deployment Steps

### Automated Deployment

A one-click deploy script is included for convenience. It installs dependencies, bootstraps CDK, deploys the stack, creates a test user, and validates the deployment:

**macOS / Linux:**
```bash
chmod +x deploy.sh
./deploy.sh
```

**Windows (PowerShell):**
```powershell
.\deploy.ps1
```

> **Note:** You must still enable Amazon Bedrock model access manually before running the script. See [AWS Account Requirements](#aws-account-requirements).

### Manual Deployment

1. Clone the repository:

```bash
git clone https://github.com/aws-solutions-library-samples/guidance-for-generating-food-concepts-using-amazon-bedrock.git
cd guidance-for-generating-food-concepts-using-amazon-bedrock
```

2. Install application dependencies:

```bash
npm install
```

3. Install CDK dependencies:

```bash
cd cdk
npm install
cd ..
```

4. Bootstrap CDK (first time only — replace `<YOUR_ACCOUNT_ID>` with your AWS account ID):

```bash
cd cdk
npx cdk bootstrap aws://<YOUR_ACCOUNT_ID>/us-west-2
cd ..
```

5. Deploy the stack:

```bash
cd cdk
npx cdk deploy --require-approval never
cd ..
```

This builds the Docker image, pushes it to Amazon ECR, and deploys the full stack (Lambda, API Gateway, CloudFront, Cognito, S3, CloudWatch). First deploy takes approximately 10 minutes.

6. Note the CloudFormation outputs printed after deployment:

```
FoodRetailAIDemo.WebsiteURL = https://<distribution-id>.cloudfront.net
FoodRetailAIDemo.UserPoolId = us-west-2_XXXXXXXXX
FoodRetailAIDemo.UserPoolClientId = XXXXXXXXXXXXXXXXXXXXXXXXXX
FoodRetailAIDemo.ArtifactsBucketName = foodretailaidemo-artifactsbucket-XXXXXXXXXXXX
```

7. Create a user (self-registration is disabled for security):

```bash
aws cognito-idp admin-create-user \
  --user-pool-id <UserPoolId from step 6> \
  --username user@example.com \
  --user-attributes Name=email,Value=user@example.com Name=email_verified,Value=true \
  --temporary-password 'TempPass1' \
  --region us-west-2
```

## Deployment Validation

1. Open the [AWS CloudFormation console](https://console.aws.amazon.com/cloudformation/) in us-west-2 and verify the stack `FoodRetailAIDemo` shows status `CREATE_COMPLETE` (or `UPDATE_COMPLETE` for subsequent deploys).

2. Validate the deployment using the CLI:

```bash
aws cloudformation describe-stacks --stack-name FoodRetailAIDemo --region us-west-2 --query "Stacks[0].StackStatus"
```

Expected output: `"CREATE_COMPLETE"` or `"UPDATE_COMPLETE"`

3. Verify the Lambda function exists:

```bash
aws lambda list-functions --region us-west-2 --query "Functions[?starts_with(FunctionName, 'FoodRetailAIDemo')].FunctionName"
```

4. Verify the health endpoint is responding:

```bash
curl -s https://<distribution-domain-from-outputs>/api/health
```

Expected output: `ok`

## Running the Guidance

1. Open the `WebsiteURL` from the deployment outputs in your browser (e.g., `https://<distribution-id>.cloudfront.net`).

2. Sign in with the user credentials created in Deployment Step 7. On first login, you will be prompted to set a new password.

3. On the demo page, enter a food category (e.g., "Granola Bars") and optional positioning (e.g., "High protein, low sugar, for active adults").

4. Click **Generate Concepts**. The application will:
   - Generate 4 innovative product concepts with names, descriptions, target consumers, flavor profiles, and pricing tiers (~5 seconds).

5. Select a concept to continue. The application will then:
   - Generate a detailed manufacturing recipe and bill of materials with ingredient costs (~5 seconds).
   - Generate 3 target consumer personas with demographics and shopping behaviors (~5 seconds).

6. Select a persona and click **Generate Packaging**. The application will:
   - Run market analysis and generate 3 packaging mockup images with marketing copy and design rationale (~15-20 seconds). Bedrock calls are parallelized across two rounds for speed.

7. Optionally refine the packaging by entering a refinement prompt (e.g., "Make it more premium with gold accents").

8. Continue to the **Label** step. The application will:
   - Generate a nutrition facts panel, allergen declarations, and UK market pricing recommendations (~5 seconds).

9. Click **Export** to download a ZIP bundle containing all generated artifacts (concepts, recipes, BOMs, packaging images, labels, and pricing data) ready for supplier review.

### AI Models Used

| Model | ID | Used For |
| --- | --- | --- |
| Claude Sonnet 4.5 | `us.anthropic.claude-sonnet-4-5-20250929-v1:0` | Concept generation, recipes, BOMs, labels, marketing copy, pricing analysis (cross-region inference) |
| Stable Diffusion 3.5 Large | `stability.sd3-5-large-v1:0` | Packaging mockup image generation (3 images per run) |

### Guardrails (Optional)

The application supports Amazon Bedrock Guardrails for content safety. To enable, set the following environment variables on the Lambda function:

- `BEDROCK_GUARDRAIL_ID` — The guardrail identifier
- `BEDROCK_GUARDRAIL_VERSION` — The guardrail version

When configured, guardrails enforce content filters (violence, hate, sexual, insults, misconduct, prompt attacks), profanity filtering, and PII protection.

### Local Development

```bash
cp .env.example .env
# Edit .env with your Cognito and AWS values from the deployment outputs
npm run dev
```

Open http://localhost:3000

## Next Steps

- **Custom Branding** — Modify `lib/customer-config.ts` to change fonts and branding for different retail customers. The `ACTIVE_CUSTOMER` variable switches between customer profiles.
- **Additional AI Models** — Swap or add models in `lib/bedrock.ts`. For example, use a different Claude model version or add image generation with Amazon Nova Canvas.
- **Guardrails** — Create an Amazon Bedrock Guardrail in the console and set the `BEDROCK_GUARDRAIL_ID` and `BEDROCK_GUARDRAIL_VERSION` environment variables to enforce content safety policies.
- **Custom Domain** — Add a custom domain to the CloudFront distribution by modifying the CDK stack in `cdk/lib/food-retail-stack.ts` with an ACM certificate and Route 53 alias record.
- **Persistent Storage** — Replace the in-memory session handling with Amazon DynamoDB for multi-instance state persistence.
- **CI/CD Pipeline** — Add an AWS CodePipeline or GitHub Actions workflow to automate deployments on push to the main branch.
- **Additional Food Categories** — Extend the prompt templates in `lib/bedrock.ts` to support specialized categories (e.g., beverages, frozen meals, bakery items) with category-specific packaging container types.

## Cleanup

1. Delete the CloudFormation stack and all associated resources:

```bash
cd cdk
npx cdk destroy --region us-west-2
```

2. When prompted, confirm the deletion by typing `y`.

This removes the Lambda function, API Gateway, CloudFront distribution, S3 bucket (including all objects), Cognito user pool, ECR repository, CloudWatch log groups, and all IAM roles created by the stack.

**Note:** The CDK bootstrap stack (`CDKToolkit`) is not deleted by this command. To remove it, delete it manually from the CloudFormation console if no longer needed.

## FAQ, Known Issues, Additional Considerations, and Limitations

**Known Issues**

- **Packaging step timeout** — The packaging generation step makes multiple parallel Bedrock calls. If the API Gateway HTTP API's 30-second integration timeout is exceeded, the request will fail with a 504 error. This is mitigated by parallelizing all Bedrock calls into two rounds, but unusually slow model responses may still cause timeouts. Retry the request if this occurs.
- **Image text rendering** — Stable Diffusion 3.5 Large may produce imperfect text on packaging mockups. Product names and labels on generated images are approximate and intended for concept visualization, not production use.

**Additional Considerations**

- This Guidance creates an Amazon Cognito user pool with self-registration disabled. Users must be created by an administrator using the AWS CLI or console.
- The S3 artifacts bucket is configured with `BlockPublicAccess.BLOCK_ALL`, S3-managed encryption, enforced SSL, `RemovalPolicy.DESTROY`, and `autoDeleteObjects: true`, meaning all objects are deleted when the stack is destroyed.
- Bedrock model invocation costs are usage-based. A single end-to-end run costs approximately $0.13, with image generation (SD 3.5 Large) accounting for the majority of the cost.
- The Lambda function has a 300-second timeout but the API Gateway HTTP API has a 30-second integration timeout. Long-running operations must complete within the API Gateway limit.
- Cross-region inference for Claude Sonnet 4.5 routes requests across US regions. Ensure model access is enabled in all US regions for optimal availability.

**Limitations**

- The application generates UK market pricing recommendations by default. Modify the prompts in `lib/bedrock.ts` to target other markets.
- Export bundles are generated in-memory and returned as a single response. Very large exports may approach Lambda's response size limits.
- The application does not persist generated data between sessions. Refreshing the page clears all in-progress work.

For any feedback, questions, or suggestions, please use the [Issues](https://github.com/aws-solutions-library-samples/guidance-for-generating-food-concepts-using-amazon-bedrock/issues) tab in this repository.

## Notices

*Customers are responsible for making their own independent assessment of the information in this Guidance. This Guidance: (a) is for informational purposes only, (b) represents AWS current product offerings and practices, which are subject to change without notice, and (c) does not create any commitments or assurances from AWS and its affiliates, suppliers or licensors. AWS products or services are provided "as is" without warranties, representations, or conditions of any kind, whether express or implied. AWS responsibilities and liabilities to its customers are controlled by AWS agreements, and this Guidance is not part of, nor does it modify, any agreement between AWS and its customers.*

## Authors

- Charlie Coleman
