import Anthropic from '@anthropic-ai/sdk'

const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY })

const SYSTEM_PROMPT = `You are a nutrition expert AI that estimates calorie content from food photos.
Analyze the food in the image and provide accurate calorie estimates.
Always respond with valid JSON in this exact format, no other text:
{
  "calories": <total_calories_as_integer>,
  "description": "<brief food description, max 60 chars>",
  "breakdown": [{"item": "<food item name>", "calories": <calories_as_integer>}],
  "confidence": "<low|medium|high>"
}
Be conservative with estimates when uncertain. Consider typical restaurant or home portion sizes.`

export const handler = async (event) => {
  console.log('[estimate-calories] Received request:', { method: event.httpMethod, hasBody: !!event.body })

  if (event.httpMethod !== 'POST') {
    console.log('[estimate-calories] Wrong method:', event.httpMethod)
    return { statusCode: 405, body: JSON.stringify({ error: 'Method not allowed' }) }
  }

  let body
  try {
    body = JSON.parse(event.body)
    console.log('[estimate-calories] Parsed body, has image:', !!body.image, 'mediaType:', body.mediaType)
  } catch (e) {
    console.error('[estimate-calories] JSON parse error:', e)
    return { statusCode: 400, body: JSON.stringify({ error: 'Invalid JSON body' }) }
  }

  const { image, mediaType, context } = body

  if (!image || !mediaType) {
    console.error('[estimate-calories] Missing image or mediaType')
    return { statusCode: 400, body: JSON.stringify({ error: 'image and mediaType are required' }) }
  }

  const validTypes = ['image/jpeg', 'image/png', 'image/gif', 'image/webp']
  if (!validTypes.includes(mediaType)) {
    console.error('[estimate-calories] Invalid media type:', mediaType)
    return { statusCode: 400, body: JSON.stringify({ error: 'Unsupported image type' }) }
  }

  console.log('[estimate-calories] Starting Anthropic API call...')
  try {
    const response = await anthropic.messages.create({
      model: 'claude-sonnet-4-6',
      max_tokens: 1024,
      system: [
        {
          type: 'text',
          text: SYSTEM_PROMPT,
          cache_control: { type: 'ephemeral' }
        }
      ],
      messages: [
        {
          role: 'user',
          content: [
            {
              type: 'image',
              source: { type: 'base64', media_type: mediaType, data: image }
            },
            {
              type: 'text',
              text: context
                ? `Estimate the calories in this food. Additional context: ${context}`
                : 'Estimate the calories in this food and provide a detailed breakdown.'
            }
          ]
        }
      ]
    })

    console.log('[estimate-calories] API response received:', response.content[0].text.substring(0, 50))
    const text = response.content[0].text
    const jsonMatch = text.match(/\{[\s\S]*\}/)
    if (!jsonMatch) throw new Error('AI response did not contain valid JSON')

    const result = JSON.parse(jsonMatch[0])
    console.log('[estimate-calories] Parsed result, calories:', result.calories)

    return {
      statusCode: 200,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(result)
    }
  } catch (err) {
    console.error('[estimate-calories] Error:', err.message, err.stack)
    return {
      statusCode: 500,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ error: 'Failed to estimate calories', detail: err.message })
    }
  }
}
