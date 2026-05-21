# ============================================
# Guidance for Generating Food Concepts (SO9689)
# One-Click Deploy Script (Windows PowerShell)
# ============================================
$ErrorActionPreference = "Stop"

$DEPLOY_REGION = "us-west-2"
$EMAIL_ADDRESS = "user@example.com"

Write-Host "============================================"
Write-Host "Guidance for Generating Food Concepts (SO9689)"
Write-Host "One-Click Deploy Script"
Write-Host "============================================"

$env:AWS_REGION = $DEPLOY_REGION
$ACCOUNT_ID = aws sts get-caller-identity --query Account --output text

Write-Host "Account ID: $ACCOUNT_ID"
Write-Host "Deploy Region: $DEPLOY_REGION"
Write-Host ""

# ============================================
# INSTALL DEPENDENCIES
# ============================================
Write-Host "Step 1: Installing AWS CDK CLI..."
npm install -g aws-cdk

Write-Host "Step 2: Installing application dependencies..."
npm install

Write-Host "Step 3: Installing CDK dependencies..."
Push-Location cdk
npm install
Pop-Location

# ============================================
# CDK BOOTSTRAP
# ============================================
Write-Host "Step 4: Checking CDK bootstrap..."
$CDK_BOOTSTRAP_STACK = $null
try {
    $CDK_BOOTSTRAP_STACK = aws cloudformation describe-stacks --region $DEPLOY_REGION --query "Stacks[?StackName=='CDKToolkit'].StackName" --output text 2>$null
} catch {}

if (-not $CDK_BOOTSTRAP_STACK -or $CDK_BOOTSTRAP_STACK -eq "None") {
    Write-Host "CDK bootstrap not found in region $DEPLOY_REGION. Running cdk bootstrap..."
    Push-Location cdk
    cdk bootstrap "aws://$ACCOUNT_ID/$DEPLOY_REGION"
    Pop-Location
    if ($LASTEXITCODE -ne 0) {
        Write-Host "CDK bootstrap failed."
        exit 1
    }
    Write-Host "CDK bootstrap completed successfully."
} else {
    Write-Host "CDK is already bootstrapped in region $DEPLOY_REGION."
}

# ============================================
# DEPLOYMENT
# ============================================
Write-Host "Step 5: Deploying CDK stack..."
Push-Location cdk
cdk deploy --require-approval never
Pop-Location

if ($LASTEXITCODE -ne 0) {
    Write-Host "CDK deployment failed."
    exit 1
}

Write-Host "CDK deployment completed successfully."

# ============================================
# CAPTURE OUTPUTS
# ============================================
Write-Host "Step 6: Capturing stack outputs..."

$USER_POOL_ID = aws cloudformation describe-stacks `
    --stack-name FoodRetailAIDemo `
    --query "Stacks[0].Outputs[?OutputKey=='UserPoolId'].OutputValue" `
    --output text --region $DEPLOY_REGION

$USER_POOL_CLIENT_ID = aws cloudformation describe-stacks `
    --stack-name FoodRetailAIDemo `
    --query "Stacks[0].Outputs[?OutputKey=='UserPoolClientId'].OutputValue" `
    --output text --region $DEPLOY_REGION

$WEBSITE_URL = aws cloudformation describe-stacks `
    --stack-name FoodRetailAIDemo `
    --query "Stacks[0].Outputs[?OutputKey=='WebsiteURL'].OutputValue" `
    --output text --region $DEPLOY_REGION

$BUCKET_NAME = aws cloudformation describe-stacks `
    --stack-name FoodRetailAIDemo `
    --query "Stacks[0].Outputs[?OutputKey=='ArtifactsBucketName'].OutputValue" `
    --output text --region $DEPLOY_REGION

Write-Host "User Pool ID: $USER_POOL_ID"
Write-Host "Client ID: $USER_POOL_CLIENT_ID"
Write-Host "Website URL: $WEBSITE_URL"
Write-Host "Artifacts Bucket: $BUCKET_NAME"

# ============================================
# CREATE TEST USER
# ============================================
Write-Host "Step 7: Creating test user..."
$TEMP_PASSWORD = -join ((48..57) + (65..90) + (97..122) + (33,35,36,37,38,42,43) | Get-Random -Count 16 | ForEach-Object { [char]$_ })
aws cognito-idp admin-create-user `
    --user-pool-id $USER_POOL_ID `
    --username $EMAIL_ADDRESS `
    --user-attributes Name=email,Value=$EMAIL_ADDRESS Name=email_verified,Value=true `
    --temporary-password "$TEMP_PASSWORD" `
    --message-action SUPPRESS `
    --region $DEPLOY_REGION

Write-Host "Test user created: $EMAIL_ADDRESS"

# ============================================
# VALIDATION
# ============================================
Write-Host "Step 8: Validating deployment..."

$STACK_STATUS = aws cloudformation describe-stacks `
    --stack-name FoodRetailAIDemo `
    --query "Stacks[0].StackStatus" `
    --output text --region $DEPLOY_REGION

if ($STACK_STATUS -eq "CREATE_COMPLETE" -or $STACK_STATUS -eq "UPDATE_COMPLETE") {
    Write-Host "Stack status: $STACK_STATUS - PASSED"
} else {
    Write-Host "Stack status: $STACK_STATUS - FAILED"
    exit 1
}

Write-Host "Checking health endpoint..."
try {
    $HEALTH_RESPONSE = Invoke-WebRequest -Uri "$WEBSITE_URL/api/health" -UseBasicParsing -TimeoutSec 10
    if ($HEALTH_RESPONSE.StatusCode -eq 200) {
        Write-Host "Health check: PASSED (HTTP $($HEALTH_RESPONSE.StatusCode))"
    } else {
        Write-Host "Health check: WARNING (HTTP $($HEALTH_RESPONSE.StatusCode)) - CloudFront may still be propagating"
    }
} catch {
    Write-Host "Health check: WARNING - CloudFront may still be propagating"
}

# ============================================
# SUMMARY
# ============================================
Write-Host ""
Write-Host "============================================"
Write-Host "Deployment completed successfully!"
Write-Host "============================================"
Write-Host "Website URL: $WEBSITE_URL"
Write-Host "User Pool ID: $USER_POOL_ID"
Write-Host "Client ID: $USER_POOL_CLIENT_ID"
Write-Host "Test User: $EMAIL_ADDRESS"
Write-Host "Temporary Password: $TEMP_PASSWORD"
Write-Host ""
Write-Host "IMPORTANT: This is a temporary password. You will be prompted to change it on first login."
Write-Host ""
Write-Host "NOTE: Amazon Bedrock model access must be enabled manually:"
Write-Host "  - Claude Sonnet 4.5 (cross-region inference profile)"
Write-Host "  - Stable Diffusion 3.5 Large (us-west-2)"
Write-Host "  Navigate to: https://console.aws.amazon.com/bedrock/ -> Model access"
Write-Host "============================================"
