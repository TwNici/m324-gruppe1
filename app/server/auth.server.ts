import { randomBytes, scrypt } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import type { IncomingMessage } from 'node:http'
import { dirname } from 'node:path'
import { promisify } from 'node:util'
import type { Connect, Plugin } from 'vite'

export type User = { email: string; passwordHash: string; plan: string }

const MIN_PASSWORD_LENGTH = 8
const DEFAULT_PLAN = 'free'
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

const scryptAsync = promisify(scrypt)

class AuthError extends Error {
  status: number

  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16).toString('hex')
  const hash = (await scryptAsync(password, salt, 64)) as Buffer
  return `${salt}:${hash.toString('hex')}`
}

function loadUsers(usersFile: string): User[] {
  return existsSync(usersFile) ? JSON.parse(readFileSync(usersFile, 'utf8')) : []
}

function saveUsers(usersFile: string, users: User[]) {
  mkdirSync(dirname(usersFile), { recursive: true })
  writeFileSync(usersFile, JSON.stringify(users, null, 2))
}

export function updateUserPlan(usersFile: string, email: string, plan: string): boolean {
  const users = loadUsers(usersFile)
  const user = users.find((existingUser) => existingUser.email === email.trim().toLowerCase())
  if (!user) {
    return false
  }
  user.plan = plan
  saveUsers(usersFile, users)
  return true
}

async function registerUser(users: User[], email: unknown, password: unknown): Promise<User> {
  if (typeof email !== 'string' || !EMAIL_PATTERN.test(email.trim())) {
    throw new AuthError(400, 'Invalid e-mail')
  }
  if (typeof password !== 'string' || password.length < MIN_PASSWORD_LENGTH) {
    throw new AuthError(400, `Password must be at least ${MIN_PASSWORD_LENGTH} characters`)
  }
  const normalizedEmail = email.trim().toLowerCase()
  const passwordHash = await hashPassword(password)
  if (users.some((user) => user.email === normalizedEmail)) {
    throw new AuthError(409, 'Account already exists')
  }
  const user = { email: normalizedEmail, passwordHash, plan: DEFAULT_PLAN }
  users.push(user)
  return user
}

async function readJsonBody(req: IncomingMessage): Promise<Record<string, unknown>> {
  const chunks: Buffer[] = []
  for await (const chunk of req) {
    chunks.push(chunk)
  }
  return JSON.parse(Buffer.concat(chunks).toString())
}

export function authPlugin(usersFile: string): Plugin {
  const handler: Connect.NextHandleFunction = async (req, res, next) => {
    const url = new URL(req.url ?? '', 'http://localhost')
    if (url.pathname !== '/register' || req.method !== 'POST') {
      next()
      return
    }
    res.setHeader('Content-Type', 'application/json')
    try {
      const { email, password } = await readJsonBody(req)
      const users = loadUsers(usersFile)
      const user = await registerUser(users, email, password)
      saveUsers(usersFile, users)
      res.statusCode = 201
      res.end(JSON.stringify({ email: user.email, plan: user.plan }))
    } catch (error) {
      const isAuthError = error instanceof AuthError
      res.statusCode = isAuthError ? error.status : 400
      res.end(JSON.stringify({ error: isAuthError ? error.message : 'Invalid request' }))
    }
  }

  return {
    name: 'auth',
    configureServer: (server) => void server.middlewares.use('/api/auth', handler),
    configurePreviewServer: (server) => void server.middlewares.use('/api/auth', handler),
  }
}
