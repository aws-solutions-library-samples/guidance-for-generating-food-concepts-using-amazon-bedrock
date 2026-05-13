#!/usr/bin/env node
import 'source-map-support/register'
import * as cdk from 'aws-cdk-lib'
import { FoodRetailStack } from '../lib/food-retail-stack'
import { WafStack } from '../lib/waf-stack'

const app = new cdk.App()

const account = process.env.CDK_DEFAULT_ACCOUNT
const region = process.env.CDK_DEFAULT_REGION || 'us-west-2'

// WAF for CloudFront must be in us-east-1
const wafStack = new WafStack(app, 'FoodRetailAIDemo-Waf', {
  env: { account, region: 'us-east-1' },
})
cdk.Tags.of(wafStack).add('SolutionId', 'SO7292')

const stack = new FoodRetailStack(app, 'FoodRetailAIDemo', {
  env: { account, region },
  webAclArn: wafStack.webAclArn,
})
cdk.Tags.of(stack).add('SolutionId', 'SO7292')

stack.addDependency(wafStack)
