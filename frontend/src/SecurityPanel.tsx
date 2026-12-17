
import { useState } from 'react'
import Editor from '@monaco-editor/react'
import { Shield, Zap, X } from 'lucide-react'

export default function SecurityPanel({
  onClose, onRefresh
}: {
  onClose: () => void
  onRefresh: () => void
}) {
  const [findings, setFindings] = useState<any[]>([])
  const [patch, setPatch] = useState<any>(null)
  const [status, setStatus] = useState('')
  const [busy, setBusy] = useState(false)

  async function request(url: string, body?: any) {
    const res = await fetch(url, body ? {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    } : undefined)

    const data = await res.json()
    if (!res.ok) throw new Error(data.detail || 'Request failed')
    return data
  }

  async function scan() {
    setBusy(true)
    setStatus('Scanning repository...')

    try {
      const data = await request('/api/security/scan')
      setFindings(data)
      setStatus(`${data.length} findings detected`)
      onRefresh()
    } catch (e) {
      setStatus(String(e))
    } finally {
      setBusy(false)
    }
  }

  async function remediate(f: any) {
    setBusy(true)
    setPatch(null)
    setStatus('AI agent investigating vulnerability...')

    try {
      const data = await request('/api/security/patch', {
        path: f.path,
        line: f.line,
        description: f.description
      })
      setPatch(data)
      setStatus('Patch generated. Syntax validation passed.')
    } catch (e) {
      setStatus(String(e))
    } finally {
      setBusy(false)
    }
  }

  async function apply() {
    setBusy(true)

    try {
      const result = await request('/api/security/apply', patch)
      setStatus(JSON.stringify(result))
      setPatch(null)
      setFindings(await request('/api/security/scan'))
      onRefresh()
    } catch (e) {
      setStatus(String(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="security-panel">
      <div className="security-heading">
        <Shield color="#a78bfa" />
        <h2>Security Intelligence</h2>
        <button onClick={onClose}><X size={18}/></button>
      </div>

      <button
        className="primary-button"
        disabled={busy}
        onClick={scan}
      >
        Scan Repository
      </button>

      <p className="security-status">{status}</p>

      {findings.map(f => (
        <div className="finding" key={f.id}>
          <strong style={{
            color: f.severity === 'HIGH'
              ? '#ef4444' : '#f59e0b'
          }}>
            {f.severity} · {f.rule}
          </strong>
          <p>{f.description}</p>
          <small>{f.path}:{f.line}</small>
          <button
            disabled={busy}
            onClick={() => remediate(f)}
          >
            <Zap size={14}/> AI Remediate
          </button>
        </div>
      ))}

      {patch && (
        <div>
          <h3>Proposed security patch</h3>
          <small>{patch.path}</small>

          <h4>Original</h4>
          <Editor
            height="180px"
            language="python"
            theme="vs-dark"
            value={patch.original}
            options={{readOnly: true, minimap: {enabled: false}}}
          />

          <h4>Remediated</h4>
          <Editor
            height="220px"
            language="python"
            theme="vs-dark"
            value={patch.patched}
            options={{readOnly: true, minimap: {enabled: false}}}
          />

          <button
            className="primary-button"
            disabled={busy}
            onClick={apply}
          >
            Apply & Verify
          </button>
        </div>
      )}
    </div>
  )
}
