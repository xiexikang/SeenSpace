import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  AlertCircle,
  ArrowUpRight,
  BookOpen,
  Bot,
  Code2,
  Database,
  LoaderCircle,
  MessageSquare,
  Play,
  RefreshCw,
  Server,
  Trash2,
} from 'lucide-react'
import { LibrarySidebar } from '../../components/shared/library-sidebar'
import {
  getAgentRuntimeAccess,
  sendAgentRuntimeChat,
  type AgentRuntimeAccess,
} from '../../features/auth/services/auth-service'
import { extractAgentResponseText } from '../../features/agent-chat/agent-response'

type RuntimeState = 'loading' | 'ready' | 'error'
type DemoTurnStatus = 'running' | 'done' | 'error'
type LlmDemoId = 'capabilities' | 'summary' | 'ideas'

type LlmDemo = {
  id: LlmDemoId
  title: string
  description: string
  prompt: string
}

type DemoTurn = {
  demoId: LlmDemoId
  prompt: string
  server: string
  status: DemoTurnStatus
  content: string
  statusCode?: number
}

const llmDemos: LlmDemo[] = [
  {
    id: 'capabilities',
    title: '了解智能体能力',
    description: '让智能体介绍自己可以提供哪些帮助。',
    prompt: '请用三句话介绍你能为用户提供哪些能力。',
  },
  {
    id: 'summary',
    title: '整理一段内容',
    description: '演示如何把一段材料压缩为三个要点。',
    prompt:
      '请把下面的内容整理成三个清晰要点：SeenSpace 是一款以无限画布为核心的灵感整理工具，用户可以放入网页、图片、便签和标签，并通过连线与分组梳理创意关系。',
  },
  {
    id: 'ideas',
    title: '生成创意方向',
    description: '演示基于一个主题进行发散。',
    prompt: '为一个关于城市夜生活的内容企划提供五个不同的创意方向，每个方向用一句话说明。',
  },
]

const reservedDemos = [
  { title: '知识库检索', description: '等待补充检索请求与示例数据。', icon: BookOpen },
  { title: 'API接口调用', description: '等待补充接口路径与请求 JSON。', icon: Code2 },
  { title: '数据库查询', description: '等待补充查询语句与示例数据。', icon: Database },
  { title: 'MCP服务调用', description: '等待补充工具请求与参数。', icon: Server },
]

