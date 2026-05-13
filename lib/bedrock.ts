import { BedrockRuntimeClient, InvokeModelCommand, ApplyGuardrailCommand } from '@aws-sdk/client-bedrock-runtime'

const client = new BedrockRuntimeClient({ region: process.env.AWS_BEDROCK_REGION || process.env.AWS_REGION || 'us-west-2' })

// Model configuration — override via environment variables for easy model management
const CLAUDE_MODEL_ID = process.env.BEDROCK_CLAUDE_MODEL_ID || 'us.anthropic.claude-sonnet-4-20250514-v1:0'
const IMAGE_MODEL_ID = process.env.BEDROCK_IMAGE_MODEL_ID || 'stability.sd3-5-large-v1:0'

// Guardrail configuration
const guardrailId = process.env.BEDROCK_GUARDRAIL_ID
const guardrailVersion = process.env.BEDROCK_GUARDRAIL_VERSION

async function checkGuardrail(text: string, source: 'INPUT' | 'OUTPUT'): Promise<{ blocked: boolean, output: string }> {
  if (!guardrailId || !guardrailVersion) return { blocked: false, output: text }
  
  try {
    const command = new ApplyGuardrailCommand({
      guardrailIdentifier: guardrailId,
      guardrailVersion: guardrailVersion,
      source,
      content: [{ text: { text } }],
    })
    const result = await client.send(command)
    
    if (result.action === 'GUARDRAIL_INTERVENED') {
      const blockedMsg = source === 'INPUT' ? 'Input blocked by guardrail.' : 'Output blocked by guardrail.'
      return { blocked: true, output: blockedMsg }
    }
    return { blocked: false, output: text }
  } catch (error) {
    console.error('Guardrail check error:', error)
    // Fail open — if guardrail check fails, allow the request
    return { blocked: false, output: text }
  }
}

async function invokeClaude(prompt: string, applyGuardrail = false) {
  // Only check guardrail on user-facing inputs to avoid latency
  if (applyGuardrail) {
    const inputCheck = await checkGuardrail(prompt, 'INPUT')
    if (inputCheck.blocked) {
      throw new Error(inputCheck.output)
    }
  }

  const command = new InvokeModelCommand({
    modelId: CLAUDE_MODEL_ID,
    body: JSON.stringify({
      anthropic_version: 'bedrock-2023-05-31',
      max_tokens: 4096,
      messages: [{ role: 'user', content: prompt }],
    }),
  })

  const response = await client.send(command)
  const result = JSON.parse(new TextDecoder().decode(response.body))
  
  if (result.stop_reason === 'guardrail_intervened' || result.amazon_bedrock_guardrailAction === 'BLOCKED') {
    throw new Error('Output blocked by guardrail.')
  }
  
  const outputText = result.content[0].text

  return outputText
}

export async function generateConcepts(category: string, positioning: string) {
  const prompt = `You are a food retail product development expert. Generate 4 innovative private-label product concepts for the "${category}" category${positioning ? ` with positioning: ${positioning}` : ''}.

For each concept, provide:
- name: A catchy product name
- category: "${category}"
- description: 2-3 sentence description
- rationale: Why this concept aligns with market trends
- targetConsumer: Who this is for
- flavorProfile: Key flavors and taste notes
- nutritionalPositioning: Health/nutrition angle
- priceTier: budget/mid-tier/premium

Return ONLY valid JSON array format with these exact fields.`

  const response = await invokeClaude(prompt, true) // guardrail: user input
  const jsonMatch = response.match(/\[[\s\S]*\]/)
  const concepts = jsonMatch ? JSON.parse(jsonMatch[0]) : []
  
  // Ensure category is set on all concepts
  return concepts.map(c => ({ ...c, category: category }))
}

export async function generateRecipeAndBOM(concept: any, batchSize: number) {
  const prompt = `Create a manufacturing recipe and Bill of Materials for: ${concept.name}
Description: ${concept.description}
Flavor: ${concept.flavorProfile}
Batch size: ${batchSize} units

Return JSON with:
{
  "recipe": {
    "text": "Step-by-step preparation instructions",
    "allergens": "List of allergens"
  },
  "bom": [
    {
      "name": "ingredient name",
      "quantityPerBatch": number,
      "unit": "kg/L/g",
      "percentWeight": number,
      "costPerUnit": number,
      "totalCost": number
    }
  ]
}

Make it realistic and detailed.`

  const response = await invokeClaude(prompt)
  const jsonMatch = response.match(/\{[\s\S]*\}/)
  return jsonMatch ? JSON.parse(jsonMatch[0]) : { recipe: {}, bom: [] }
}

