function textFromContent(value: unknown): string | null {
  if (typeof value === 'string') return value.trim() || null
  if (Array.isArray(value)) {
    const parts = value.map(textFromContent).filter((part): part is string => Boolean(part))
    return parts.length ? parts.join('\n') : null
  }
  if (!value || typeof value !== 'object') return null

  const record = value as Record<string, unknown>
  return (
    textFromContent(record.text) ??
    textFromContent(record.content) ??
    textFromContent(record.output_text) ??
    null
  )
}

export function extractAgentResponseText(data: unknown): string {
  if (typeof data === 'string') return data
  if (!data || typeof data !== 'object') return String(data ?? '')

  const record = data as Record<string, unknown>
  const choices = Array.isArray(record.choices) ? record.choices : []
  const firstChoice = choices[0]

  if (firstChoice && typeof firstChoice === 'object') {
    const choice = firstChoice as Record<string, unknown>
    const message = choice.message
    const messageText =
      message && typeof message === 'object'
        ? textFromContent((message as Record<string, unknown>).content)
        : null
    const choiceText = messageText ?? textFromContent(choice.text)
    if (choiceText) return choiceText
  }

  const directText =
    textFromContent(record.output_text) ??
    textFromContent(record.response) ??
    textFromContent(record.content)
  if (directText) return directText

  return JSON.stringify(data, null, 2)
}
