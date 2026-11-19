import { useEffect, useState } from 'react'
import * as Dialog from '@radix-ui/react-dialog'
import { Pencil, Plus, Trash2 } from 'lucide-react'
import { randomId } from '../../shared/utils/random-id'
import { LightToast } from '../../components/shared/light-toast'
import {
  sendAgentRuntimeApi,
  sendAgentRuntimeMcp,
  type AgentRuntimeAccess,
  type AgentRuntimeChatResponse,
} from '../../features/auth/services/auth-service'

type ResourceType = 'knowledge' | 'api' | 'database' | 'mcp'
type Example = { id: string; type: ResourceType; title: string; server: string; path: string; method: string; body: string }

const labels: Record<ResourceType, string> = {
  knowledge: '知识库', api: 'API接口', database: '数据库', mcp: 'MCP服务',
}
const storageKey = 'seenspace-agent-resource-examples'
const inputClass = 'w-full rounded-[10px] border border-[var(--border)] bg-[var(--panel)] px-3 py-2 text-sm'

function availableResources(runtime: AgentRuntimeAccess | null): Record<ResourceType, string[]> {
  const usable = (servers: Record<string, unknown> | undefined) => Object.entries(servers ?? {})
    .filter(([, server]) => typeof server === 'object' && server !== null && 'url' in server && typeof server.url === 'string' && Boolean(server.url))
    .map(([name]) => name)
  return {
    knowledge: usable(runtime?.knowledge?.knowledgeServers),
    api: usable(runtime?.api?.apiServers),
    database: usable(runtime?.database?.databaseServers),
    mcp: usable(runtime?.mcp?.mcpServers),
  }
}

