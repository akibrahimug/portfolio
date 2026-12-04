import type { POST as DemoPOST } from '@/app/api/demo/route'

export type ToolCall = { tool: string; input: unknown; output?: unknown }
export type DemoRun = {
  text: string
  tools: ToolCall[]
  /** 'live' when a model answered; 'offline' when the route fell back to the keyword router. */
  source?: string
  provider?: string
  model?: string
  /** Set when the model stopped after its tool call and the finisher wrote the sentence. */
  finishedBy?: string
  ms: number
}

/** Calls the real route handler with one question and reads its UI message stream (SSE). */
export async function askDemo(POST: typeof DemoPOST, question: string): Promise<DemoRun> {
  const t0 = Date.now()
  const req = new Request('http://localhost/api/demo', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-forwarded-for': 'eval' },
    body: JSON.stringify({ messages: [{ id: 'q1', role: 'user', parts: [{ type: 'text', text: question }] }] }),
  })
  const res = await POST(req)
  const body = await res.text()

  const run: DemoRun = { text: '', tools: [], ms: 0 }
  const byId = new Map<string, ToolCall>()
  for (const line of body.split('\n')) {
    if (!line.startsWith('data: ')) continue
    const data = line.slice(6).trim()
    if (data === '[DONE]') continue
    const chunk = JSON.parse(data)
    switch (chunk.type) {
      case 'text-delta':
        run.text += chunk.delta
        break
      case 'tool-input-available': {
        const call = { tool: chunk.toolName, input: chunk.input }
        byId.set(chunk.toolCallId, call)
        run.tools.push(call)
        break
      }
      case 'tool-output-available': {
        const call = byId.get(chunk.toolCallId)
        if (call) call.output = chunk.output
        break
      }
      case 'reset-step':
        // The finisher discards a half-written step's text before writing its own sentence.
        run.text = ''
        break
    }
    const meta = chunk.messageMetadata
    if (meta) {
      run.source ??= meta.source
      run.provider ??= meta.provider
      run.model ??= meta.model
      run.finishedBy ??= meta.finishedBy
    }
  }
  run.text = run.text.trim()
  run.ms = Date.now() - t0
  return run
}
