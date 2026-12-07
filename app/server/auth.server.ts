import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { dirname } from 'node:path'
import { promisify } from 'node:util'
import type { Connect, Plugin } from 'vite'

export type User = { email: string; passwordHash: string; plan: string }

const MIN_PASSWORD_LENGTH = 8
const DEFAULT_PLAN = 'free'
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const SESSION_COOKIE = 'session'
const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 7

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

async function verifyPassword(password: string, passwordHash: string): Promise<boolean> {
  const [salt, hash] = passwordHash.split(':')
  const expected = Buffer.from(hash, 'hex')
  const actual = (await scryptAsync(password, salt, 64)) as Buffer
  return timingSafeEqual(actual, expected)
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

async function loginUser(users: User[], email: unknown, password: unknown): Promise<User> {
  const user =
    typeof email === 'string'
      ? users.find((existingUser) => existingUser.email === email.trim().toLowerCase())
      : undefined
  if (
    !user ||
    typeof password !== 'string' ||
    !(await verifyPassword(password, user.passwordHash))
  ) {
    throw new AuthError(401, 'Wrong e-mail or password')
  }
  return user
}

async function readJsonBody(req: IncomingMessage): Promise<Record<string, unknown>> {
  const chunks: Buffer[] = []
  for await (const chunk of req) {
    chunks.push(chunk)
  }
  return JSON.parse(Buffer.concat(chunks).toString())
}

function getSessionToken(req: IncomingMessage): string {
  const cookies = req.headers.cookie?.split(';').map((cookie) => cookie.trim().split('=')) ?? []
  return cookies.find(([name]) => name === SESSION_COOKIE)?.[1] ?? ''
}

function sessionCookie(token: string, maxAgeSeconds: number): string {
  return `${SESSION_COOKIE}=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${maxAgeSeconds}`
}

function sendJson(res: ServerResponse, status: number, body: unknown) {
  res.statusCode = status
  res.setHeader('Content-Type', 'application/json')
  res.end(JSON.stringify(body))
}

function toPublicUser(user: User) {
  return { email: user.email, plan: user.plan }
}

export function authPlugin(usersFile: string): Plugin {
  const sessions = new Map<string, string>()

  const handler: Connect.NextHandleFunction = async (req, res, next) => {
    const url = new URL(req.url ?? '', 'http://localhost')
    const route = `${req.method} ${url.pathname}`
    try {
      if (route === 'POST /register') {
        const { email, password } = await readJsonBody(req)
        const users = loadUsers(usersFile)
        const user = await registerUser(users, email, password)
        saveUsers(usersFile, users)
        sendJson(res, 201, toPublicUser(user))
      } else if (route === 'POST /login') {
        const { email, password } = await readJsonBody(req)
        const user = await loginUser(loadUsers(usersFile), email, password)
        const token = randomBytes(32).toString('hex')
        sessions.set(token, user.email)
        res.setHeader('Set-Cookie', sessionCookie(token, SESSION_MAX_AGE_SECONDS))
        sendJson(res, 200, toPublicUser(user))
      } else if (route === 'POST /logout') {
        sessions.delete(getSessionToken(req))
        res.setHeader('Set-Cookie', sessionCookie('', 0))
        sendJson(res, 200, {})
      } else if (route === 'GET /me') {
        const email = sessions.get(getSessionToken(req))
        const user = loadUsers(usersFile).find((existingUser) => existingUser.email === email)
        if (!user) {
          throw new AuthError(401, 'Not logged in')
        }
        sendJson(res, 200, toPublicUser(user))
      } else {
        next()
      }
    } catch (error) {
      const isAuthError = error instanceof AuthError
      sendJson(res, isAuthError ? error.status : 400, {
        error: isAuthError ? error.message : 'Invalid request',
      })
    }
  }

  return {
    name: 'auth',
    configureServer: (server) => void server.middlewares.use('/api/auth', handler),
    configurePreviewServer: (server) => void server.middlewares.use('/api/auth', handler),
  }
}
