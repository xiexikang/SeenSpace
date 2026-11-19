import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { extractAgentResponseText } from '../../features/agent-chat/agent-response'
import { AgentChatPage } from './agent-chat-page'

const getAgentRuntimeAccessMock = vi.fn()
const sendAgentRuntimeChatMock = vi.fn()
const sendAgentRuntimeApiMock = vi.fn()
const sendAgentRuntimeMcpMock = vi.fn()
let storedExamples: Array<Record<string, unknown>> = []

vi.mock('../../lib/api-client', () => ({
  apiGet: async () => storedExamples,
  apiPost: async (_path: string, body: Record<string, unknown>) => { storedExamples = [...storedExamples, body]; return body },
  apiPatch: async (_path: string, body: Record<string, unknown>) => { storedExamples = storedExamples.map((item) => item.id === body.id ? body : item); return body },
  apiDelete: async (path: string) => { storedExamples = storedExamples.filter((item) => item.id !== decodeURIComponent(path.split('/').pop() ?? '')) },
}))

vi.mock('../../components/shared/library-sidebar', () => ({
  LibrarySidebar: () => <aside data-testid="library-sidebar" />,
}))

vi.mock('../../features/auth/services/auth-service', () => ({
  getAgentRuntimeAccess: (...args: unknown[]) => getAgentRuntimeAccessMock(...args),
  sendAgentRuntimeChat: (...args: unknown[]) => sendAgentRuntimeChatMock(...args),
  sendAgentRuntimeApi: (...args: unknown[]) => sendAgentRuntimeApiMock(...args),
  sendAgentRuntimeMcp: (...args: unknown[]) => sendAgentRuntimeMcpMock(...args),
}))

describe('AgentChatPage', () => {
  beforeEach(() => {
    localStorage.clear()
    storedExamples = []
    sendAgentRuntimeApiMock.mockResolvedValue({ status_code: 200, data: { ok: true } })
    sendAgentRuntimeMcpMock.mockResolvedValue({ status_code: 200, data: { ok: true } })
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
      message: '请介绍你能为用户提供哪些帮助。',
      llmServer: 'deepseek-flash',
    })
  })

  it.each([
    ['knowledge', 'knowledgeServers', '知识库'],
    ['api', 'apiServers', 'API接口'],
    ['database', 'databaseServers', '数据库'],
    ['mcp', 'mcpServers', 'MCP服务'],
  ])('adds and runs a %s example', async (type, serversKey, label) => {
    getAgentRuntimeAccessMock.mockResolvedValue({ [type]: { [serversKey]: { service: { url: 'https://example.com' } } } })
    render(<MemoryRouter><AgentChatPage /></MemoryRouter>)
    const addButton = await screen.findByRole('button', { name: '添加示例' })
    expect(addButton.closest('aside')).toBeTruthy()
    fireEvent.click(addButton)
    const dialog = screen.getByRole('dialog', { name: '添加示例' })
    expect(within(dialog).getByRole('option', { name: label })).toBeTruthy()
    expect(within(dialog).getByPlaceholderText('请输入示例名称.')).toBeTruthy()
    fireEvent.change(screen.getByLabelText('示例名称'), { target: { value: '我的示例' } })
    fireEvent.change(screen.getByLabelText('请求体 JSON'), { target: { value: '{"query":"hello"}' } })
    fireEvent.click(screen.getByRole('button', { name: '保存示例' }))
    expect(await screen.findByText('示例已保存')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: new RegExp('我的示例 ·') }))
    await screen.findByText('HTTP 200')
    const mock = type === 'api' || type === 'knowledge' ? sendAgentRuntimeApiMock : sendAgentRuntimeMcpMock
    expect(mock).toHaveBeenCalledWith(expect.objectContaining({ resourceType: type, body: { query: 'hello' } }))
    expect(storedExamples[0]).toEqual(expect.objectContaining({ title: '我的示例' }))
  })

  it('saves an example when randomUUID is unavailable', async () => {
    vi.stubGlobal('crypto', {})
    try {
      getAgentRuntimeAccessMock.mockResolvedValue({ api: { apiServers: { service: { url: 'https://example.com' } } } })
      render(<MemoryRouter><AgentChatPage /></MemoryRouter>)
      fireEvent.click(await screen.findByRole('button', { name: '添加示例' }))
      fireEvent.change(screen.getByLabelText('示例名称'), { target: { value: '兼容示例' } })
      fireEvent.click(screen.getByRole('button', { name: '保存示例' }))
      expect(await screen.findByRole('button', { name: /兼容示例 ·/ })).toBeTruthy()
      expect(storedExamples[0]).toEqual(expect.objectContaining({ title: '兼容示例' }))
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it('migrates local examples and supports editing and deleting them', async () => {
    const example = { id: 'legacy-1', type: 'api', title: '旧示例', server: 'service', path: '', method: 'POST', body: '' }
    localStorage.setItem('seenspace-agent-resource-examples', JSON.stringify([example]))
    getAgentRuntimeAccessMock.mockResolvedValue({ api: { apiServers: { service: { url: 'https://example.com' } } } })
    render(<MemoryRouter><AgentChatPage /></MemoryRouter>)

    fireEvent.click(await screen.findByRole('button', { name: '编辑旧示例' }))
    expect(localStorage.getItem('seenspace-agent-resource-examples')).toBeNull()
    fireEvent.change(screen.getByLabelText('示例名称'), { target: { value: '更新示例' } })
    fireEvent.click(screen.getByRole('button', { name: '保存示例' }))
    fireEvent.click(await screen.findByRole('button', { name: '删除更新示例' }))
    await waitFor(() => expect(screen.queryByRole('button', { name: '删除更新示例' })).toBeNull())
    expect(storedExamples).toEqual([])
  })

  it('hides the add button when no resource is configured', async () => {
    render(
      <MemoryRouter>
        <AgentChatPage />
      </MemoryRouter>,
    )

    await screen.findByText('网关已就绪')
    expect(screen.queryByRole('button', { name: '添加示例' })).toBeNull()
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