export async function generatePersonas(concept: any) {
  const prompt = `Generate 3 diverse target personas for this food product:

Product: ${concept.name}
Description: ${concept.description}
Category: ${concept.category || 'food product'}
Positioning: ${concept.nutritionalPositioning}
Price Tier: ${concept.priceTier}

Create 3 distinct personas with different ages, lifestyles, and motivations. Return JSON:
[
  {
    "name": "Persona name (e.g., Health-Conscious Parent)",
    "age": number (between 8-70),
    "description": "Brief description of lifestyle and shopping behavior",
    "icon": "Single emoji representing this persona",
    "preferences": "What they look for in packaging",
    "shoppingBehavior": "How they make purchase decisions"
  }
]

Make personas diverse in age, gender, and lifestyle. Include at least one child/teen, one parent/middle-aged, and one senior/retiree if appropriate for the product.`

  const response = await invokeClaude(prompt)
  const jsonMatch = response.match(/\[[\s\S]*\]/)
  return jsonMatch ? JSON.parse(jsonMatch[0]) : []
}

export async function generatePackaging(sessionId: string, concept: any, persona?: any) {
  // Extract product details upfront
  const productName = concept.name || 'Product'
  const productType = concept.category || concept.description?.split(' ')[0] || 'food product'
  const flavorProfile = concept.flavorProfile || ''
  const personaAge = persona ? persona.age : ''
  const personaName = persona ? persona.name : ''

  const getContainerType = (category: string): string => {
    const cat = category.toLowerCase()
    if (cat.includes('granola') || cat.includes('cereal')) return 'cardboard box'
    if (cat.includes('snack bar') || cat.includes('protein bar') || cat.includes('bar')) return 'wrapper or small box'
    if (cat.includes('ready meal') || cat.includes('meal')) return 'rectangular tray with film lid'
    if (cat.includes('chips') || cat.includes('crisps')) return 'bag or pouch'
    if (cat.includes('yogurt') || cat.includes('dairy')) return 'cup or pot'
    if (cat.includes('beverage') || cat.includes('drink') || cat.includes('juice')) return 'bottle or carton'
    if (cat.includes('pasta') || cat.includes('rice')) return 'bag or box'
    if (cat.includes('sauce') || cat.includes('condiment')) return 'jar or bottle'
    if (cat.includes('frozen')) return 'box with window'
    if (cat.includes('cookie') || cat.includes('biscuit')) return 'tray with wrapper'
    return 'box or package'
  }
  const containerType = getContainerType(productType)

  // ── ROUND 1: Market analysis + all 3 images IN PARALLEL ──
  const marketAnalysisPrompt = `You are a retail market analyst. Analyze the competitive landscape for this product:
Product: ${concept.name}
Category: ${concept.category || 'food product'}
Positioning: ${concept.nutritionalPositioning}
Price Tier: ${concept.priceTier}
Target Consumer: ${concept.targetConsumer}
${persona ? `Target Persona: ${persona.name} (Age: ${persona.age}) - ${persona.description}` : ''}
Return JSON with "competitors" array and "designRecommendations" object with colorPalette, typography, differentiationStrategy, marketGaps.`

  const imagePrompts = [
    `${productType} in ${containerType}: "${productName}". ${flavorProfile}. For ${personaName}, ${personaAge}yo. Modern supermarket style, appealing colors. Front view, realistic product photo, shelf-ready.`,
    `${productType} ${containerType}: "${productName}". ${concept.nutritionalPositioning}. ${concept.priceTier} tier. Target ${personaName}. Vibrant colors. Professional photo, front view, appetizing.`,
    `Premium ${productType} in ${containerType}: "${productName}". ${flavorProfile}. Minimalist design, clean typography, natural earth tones. Studio lighting, white background, elegant packaging.`
  ]

  const generateImage = async (prompt: string) => {
    const command = new InvokeModelCommand({
      modelId: IMAGE_MODEL_ID,
      body: JSON.stringify({
        prompt,
        mode: 'text-to-image',
        aspect_ratio: '1:1',
        output_format: 'png',
        seed: Math.floor(Math.random() * 4294967294),
        negative_prompt: 'blurry, low quality, distorted text, watermark, logo overlay, bad anatomy',
      }),
    })
    const response = await client.send(command)
    const result = JSON.parse(new TextDecoder().decode(response.body))
    return `data:image/png;base64,${result.images[0]}`
  }

  // Fire all 4 calls at once
  const [marketAnalysisRaw, ...imageResults] = await Promise.allSettled([
    invokeClaude(marketAnalysisPrompt),
    ...imagePrompts.map(p => generateImage(p)),
  ])

  let analysisData: any = null
  if (marketAnalysisRaw.status === 'fulfilled') {
    try {
      const jsonMatch = marketAnalysisRaw.value.match(/\{[\s\S]*\}/)
      analysisData = jsonMatch ? JSON.parse(jsonMatch[0]) : null
    } catch { analysisData = null }
  }
  const designInsights = analysisData?.designRecommendations || {}

  // ── ROUND 2: All marketing copy + rationale calls IN PARALLEL ──
  const copyRationalePromises = imageResults.map((imgResult, i) => {
    const imageUrl = imgResult.status === 'fulfilled'
      ? imgResult.value
      : `https://via.placeholder.com/400x500/0070f3/ffffff?text=${encodeURIComponent(concept.name)}+${i + 1}`

    const copyPrompt = `Write a compelling 2-sentence marketing description for "${concept.name}". Focus on: ${concept.targetConsumer}, ${concept.flavorProfile}, ${concept.nutritionalPositioning}. ${persona ? `Appeal to ${persona.name} (${persona.age}yo).` : ''} Keep it concise.`
    const rationalePrompt = `In 1-2 sentences, explain how packaging for "${concept.name}" differentiates in the ${concept.category || 'food'} category${persona ? ` for ${persona.name}` : ''}, considering: ${designInsights.differentiationStrategy || 'market positioning'}`

    return Promise.allSettled([
      invokeClaude(copyPrompt),
      invokeClaude(rationalePrompt),
    ]).then(([copyRes, ratRes]) => ({
      url: imageUrl,
      marketingCopy: copyRes.status === 'fulfilled' ? copyRes.value.trim() : `${concept.name} - ${concept.description}. Perfect for ${concept.targetConsumer}.`,
      designRationale: ratRes.status === 'fulfilled' ? ratRes.value.trim() : 'Designed to stand out on shelf with modern, appealing aesthetics.',
    }))
  })

  const images = await Promise.all(copyRationalePromises)

  return {
    images,
    marketAnalysis: analysisData,
    persona: persona
  }
}