export function ResourceExamples({ runtime, runtimeState, running, onRun }: {
  runtime: AgentRuntimeAccess | null
  runtimeState: 'loading' | 'ready' | 'error'
  running: boolean
  onRun: (demo: Example, request: () => Promise<AgentRuntimeChatResponse>) => Promise<void>
}) {
  const [examples, setExamples] = useState<Example[]>(() => {
    try { return JSON.parse(localStorage.getItem(storageKey) || '[]') } catch { return [] }
  })
  const [open, setOpen] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [type, setType] = useState<ResourceType>('knowledge')
  const [server, setServer] = useState('')
  const [title, setTitle] = useState('')
  const [path, setPath] = useState('')
  const [method, setMethod] = useState('POST')
  const [body, setBody] = useState('')
  const [error, setError] = useState('')
  const [savedCount, setSavedCount] = useState(0)
  const [showSaved, setShowSaved] = useState(false)
  const resources = availableResources(runtime)
  const types = (Object.keys(labels) as ResourceType[]).filter((item) => resources[item].length > 0)

  useEffect(() => {
    if (!savedCount) return
    const timeoutId = window.setTimeout(() => setShowSaved(false), 2200)
    return () => window.clearTimeout(timeoutId)
  }, [savedCount])

  function save() {
    if (!title.trim() || !resources[type].includes(server)) { setError('请填写示例名称并选择资源。'); return }
    if (body.trim()) {
      try {
        const parsed: unknown = JSON.parse(body)
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error()
      } catch { setError('请求体必须是 JSON 对象。'); return }
    }
    const example = { id: editingId ?? randomId(), type, title: title.trim(), server, path: path.trim(), method, body: body.trim() }
    const next = editingId ? examples.map((item) => item.id === editingId ? example : item) : [...examples, example]
    localStorage.setItem(storageKey, JSON.stringify(next))
    setExamples(next)
    setShowSaved(true)
    setSavedCount((count) => count + 1)
    setOpen(false)
    setTitle(''); setPath(''); setBody(''); setError('')
  }

  function run(example: Example) {
    const requestBody: Record<string, unknown> | undefined = example.body ? JSON.parse(example.body) : undefined
    void onRun(example, () => example.type === 'api' || example.type === 'knowledge'
      ? sendAgentRuntimeApi({ apiServer: example.server, resourceType: example.type, path: example.path, method: example.method, body: requestBody })
      : sendAgentRuntimeMcp({ mcpServer: example.server, resourceType: example.type, body: requestBody }))
  }

  return (
    <div className="mt-5">
      <LightToast message={showSaved ? '示例已保存' : null} />
      <div className="flex items-center justify-between gap-3">
        <span className="text-sm font-medium">资源示例</span>
        {runtimeState === 'ready' && types.length > 0 && <button type="button" className="inline-flex items-center gap-1 rounded-full border border-[var(--border)] px-3 py-1.5 text-sm hover:bg-[var(--panel-soft)]" onClick={() => { setEditingId(null); setTitle(''); setPath(''); setBody(''); setMethod('POST'); setType(types[0]); setServer(resources[types[0]][0]); setError(''); setOpen(true) }}><Plus className="h-4 w-4" />添加示例</button>}
      </div>
      {examples.length > 0 && <div className="mt-3 flex flex-col gap-2">{examples.map((example) => {
        const available = runtimeState === 'ready' && resources[example.type].includes(example.server)
        return <div key={example.id} className="flex items-center rounded-[10px] border border-[var(--border)]">
          <button type="button" disabled={!available || running} onClick={() => run(example)} className="px-3 py-2 text-left text-sm disabled:opacity-50" title={available ? example.server : '资源不可用，请重新添加示例'}>{example.title} · {labels[example.type]}{runtimeState === 'ready' && !available ? '（资源不可用）' : ''}</button>
          {types.length > 0 && <button type="button" aria-label={`编辑${example.title}`} className="px-2 text-[var(--text-secondary)]" onClick={() => { const nextType = resources[example.type].length ? example.type : types[0]; setEditingId(example.id); setType(nextType); setServer(resources[nextType].includes(example.server) ? example.server : resources[nextType][0]); setTitle(example.title); setPath(example.path); setMethod(example.method); setBody(example.body); setError(''); setOpen(true) }}><Pencil className="h-4 w-4" /></button>}
          <button type="button" aria-label={`删除${example.title}`} className="px-2 text-[var(--text-secondary)]" onClick={() => { const next = examples.filter((item) => item.id !== example.id); localStorage.setItem(storageKey, JSON.stringify(next)); setExamples(next) }}><Trash2 className="h-4 w-4" /></button>
        </div>
      })}</div>}
      <Dialog.Root open={open} onOpenChange={setOpen}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-50 bg-black/50" />
          <Dialog.Content aria-describedby={undefined} className="fixed left-1/2 top-1/2 z-50 grid max-h-[85vh] w-[calc(100%-2rem)] max-w-lg -translate-x-1/2 -translate-y-1/2 gap-3 overflow-y-auto rounded-[20px] border border-[var(--border)] bg-[var(--panel)] p-5 shadow-xl">
            <Dialog.Title className="text-base font-semibold">{editingId ? '编辑示例' : '添加示例'}</Dialog.Title>
        <label className="grid gap-1 text-sm">类型<select className={inputClass} value={type} onChange={(event) => { const next = event.target.value as ResourceType; setType(next); setServer(resources[next][0]) }}>{types.map((item) => <option key={item} value={item}>{labels[item]}</option>)}</select></label>
        <label className="grid gap-1 text-sm">资源<select className={inputClass} value={server} onChange={(event) => setServer(event.target.value)}>{resources[type].map((item) => <option key={item}>{item}</option>)}</select></label>
        <label className="grid gap-1 text-sm">示例名称<input className={`${inputClass} placeholder:text-[var(--text-muted)]`} placeholder="请输入示例名称." value={title} onChange={(event) => setTitle(event.target.value)} /></label>
        {(type === 'api' || type === 'knowledge') && <><label className="grid gap-1 text-sm">请求路径<input className={inputClass} value={path} onChange={(event) => setPath(event.target.value)} placeholder="留空使用资源默认地址" /></label><label className="grid gap-1 text-sm">请求方法<select className={inputClass} value={method} onChange={(event) => setMethod(event.target.value)}><option>POST</option><option>GET</option><option>PUT</option><option>PATCH</option><option>DELETE</option></select></label></>}
        <label className="grid gap-1 text-sm">请求体 JSON<textarea className={`${inputClass} min-h-24 font-mono`} value={body} onChange={(event) => setBody(event.target.value)} placeholder='例如 {"query": "示例问题"}' /></label>
        {error && <p role="alert" className="text-sm text-[var(--accent-strong)]">{error}</p>}
        <div className="flex justify-end gap-2"><button type="button" className="rounded-full border border-[var(--border)] px-4 py-2 text-sm text-[var(--text-primary)] hover:bg-[var(--panel-soft)]" onClick={() => setOpen(false)}>取消</button><button type="button" className="rounded-full bg-[var(--accent)] px-4 py-2 text-sm font-semibold text-white hover:bg-[var(--accent-strong)]" onClick={save}>保存示例</button></div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </div>
  )
}
