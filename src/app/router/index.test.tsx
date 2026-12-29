import { StrictMode, type ReactNode } from 'react'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { agentLogin, beginAgentLogin } from '../../features/auth/services/auth-service'
import { AppRouter } from './index'

vi.mock('../../features/auth/services/auth-service', () => ({
  agentLogin: vi.fn(),
  beginAgentLogin: vi.fn(),
}))
vi.mock('../../pages/projects/project-list-page', () => ({ ProjectListPage: () => <div>项目页面</div> }))
vi.mock('../../pages/auth/login-page', () => ({ LoginPage: () => <div>本地登录页面</div> }))
vi.mock('../../pages/auth/agent-connection-page', () => ({ AgentConnectionPage: () => null }))
vi.mock('./protected-route', () => ({ ProtectedRoute: ({ children }: { children: ReactNode }) => children }))

afterEach(() => {
  cleanup()
  window.history.replaceState(null, '', '/')
  window.sessionStorage.clear()
  vi.resetAllMocks()
})

function renderEntry(url: string) {
  window.history.replaceState(null, '', url)
  return render(<StrictMode><MemoryRouter initialEntries={[url]}><AppRouter /></MemoryRouter></StrictMode>)
}

describe('workbench agent entry', () => {
  it('automatically starts SSO without showing the local login page', async () => {
    vi.mocked(beginAgentLogin).mockResolvedValue()

    renderEntry('/?iam_sso=1')

    await waitFor(() => expect(beginAgentLogin).toHaveBeenCalled())
    expect(screen.queryByText('本地登录页面')).toBeNull()
    expect(screen.getByText('正在统一登录')).toBeTruthy()
  })

  it('shows an error when automatic authorization fails', async () => {
    vi.mocked(beginAgentLogin).mockRejectedValue(new Error('IAM unavailable'))

    renderEntry('/?iam_sso=1')

    expect(await screen.findByText('统一登录暂不可用，请重新发起登录。')).toBeTruthy()
  })

  it('accepts a matching callback under StrictMode and enters the project page', async () => {
    window.sessionStorage.setItem('seenspace-agent-oauth-state', 'state-1')
    vi.mocked(agentLogin).mockResolvedValue({ id: '7', username: 'agent-user', name: 'User' })

    renderEntry('/?code=one-time-code&state=state-1')

    expect(await screen.findByText('项目页面')).toBeTruthy()
    expect(agentLogin).toHaveBeenCalledWith('one-time-code', 'state-1')
    expect(window.sessionStorage.getItem('seenspace-agent-oauth-state')).toBeNull()
  })

  it('rejects a callback with a different state', () => {
    window.sessionStorage.setItem('seenspace-agent-oauth-state', 'expected-state')

    renderEntry('/?code=one-time-code&state=wrong-state&iam_sso=1')

    expect(screen.getByText('统一登录校验失败，请重新发起登录。')).toBeTruthy()
    expect(agentLogin).not.toHaveBeenCalled()
    expect(beginAgentLogin).not.toHaveBeenCalled()
  })
})