export async function generateLabel(recipe: any, bom: any[], concept: any) {
  const ingredients = bom
    .sort((a, b) => b.percentWeight - a.percentWeight)
    .map(item => item.name)
    .join(', ')

  const labelPrompt = `Generate a nutrition facts panel for a food product with these ingredients (in order): ${ingredients}

Return JSON:
{
  "ingredients": "${ingredients}",
  "nutrition": {
    "Serving Size": "value",
    "Calories": "value",
    "Total Fat": "value",
    "Carbohydrates": "value",
    "Protein": "value",
    "Sodium": "value"
  },
  "allergens": "Contains: ...",
  "advisoryNotes": "Storage and handling notes"
}`

  const labelResponse = await invokeClaude(labelPrompt)
  const labelJsonMatch = labelResponse.match(/\{[\s\S]*\}/)
  const labelData = labelJsonMatch ? JSON.parse(labelJsonMatch[0]) : {}

  // Generate pricing recommendations based on market analysis
  const pricingPrompt = `Analyze market pricing for this product in the UK market:

Product: ${concept?.name || 'Product'}
Category: ${concept?.category || 'food product'}
Price Tier: ${concept?.priceTier || 'mid-tier'}
Nutritional Positioning: ${concept?.nutritionalPositioning || 'standard'}
Target Consumer: ${concept?.targetConsumer || 'general'}

Research similar products in the UK market and provide pricing recommendations in British pounds (£). Return JSON:
{
  "recommendedRetailPrice": "price range in £ (e.g., £3.99 - £4.99)",
  "competitorPricing": {
    "low": "lowest competitor price in £",
    "average": "average market price in £",
    "high": "highest competitor price in £"
  },
  "pricingStrategy": "brief explanation of recommended pricing",
  "pricePerUnit": "price per 100g or per serving in £",
  "valueProposition": "why this price point makes sense"
}`

  const pricingResponse = await invokeClaude(pricingPrompt)
  const pricingJsonMatch = pricingResponse.match(/\{[\s\S]*\}/)
  const pricingData = pricingJsonMatch ? JSON.parse(pricingJsonMatch[0]) : {}

  return {
    ...labelData,
    pricing: pricingData
  }
}

