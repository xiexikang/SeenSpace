import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { extractAgentResponseText } from '../../features/agent-chat/agent-response'
import { AgentChatPage } from './agent-chat-page'

const getAgentRuntimeAccessMock = vi.fn()
const sendAgentRuntimeChatMock = vi.fn()

vi.mock('../../components/shared/library-sidebar', () => ({
  LibrarySidebar: () => <aside data-testid="library-sidebar" />,
}))

vi.mock('../../features/auth/services/auth-service', () => ({
  getAgentRuntimeAccess: (...args: unknown[]) => getAgentRuntimeAccessMock(...args),
  sendAgentRuntimeChat: (...args: unknown[]) => sendAgentRuntimeChatMock(...args),
}))

describe('AgentChatPage', () => {
  beforeEach(() => {
    getAgentRuntimeAccessMock.mockResolvedValue({
      llm: {
        llmServers: {
          'deepseek-flash': { url: 'https://gateway.example/llm' },
        },
      },
    })
    sendAgentRuntimeChatMock.mockResolvedValue({
      status_code: 200,
      data: {
        choices: [{ message: { content: '我可以帮助整理、总结和发散创意。' } }],
      },
    })
  })

  afterEach(() => {
    cleanup()
    vi.clearAllMocks()
  })

  it('runs a preset LLM example and renders the gateway response', async () => {
    render(
      <MemoryRouter>
        <AgentChatPage />
      </MemoryRouter>,
    )

    await screen.findByText('网关已就绪')
    fireEvent.click(screen.getByRole('button', { name: /了解智能体能力/ }))

    expect(await screen.findByText('我可以帮助整理、总结和发散创意。')).toBeTruthy()
    expect(screen.getByText('HTTP 200')).toBeTruthy()
    expect(sendAgentRuntimeChatMock).toHaveBeenCalledWith({
      message: '请用三句话介绍你能为用户提供哪些能力。',
      llmServer: 'deepseek-flash',
    })
  })

  it('keeps unfinished integrations visibly reserved', async () => {
    render(
      <MemoryRouter>
        <AgentChatPage />
      </MemoryRouter>,
    )

    await screen.findByText('网关已就绪')
    expect(screen.getByText('等待补充接口路径与请求 JSON。')).toBeTruthy()
    expect(screen.getByText('等待补充工具请求与参数。')).toBeTruthy()
    await waitFor(() => expect(getAgentRuntimeAccessMock).toHaveBeenCalledTimes(1))
  })
})

describe('extractAgentResponseText', () => {
  it('extracts chat completion text', () => {
    expect(
      extractAgentResponseText({
        choices: [{ message: { content: '返回内容' } }],
      }),
    ).toBe('返回内容')
  })

  it('falls back to formatted JSON for unknown response shapes', () => {
    expect(extractAgentResponseText({ ok: true })).toBe('{\n  "ok": true\n}')
  })
})