export function AgentChatPage() {
  const [runtime, setRuntime] = useState<AgentRuntimeAccess | null>(null)
  const [runtimeState, setRuntimeState] = useState<RuntimeState>('loading')
  const [runtimeError, setRuntimeError] = useState('')
  const [selectedLlmServer, setSelectedLlmServer] = useState('')
  const [activeDemoId, setActiveDemoId] = useState<LlmDemoId | null>(null)
  const [turn, setTurn] = useState<DemoTurn | null>(null)
  const [running, setRunning] = useState(false)

  const llmServers =
    runtime?.llm?.llmServers && typeof runtime.llm.llmServers === 'object'
      ? Object.keys(runtime.llm.llmServers)
      : []
  const hasLlmGateway = llmServers.length > 0 || Boolean(runtime?.llm?.url)
  const canRun = runtimeState === 'ready' && hasLlmGateway && !running

  useEffect(() => {
    void loadRuntime()
  }, [])

  async function loadRuntime() {
    setRuntimeState('loading')
    setRuntimeError('')
    try {
      const result = await getAgentRuntimeAccess()
      setRuntime(result)
      setSelectedLlmServer((current) => {
        const servers =
          result.llm?.llmServers && typeof result.llm.llmServers === 'object'
            ? Object.keys(result.llm.llmServers)
            : []
        return current && servers.includes(current) ? current : servers[0] ?? ''
      })
      setRuntimeState('ready')
    } catch (cause) {
      setRuntime(null)
      setRuntimeState('error')
      setRuntimeError(cause instanceof Error ? cause.message : '运行时配置获取失败。')
    }
  }

  async function runDemo(demo: LlmDemo) {
    if (!canRun) return

    setActiveDemoId(demo.id)
    setRunning(true)
    setTurn({
      demoId: demo.id,
      prompt: demo.prompt,
      server: selectedLlmServer || '自动选择',
      status: 'running',
      content: '',
    })

    try {
      const result = await sendAgentRuntimeChat({
        message: demo.prompt,
        llmServer: selectedLlmServer || undefined,
      })
      setTurn({
        demoId: demo.id,
        prompt: demo.prompt,
        server: selectedLlmServer || '自动选择',
        status: 'done',
        content: extractAgentResponseText(result.data),
        statusCode: result.status_code,
      })
    } catch (cause) {
      setTurn({
        demoId: demo.id,
        prompt: demo.prompt,
        server: selectedLlmServer || '自动选择',
        status: 'error',
        content: cause instanceof Error ? cause.message : '示例请求失败。',
      })
    } finally {
      setRunning(false)
    }
  }

  function clearDemo() {
    if (running) return
    setActiveDemoId(null)
    setTurn(null)
  }

  function retryDemo() {
    const demo = llmDemos.find((item) => item.id === turn?.demoId)
    if (demo) void runDemo(demo)
  }

  return (
    <div className="agent-chat-page flex h-dvh overflow-hidden bg-[var(--background)] text-[var(--text-primary)]">
      <LibrarySidebar />

      <main className="flex min-h-0 min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 border-b border-[var(--border)] bg-[color:color-mix(in_srgb,var(--background-elevated)_82%,transparent)] px-4 py-3 backdrop-blur-xl md:px-6">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <Bot className="h-4 w-4 text-[var(--accent)]" />
                <h1 className="text-lg font-semibold tracking-tight text-[var(--text-primary)]">
                  智能体示例
                </h1>
              </div>
              <p className="mt-1 text-xs text-[var(--text-secondary)]">
                选择示例，直接查看智能体返回结果。
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 lg:justify-end">
              <RuntimeStatus state={runtimeState} />
              <button
                type="button"
                onClick={() => void loadRuntime()}
                disabled={runtimeState === 'loading'}
                className="inline-flex h-10 items-center justify-center gap-2 rounded-full border border-[var(--border)] bg-[var(--panel)] px-4 text-sm font-medium text-[var(--text-primary)] hover:bg-[var(--panel-elevated)] disabled:cursor-not-allowed disabled:opacity-55"
              >
                {runtimeState === 'loading' ? (
                  <LoaderCircle className="h-4 w-4 animate-spin" />
                ) : (
                  <RefreshCw className="h-4 w-4" />
                )}
                刷新配置
              </button>
              <Link
                to="/agent-connection"
                className="inline-flex h-10 items-center justify-center gap-2 rounded-full border border-[var(--border)] bg-[var(--panel)] px-4 text-sm font-medium text-[var(--text-primary)] hover:bg-[var(--panel-elevated)]"
              >
                高级调试
                <ArrowUpRight className="h-4 w-4" />
              </Link>
            </div>
          </div>
        </header>

        <section className="min-h-0 flex-1 overflow-y-auto p-4 md:p-6 xl:overflow-hidden">
          <div className="grid min-h-full gap-4 xl:h-full xl:min-h-0 xl:grid-cols-[300px_minmax(0,1fr)]">
            <aside className="flex min-h-[420px] flex-col overflow-hidden rounded-[20px] border border-[var(--border)] bg-[var(--panel)] xl:min-h-0">
              <div className="flex items-center justify-between gap-3 border-b border-[var(--border)] px-5 py-4">
                <div>
                  <h2 className="text-sm font-semibold">示例</h2>
                  <p className="mt-1 text-[13px] text-[var(--text-secondary)]">单轮请求，不保留上下文</p>
                </div>
                <button
                  type="button"
                  onClick={clearDemo}
                  disabled={!turn || running}
                  aria-label="清空示例对话"
                  className="flex h-8 w-8 items-center justify-center rounded-full text-[var(--text-secondary)] hover:bg-[var(--panel-soft)] disabled:opacity-40"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>

              <div className="min-h-0 flex-1 overflow-y-auto p-3">
                {runtimeState === 'error' ? (
                  <div className="mb-3 rounded-[12px] bg-[var(--accent-soft)] px-3 py-2 text-[13px] leading-5 text-[var(--accent-strong)]">
                    {runtimeError}
                  </div>
                ) : null}

                <div className="space-y-2">
                  {llmDemos.map((demo) => {
                    const active = activeDemoId === demo.id
                    return (
                      <button
                        key={demo.id}
                        type="button"
                        onClick={() => void runDemo(demo)}
                        disabled={!canRun}
                        aria-pressed={active}
                        className={`w-full rounded-[14px] border px-4 py-3 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
                          active
                            ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                            : 'border-[var(--border)] bg-[var(--panel)] hover:bg-[var(--panel-soft)]'
                        }`}
                      >
                        <span className="flex items-center gap-2 text-sm font-medium">
                          {active && running ? (
                            <LoaderCircle className="h-4 w-4 animate-spin text-[var(--accent)]" />
                          ) : (
                            <Play className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                          )}
                          {demo.title}
                        </span>
                        <span className="mt-1 block text-[13px] leading-5 text-[var(--text-secondary)]">
                          {demo.description}
                        </span>
                      </button>
                    )
                  })}
                </div>

                <div className="mb-2 mt-5 px-1 text-[13px] font-medium text-[var(--text-secondary)]">
                  待补充
                </div>
                <div className="space-y-2">
                  {reservedDemos.map(({ title, description, icon: Icon }) => (
                    <div
                      key={title}
                      aria-disabled="true"
                      className="rounded-[14px] bg-[var(--panel-soft)] px-4 py-3 opacity-65"
                    >
                      <div className="flex items-center gap-2 text-sm font-medium">
                        <Icon className="h-4 w-4 text-[var(--text-muted)]" />
                        {title}
                      </div>
                      <p className="mt-1 text-[13px] leading-5 text-[var(--text-secondary)]">
                        {description}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            </aside>

            <section className="flex min-h-[620px] min-w-0 flex-col overflow-hidden rounded-[20px] border border-[var(--border)] bg-[var(--panel)] xl:min-h-0">
              <div className="flex flex-col gap-3 border-b border-[var(--border)] px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h2 className="text-sm font-semibold">示例对话</h2>
                  <p className="mt-1 text-[13px] text-[var(--text-secondary)]">
                    每次点击只发送当前示例。
                  </p>
                </div>
                <label className="flex items-center gap-2 text-[13px] text-[var(--text-secondary)]">
                  大模型服务
                  <select
                    value={selectedLlmServer}
                    onChange={(event) => setSelectedLlmServer(event.target.value)}
                    disabled={runtimeState !== 'ready' || running}
                    className="h-9 max-w-56 rounded-[10px] border border-[var(--border)] bg-[var(--panel)] px-2 text-[13px] text-[var(--text-primary)] disabled:opacity-55"
                  >
                    <option value="">自动选择</option>
                    {llmServers.map((server) => (
                      <option key={server} value={server}>
                        {server}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="min-h-0 flex-1 overflow-y-auto px-5 py-6 md:px-8">
                {!turn ? (
                  <div className="flex min-h-full flex-col items-center justify-center text-center">
                    <MessageSquare className="h-6 w-6 text-[var(--text-muted)]" />
                    <h3 className="mt-4 text-xl font-semibold">选择一个示例开始</h3>
                    <p className="mt-2 max-w-md text-sm leading-6 text-[var(--text-secondary)]">
                      点击左侧的大模型示例，页面会将预设问题发送到当前智能体网关并展示返回内容。
                    </p>
                    <div className="mt-10 grid w-full max-w-2xl gap-5 border-t border-[var(--border)] pt-6 text-left sm:grid-cols-3">
                      {[
                        ['选择示例', '从左侧选择一个大模型演示问题。'],
                        ['调用网关', '后端使用当前智能体配置发送请求。'],
                        ['查看结果', '返回内容会显示为一轮示例对话。'],
                      ].map(([title, description]) => (
                        <div key={title}>
                          <div className="text-[13px] font-medium text-[var(--text-primary)]">{title}</div>
                          <p className="mt-1 text-[13px] leading-5 text-[var(--text-secondary)]">
                            {description}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : (
                  <div className="mx-auto flex max-w-3xl flex-col gap-6">
                    <div className="ml-auto max-w-[85%] rounded-[16px] bg-[var(--panel-soft)] px-4 py-3">
                      <div className="mb-1 text-[13px] font-medium text-[var(--text-secondary)]">示例请求</div>
                      <p className="whitespace-pre-wrap text-sm leading-6">{turn.prompt}</p>
                    </div>

                    <div className="max-w-[92%]">
                      <div className="mb-2 flex items-center gap-2 text-[13px] font-medium text-[var(--text-secondary)]">
                        <Bot className="h-4 w-4" />
                        智能体
                        <span className="text-[var(--text-muted)]">· {turn.server}</span>
                      </div>
                      <div className="rounded-[16px] border border-[var(--border)] bg-[var(--panel)] px-4 py-3">
                        {turn.status === 'running' ? (
                          <div className="flex items-center gap-2 py-2 text-sm text-[var(--text-secondary)]">
                            <LoaderCircle className="h-4 w-4 animate-spin" />
                            正在调用网关
                          </div>
                        ) : turn.status === 'error' ? (
                          <div>
                            <div className="flex items-start gap-2 text-sm leading-6 text-[var(--accent-strong)]">
                              <AlertCircle className="mt-1 h-4 w-4 shrink-0" />
                              <span>{turn.content}</span>
                            </div>
                            <button
                              type="button"
                              onClick={retryDemo}
                              className="mt-3 rounded-full border border-[var(--border)] px-3 py-1.5 text-[13px] font-medium hover:bg-[var(--panel-soft)]"
                            >
                              重新运行
                            </button>
                          </div>
                        ) : (
                          <pre className="whitespace-pre-wrap break-words font-sans text-sm leading-7 text-[var(--text-primary)]">
                            {turn.content}
                          </pre>
                        )}
                      </div>
                      {turn.status === 'done' && turn.statusCode ? (
                        <div className="mt-2 text-right text-[13px] text-[var(--text-secondary)]">
                          HTTP {turn.statusCode}
                        </div>
                      ) : null}
                    </div>
                  </div>
                )}
              </div>

              <div className="border-t border-[var(--border)] px-5 py-3 text-center text-[13px] text-[var(--text-secondary)]">
                示例内容由 AI 生成，请仔细核对。
              </div>
            </section>
          </div>
        </section>
      </main>
    </div>
  )
}

function RuntimeStatus({ state }: { state: RuntimeState }) {
  const message =
    state === 'loading' ? '正在读取配置' : state === 'ready' ? '网关已就绪' : '配置不可用'

  return (
    <span className="mr-1 inline-flex h-8 items-center gap-2 rounded-full bg-[var(--panel-soft)] px-3 text-xs font-medium text-[var(--text-secondary)]">
      <span
        aria-hidden="true"
        className={`h-1.5 w-1.5 rounded-full ${
          state === 'ready'
            ? 'bg-[#247b50]'
            : state === 'error'
              ? 'bg-[var(--accent)]'
              : 'bg-[var(--text-muted)]'
        }`}
      />
      {message}
    </span>
  )
}
