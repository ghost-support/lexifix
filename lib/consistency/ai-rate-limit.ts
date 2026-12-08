import 'server-only'
import { Ratelimit } from '@upstash/ratelimit'
import { Redis } from '@upstash/redis'

const AI_REQUESTS_PER_MINUTE = 40
let rateLimiter: Ratelimit | undefined

function getRateLimiter() {
  if (rateLimiter) return rateLimiter

  const url = process.env.KV_REST_API_URL
  const token = process.env.KV_REST_API_TOKEN
  if (!url || !token) throw new Error('The shared AI request limiter is not configured.')

  rateLimiter = new Ratelimit({
    redis: new Redis({ url, token }),
    limiter: Ratelimit.slidingWindow(AI_REQUESTS_PER_MINUTE, '1 m'),
    prefix: 'lexifix:ai-review',
    analytics: false,
  })

  return rateLimiter
}

export async function checkAiReviewRateLimit() {
  const { success, reset } = await getRateLimiter().limit('global')
  return {
    allowed: success,
    retryAfterSeconds: success ? 0 : Math.max(1, Math.ceil((reset - Date.now()) / 1000)),
  }
}
