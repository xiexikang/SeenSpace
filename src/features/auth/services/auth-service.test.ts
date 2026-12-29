import { afterEach, describe, expect, it, vi } from 'vitest'
import { apiPost } from '../../../lib/api-client'
import { agentLogin, beginAgentLogin } from './auth-service'

vi.mock('../../../lib/api-client', () => ({
  apiGet: vi.fn(),
  apiPatch: vi.fn(),
  apiPost: vi.fn(),
  clearAuthToken: vi.fn(),
  setAuthToken: vi.fn(),
}))

afterEach(() => {
  vi.unstubAllGlobals()
  window.sessionStorage.clear()
  window.localStorage.clear()
  vi.clearAllMocks()
})

describe('agent SSO', () => {
  it('saves state before redirecting and shares an in-flight authorization request', async () => {
    const storage = window.sessionStorage
    const replace = vi.fn(() => {
      expect(storage.getItem('seenspace-agent-oauth-state')).toBe('state-1')
    })
    vi.stubGlobal('window', { sessionStorage: storage, location: { replace } })
    vi.mocked(apiPost).mockResolvedValue({ authorizeUrl: 'https://iam.example/authorize', state: 'state-1' })

    const first = beginAgentLogin()
    const second = beginAgentLogin()
    await Promise.all([first, second])

    expect(apiPost).toHaveBeenCalledExactlyOnceWith('/api/auth/agent/getAuthorizeUrl')
    expect(replace).toHaveBeenCalledExactlyOnceWith('https://iam.example/authorize')
  })

  it('allows retrying after authorization fails', async () => {
    const replace = vi.fn()
    vi.stubGlobal('window', { sessionStorage: window.sessionStorage, location: { replace } })
    vi.mocked(apiPost).mockRejectedValueOnce(new Error('IAM unavailable'))
    await expect(beginAgentLogin()).rejects.toThrow('IAM unavailable')
    vi.mocked(apiPost).mockResolvedValueOnce({ authorizeUrl: 'https://iam.example/authorize', state: 'retry-state' })

    await beginAgentLogin()

    expect(apiPost).toHaveBeenCalledTimes(2)
    expect(replace).toHaveBeenCalledOnce()
  })

  it('shares the callback token exchange when effects run twice', async () => {
    vi.mocked(apiPost).mockResolvedValue({ token: 'local-token', user: { id: '7', username: 'agent-user', name: 'User' } })

    await Promise.all([agentLogin('one-time-code', 'state-1'), agentLogin('one-time-code', 'state-1')])

    expect(apiPost).toHaveBeenCalledExactlyOnceWith('/api/auth/agent/login', { code: 'one-time-code', state: 'state-1' })
  })
})
