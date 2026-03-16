#!/usr/bin/env node
import 'source-map-support/register'
import * as cdk from 'aws-cdk-lib'
import { FoodRetailStack } from '../lib/food-retail-stack'

const app = new cdk.App()
const stack = new FoodRetailStack(app, 'FoodRetailAIDemo', {
  env: {
    account: process.env.CDK_DEFAULT_ACCOUNT,
    region: process.env.CDK_DEFAULT_REGION || 'us-west-2',
  },
})
cdk.Tags.of(stack).add('SolutionId', 'SO7292')