export async function refinePackaging(concept: any, persona: any, refinementPrompt: string) {
  const productName = concept.name || 'Product'
  const productType = concept.category || 'food product'
  const personaName = persona?.name || ''

  const getContainerType = (category: string): string => {
    const cat = category.toLowerCase()
    if (cat.includes('granola') || cat.includes('cereal')) return 'cardboard box'
    if (cat.includes('snack bar') || cat.includes('protein bar') || cat.includes('bar')) return 'wrapper or small box'
    if (cat.includes('ready meal') || cat.includes('meal')) return 'rectangular tray with film lid'
    if (cat.includes('chips') || cat.includes('crisps')) return 'bag or pouch'
    if (cat.includes('yogurt') || cat.includes('dairy')) return 'cup or pot'
    if (cat.includes('beverage') || cat.includes('drink') || cat.includes('juice')) return 'bottle or carton'
    if (cat.includes('pasta') || cat.includes('rice')) return 'bag or box'
    if (cat.includes('sauce') || cat.includes('condiment')) return 'jar or bottle'
    if (cat.includes('frozen')) return 'box with window'
    if (cat.includes('cookie') || cat.includes('biscuit')) return 'tray with wrapper'
    return 'box or package'
  }
  const containerType = getContainerType(productType)

  const prompts = [
    `${productType} in ${containerType}: "${productName}". ${refinementPrompt}. For ${personaName}. Modern supermarket style. Front view, realistic product photo, shelf-ready.`,
    `${productType} ${containerType}: "${productName}". ${refinementPrompt}. Target ${personaName}. Professional photo, front view, appetizing packaging design.`,
  ]

  const generateImage = async (prompt: string) => {
    const command = new InvokeModelCommand({
      modelId: IMAGE_MODEL_ID,
      body: JSON.stringify({
        prompt,
        mode: 'text-to-image',
        aspect_ratio: '1:1',
        output_format: 'png',
        seed: Math.floor(Math.random() * 4294967294),
        negative_prompt: 'blurry, low quality, distorted text, watermark, logo overlay, bad anatomy',
      }),
    })
    const response = await client.send(command)
    const result = JSON.parse(new TextDecoder().decode(response.body))
    return `data:image/png;base64,${result.images[0]}`
  }

  // Generate both images + both marketing copies IN PARALLEL
  const copyPrompt = `Write a 2-sentence marketing description for "${concept.name}" packaging. The design was refined with: "${refinementPrompt}". Keep it concise.`

  const [img1, img2, copy1, copy2] = await Promise.allSettled([
    generateImage(prompts[0]),
    generateImage(prompts[1]),
    invokeClaude(copyPrompt),
    invokeClaude(copyPrompt),
  ])

  return [
    {
      url: img1.status === 'fulfilled' ? img1.value : `https://via.placeholder.com/400x500/0070f3/ffffff?text=Refinement+1`,
      marketingCopy: copy1.status === 'fulfilled' ? copy1.value.trim() : `${concept.name} - refined packaging concept.`,
      designRationale: `Refined based on feedback: "${refinementPrompt}"`,
    },
    {
      url: img2.status === 'fulfilled' ? img2.value : `https://via.placeholder.com/400x500/0070f3/ffffff?text=Refinement+2`,
      marketingCopy: copy2.status === 'fulfilled' ? copy2.value.trim() : `${concept.name} - refined packaging concept.`,
      designRationale: `Refined based on: "${refinementPrompt}"`,
    },
  ]
}
