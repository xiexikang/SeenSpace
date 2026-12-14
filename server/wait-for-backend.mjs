import { spawn } from 'node:child_process'

const healthUrl = process.env.BACKEND_HEALTH_URL ?? 'http://127.0.0.1:8787/api/health'
const maxAttempts = 60

async function waitForBackend() {
  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    try {
      const response = await fetch(healthUrl, { signal: AbortSignal.timeout(1000) })
      if (response.ok) return
    } catch {
      // The backend is still starting.
    }
    await new Promise((resolve) => setTimeout(resolve, 500))
  }

  throw new Error(`Backend did not become ready at ${healthUrl}`)
}

try {
  await waitForBackend()
  const frontend = spawn('pnpm', ['dev'], {
    stdio: 'inherit',
    shell: process.platform === 'win32',
  })

  const stopFrontend = () => frontend.kill()
  process.on('SIGINT', stopFrontend)
  process.on('SIGTERM', stopFrontend)
  frontend.on('exit', (code, signal) => {
    process.exitCode = code ?? (signal ? 1 : 0)
  })
} catch (error) {
  console.error(error instanceof Error ? error.message : error)
  process.exitCode = 1
}
