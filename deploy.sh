#!/bin/bash
set -e

# ============================================
# CONFIGURATION
# ============================================
DEPLOY_REGION="us-west-2"
EMAIL_ADDRESS="user@example.com"

# ============================================
# ENVIRONMENT SETUP
# ============================================
echo "============================================"
echo "Guidance for Generating Food Concepts (SO9689)"
echo "One-Click Deploy Script"
echo "============================================"

export AWS_REGION="${DEPLOY_REGION}"
ACCOUNT_ID=$(aws sts get-caller-identity --query Account --output text)

echo "Account ID: ${ACCOUNT_ID}"
echo "Deploy Region: ${DEPLOY_REGION}"
echo ""

# ============================================
# INSTALL DEPENDENCIES
# ============================================
echo "Step 1: Installing AWS CDK CLI..."
npm install -g aws-cdk

echo "Step 2: Installing application dependencies..."
npm install

echo "Step 3: Installing CDK dependencies..."
cd cdk
npm install
cd ..

# ============================================
# CDK BOOTSTRAP
# ============================================
echo "Step 4: Checking CDK bootstrap..."
CDK_BOOTSTRAP_STACK=$(aws cloudformation describe-stacks --region ${DEPLOY_REGION} --query "Stacks[?StackName=='CDKToolkit'].StackName" --output text 2>/dev/null)

if [ -z "$CDK_BOOTSTRAP_STACK" ] || [ "$CDK_BOOTSTRAP_STACK" == "None" ]; then
    echo "CDK bootstrap not found in region ${DEPLOY_REGION}. Running cdk bootstrap..."
    cd cdk
    cdk bootstrap aws://${ACCOUNT_ID}/${DEPLOY_REGION}
    cd ..
    if [ $? -ne 0 ]; then
        echo "CDK bootstrap failed."
        exit 1
    fi
    echo "CDK bootstrap completed successfully."
else
    echo "CDK is already bootstrapped in region ${DEPLOY_REGION}."
fi

# ============================================
# DEPLOYMENT
# ============================================
echo "Step 5: Deploying CDK stack..."
cd cdk
cdk deploy --require-approval never
cd ..

if [ $? -ne 0 ]; then
    echo "CDK deployment failed."
    exit 1
fi

echo "CDK deployment completed successfully."

# ============================================
# CAPTURE OUTPUTS
# ============================================
echo "Step 6: Capturing stack outputs..."

USER_POOL_ID=$(aws cloudformation describe-stacks \
  --stack-name FoodRetailAIDemo \
  --query 'Stacks[0].Outputs[?OutputKey==`UserPoolId`].OutputValue' \
  --output text \
  --region ${DEPLOY_REGION})

USER_POOL_CLIENT_ID=$(aws cloudformation describe-stacks \
  --stack-name FoodRetailAIDemo \
  --query 'Stacks[0].Outputs[?OutputKey==`UserPoolClientId`].OutputValue' \
  --output text \
  --region ${DEPLOY_REGION})

WEBSITE_URL=$(aws cloudformation describe-stacks \
  --stack-name FoodRetailAIDemo \
  --query 'Stacks[0].Outputs[?OutputKey==`WebsiteURL`].OutputValue' \
  --output text \
  --region ${DEPLOY_REGION})

BUCKET_NAME=$(aws cloudformation describe-stacks \
  --stack-name FoodRetailAIDemo \
  --query 'Stacks[0].Outputs[?OutputKey==`ArtifactsBucketName`].OutputValue' \
  --output text \
  --region ${DEPLOY_REGION})

echo "User Pool ID: ${USER_POOL_ID}"
echo "Client ID: ${USER_POOL_CLIENT_ID}"
echo "Website URL: ${WEBSITE_URL}"
echo "Artifacts Bucket: ${BUCKET_NAME}"

# ============================================
# CREATE TEST USER
# ============================================
echo "Step 7: Creating test user..."
TEMP_PASSWORD=$(openssl rand -base64 16)
aws cognito-idp admin-create-user \
  --user-pool-id ${USER_POOL_ID} \
  --username ${EMAIL_ADDRESS} \
  --user-attributes Name=email,Value=${EMAIL_ADDRESS} Name=email_verified,Value=true \
  --temporary-password "${TEMP_PASSWORD}" \
  --message-action SUPPRESS \
  --region ${DEPLOY_REGION}

echo "Test user created: ${EMAIL_ADDRESS}"

# ============================================
# VALIDATION
# ============================================
echo "Step 8: Validating deployment..."

STACK_STATUS=$(aws cloudformation describe-stacks \
  --stack-name FoodRetailAIDemo \
  --query 'Stacks[0].StackStatus' \
  --output text \
  --region ${DEPLOY_REGION})

if [ "$STACK_STATUS" == "CREATE_COMPLETE" ] || [ "$STACK_STATUS" == "UPDATE_COMPLETE" ]; then
    echo "Stack status: ${STACK_STATUS} - PASSED"
else
    echo "Stack status: ${STACK_STATUS} - FAILED"
    exit 1
fi

# Verify health endpoint
echo "Checking health endpoint..."
HEALTH_RESPONSE=$(curl -s -o /dev/null -w "%{http_code}" ${WEBSITE_URL}/api/health)

if [ "$HEALTH_RESPONSE" == "200" ]; then
    echo "Health check: PASSED (HTTP ${HEALTH_RESPONSE})"
else
    echo "Health check: WARNING (HTTP ${HEALTH_RESPONSE}) - CloudFront may still be propagating"
fi

# ============================================
# SUMMARY
# ============================================
echo ""
echo "============================================"
echo "Deployment completed successfully!"
echo "============================================"
echo "Website URL: ${WEBSITE_URL}"
echo "User Pool ID: ${USER_POOL_ID}"
echo "Client ID: ${USER_POOL_CLIENT_ID}"
echo "Test User: ${EMAIL_ADDRESS}"
echo "Temporary Password: ${TEMP_PASSWORD}"
echo ""
echo "IMPORTANT: This is a temporary password. You will be prompted to change it on first login."
echo ""
echo "NOTE: Amazon Bedrock model access must be enabled manually:"
echo "  - Claude Sonnet 4.5 (cross-region inference profile)"
echo "  - Stable Diffusion 3.5 Large (us-west-2)"
echo "  Navigate to: https://console.aws.amazon.com/bedrock/ -> Model access"
echo "============================================"
