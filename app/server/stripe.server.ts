import { loadEnv, type Connect, type Plugin } from 'vite'

export type Plan = { name: string; priceId: string }

type StripeProduct = { name: string; default_price: { id: string; unit_amount: number } | null }

async function stripeRequest<T>(
  secretKey: string,
  path: string,
  body?: URLSearchParams,
): Promise<T> {
  const response = await fetch(`https://api.stripe.com/v1${path}`, {
    method: body ? 'POST' : 'GET',
    headers: { Authorization: `Bearer ${secretKey}` },
    body,
  })
  const data = (await response.json()) as T & { error?: { message: string } }
  if (!response.ok) {
    throw new Error(data.error?.message ?? 'Stripe error')
  }
  return data
}

async function listPlans(secretKey: string): Promise<Plan[]> {
  const products = await stripeRequest<{ data: StripeProduct[] }>(
    secretKey,
    '/products?active=true&expand[]=data.default_price',
  )
  return products.data
    .filter((product) => product.default_price?.unit_amount)
    .sort((a, b) => a.default_price!.unit_amount - b.default_price!.unit_amount)
    .map((product) => ({ name: product.name, priceId: product.default_price!.id }))
}

async function createCheckoutSession(
  secretKey: string,
  priceId: string,
  origin: string,
): Promise<string> {
  const session = await stripeRequest<{ url: string }>(
    secretKey,
    '/checkout/sessions',
    new URLSearchParams({
      mode: 'subscription',
      'line_items[0][price]': priceId,
      'line_items[0][quantity]': '1',
      success_url: `${origin}/?payment=success`,
      cancel_url: `${origin}/`,
    }),
  )
  return session.url
}

export function stripePlugin(envDir: string): Plugin {
  let secretKey = ''

  const handler: Connect.NextHandleFunction = async (req, res, next) => {
    const url = new URL(req.url ?? '', 'http://localhost')
    try {
      if (url.pathname === '/plans') {
        res.setHeader('Content-Type', 'application/json')
        res.end(JSON.stringify(await listPlans(secretKey)))
      } else if (url.pathname === '/checkout') {
        const priceId = url.searchParams.get('price') ?? ''
        const checkoutUrl = await createCheckoutSession(
          secretKey,
          priceId,
          `http://${req.headers.host}`,
        )
        res.writeHead(303, { Location: checkoutUrl }).end()
      } else {
        next()
      }
    } catch (error) {
      res.statusCode = 400
      res.end(error instanceof Error ? error.message : 'Stripe request failed')
    }
  }

  return {
    name: 'stripe',
    configResolved: (config) => {
      secretKey = loadEnv(config.mode, envDir, 'STRIPE_').STRIPE_SECRET_KEY
    },
    configureServer: (server) => void server.middlewares.use('/api/stripe', handler),
    configurePreviewServer: (server) => void server.middlewares.use('/api/stripe', handler),
  }
}
