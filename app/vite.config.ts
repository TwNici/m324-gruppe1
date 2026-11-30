import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { stripePlugin } from './server/stripe.server.ts'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), stripePlugin('..')],
})
