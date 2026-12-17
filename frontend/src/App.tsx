
import { useEffect, useState, useMemo } from 'react'
import {
  ReactFlow,
  Background,
  BackgroundVariant,
  Controls,
  MiniMap,
  ReactFlowProvider,
  useReactFlow,
  MarkerType,
  Handle,
  Position,
} from '@xyflow/react'
import type { Node, Edge, NodeProps } from '@xyflow/react'
import '@xyflow/react/dist/style.css'
import SecurityPanel from './SecurityPanel'
import ELK from 'elkjs/lib/elk.bundled.js'
import Editor from '@monaco-editor/react'

import {
  Search, Map as MapIcon, Layers, Folder, FileCode,
  Code2, Box, Package, GitBranch, Shield,
  Crosshair, RefreshCw, X, ChevronRight,
  Activity, Brain, Network, Maximize2,
  CircleDot, ArrowUpRight, Terminal,
} from 'lucide-react'

import './App.css'

const elk = new ELK()

const COLORS: Record<string, string> = {
  repository: '#a78bfa',
  folder: '#8b5cf6',
  file: '#60a5fa',
  function: '#34d399',
  class: '#fbbf24',
  import: '#f472b6',
}

const ICONS: Record<string, any> = {
  repository: Box,
  folder: Folder,
  file: FileCode,
  function: Code2,
  class: Package,
  import: GitBranch,
}

type CodeNode = {
  id: string
  label: string
  type: string
  path?: string
  line?: number
  end_line?: number
  lines?: number
  severity?: string
}

type CodeEdge = {
  id: string
  source: string
  target: string
  relation: string
}

type GraphData = {
  repository: string
  nodes: CodeNode[]
  edges: CodeEdge[]
  stats: Record<string, number>
}

type Layer = 'architecture' | 'dependencies' | 'security'

function CodeMapNode({ data, selected }: NodeProps) {
  const kind = String(data.kind)
  const Icon = ICONS[kind] || CircleDot
  const color = String(data.color)

  return (
    <div
      className={`code-node ${selected ? 'selected' : ''}`}
      style={{
        borderColor: color,
        boxShadow: selected
          ? `0 0 28px ${color}55`
          : `0 0 15px ${color}12`,
      }}
    >
      <Handle
        type="target"
        position={Position.Top}
        style={{ background: color }}
      />

      <div
        className="node-icon"
        style={{
          color,
          background: `${color}18`,
        }}
      >
        <Icon size={19} />
      </div>

      <div className="node-text">
        <span className="node-kind" style={{ color }}>
          {kind}
        </span>
        <strong>{String(data.label)}</strong>
      </div>

      <Handle
        type="source"
        position={Position.Bottom}
        style={{ background: color }}
      />
    </div>
  )
}

const nodeTypes = {
  codeNode: CodeMapNode,
}

async function layoutGraph(
  graph: GraphData,
  layer: Layer,
  focus: string | null,
): Promise<{ nodes: Node[]; edges: Edge[] }> {

  let visible = graph.nodes

  if (focus) {
    const connected = new Set([focus])

    graph.edges.forEach(e => {
      if (e.source === focus) connected.add(e.target)
      if (e.target === focus) connected.add(e.source)
    })

    visible = graph.nodes.filter(n => connected.has(n.id))
  }

  const ids = new Set(visible.map(n => n.id))

  const connections = graph.edges.filter(e => {
    if (!ids.has(e.source) || !ids.has(e.target)) {
      return false
    }

    if (layer === 'architecture') {
      return e.relation === 'contains'
    }

    return true
  })

  const layout = await elk.layout({
    id: 'root-layout',
    layoutOptions: {
      'elk.algorithm': 'layered',
      'elk.direction': 'DOWN',
      'elk.spacing.nodeNode': '45',
      'elk.layered.spacing.nodeNodeBetweenLayers': '85',
    },
    children: visible.map(n => ({
      id: n.id,
      width: 195,
      height: 68,
    })),
    edges: connections.map(e => ({
      id: e.id,
      sources: [e.source],
      targets: [e.target],
    })),
  })

  const positions = new Map<string, { x: number; y: number }>(
    (layout.children ?? []).map(n => [
      n.id,
      { x: n.x || 0, y: n.y || 0 },
    ]),
  )

  const nodes: Node[] = visible.map(n => {
    let color = COLORS[n.type] || '#94a3b8'

    if (layer === 'security') {
      color =
        n.severity === 'HIGH' ? '#ef4444' :
        n.severity === 'MEDIUM' ? '#f59e0b' :
        n.severity === 'LOW' ? '#eab308' :
        '#64748b'
    }

    return {
      id: n.id,
      type: 'codeNode',
      position: positions.get(n.id) || { x: 0, y: 0 },
      data: {
        ...n,
        kind: n.type,
        color,
      },
    }
  })

  const edges: Edge[] = connections.map(e => {
    const color =
      e.relation === 'imports' ? '#f472b6' :
      e.relation === 'possible_call' ? '#34d399' :
      '#67558b'

    return {
      id: e.id,
      source: e.source,
      target: e.target,
      type: 'smoothstep',
      animated: e.relation !== 'contains',
      style: {
        stroke: color,
        strokeWidth: 1.5,
        strokeDasharray:
          e.relation === 'possible_call' ? '5 5' : undefined,
      },
      markerEnd: {
        type: MarkerType.ArrowClosed,
        color,
      },
    }
  })

  return { nodes, edges }
}

function Workspace() {
  const flow = useReactFlow()
  const [showSecurity, setShowSecurity] = useState(false)
  const [graph, setGraph] = useState<GraphData | null>(null)
  const [nodes, setNodes] = useState<Node[]>([])
  const [edges, setEdges] = useState<Edge[]>([])
  const [layer, setLayer] = useState<Layer>('architecture')
  const [selected, setSelected] = useState<CodeNode | null>(null)
  const [focus, setFocus] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [source, setSource] = useState('')
  const [showCode, setShowCode] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [online, setOnline] = useState(false)

  async function loadGraph() {
    setLoading(true)
    setError('')

    try {
      const response = await fetch('/api/graph/demo')

      if (!response.ok) {
        throw new Error('Could not load repository')
      }

      const data = await response.json()

      setGraph(data)
      setOnline(true)
    } catch (err) {
      setOnline(false)
      setError(String(err))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadGraph()
  }, [])

  useEffect(() => {
    if (!graph) return

    let cancelled = false

    layoutGraph(graph, layer, focus)
      .then(result => {
        if (cancelled) return

        setNodes(result.nodes)
        setEdges(result.edges)

        setTimeout(() => {
          if (!cancelled) {
            flow.fitView({ padding: 0.18, duration: 600 })
          }
        }, 100)
      })
      .catch(err => setError(String(err)))

    return () => {
      cancelled = true
    }
  }, [graph, layer, focus, flow])

  const searchResults = useMemo(() => {
    if (!graph || !search.trim()) return []

    const query = search.toLowerCase()

    return graph.nodes.filter(n =>
      n.label.toLowerCase().includes(query) ||
      n.path?.toLowerCase().includes(query),
    ).slice(0, 8)
  }, [graph, search])

  const connected = useMemo(() => {
    if (!graph || !selected) return []

    return graph.edges
      .filter(e =>
        e.source === selected.id ||
        e.target === selected.id,
      )
      .map(e => ({
        relation: e.relation,
        node: graph.nodes.find(n =>
          n.id === (
            e.source === selected.id
              ? e.target
              : e.source
          ),
        ),
      }))
      .filter(item => item.node)
  }, [graph, selected])

  function navigateTo(node: CodeNode) {
    setSelected(node)
    setSearch('')
    setShowCode(false)

    const target = flow.getNode(node.id)

    if (target) {
      flow.setCenter(
        target.position.x + 97,
        target.position.y + 34,
        { zoom: 1.5, duration: 700 },
      )
    } else {
      setFocus(node.id)
    }
  }

  async function openSource(node: CodeNode) {
    if (!node.path || !node.path.endsWith('.py')) return

    setShowCode(true)
    setSource('# Loading source code...')

    try {
      const response = await fetch(
        `/api/source?path=${encodeURIComponent(node.path)}`,
      )

      if (!response.ok) {
        throw new Error('Source unavailable')
      }

      const data = await response.json()
      setSource(data.content)
    } catch {
      setSource('# Unable to load source code')
    }
  }

  return (
    <div className="app-shell">
      {showSecurity && (
        <SecurityPanel
          onClose={() => setShowSecurity(false)}
          onRefresh={loadGraph}
        />
      )}

      <header className="topbar">
        <div className="brand">
          <div>
            <h1>CodeMaps <span>AI</span></h1>
            <small>Explore. Investigate. Remediate.</small>
          </div>
        </div>

        <div className="header-repo">
          <GitBranch size={16} />
          {graph?.repository || 'Repository'}
          <ChevronRight size={14} />
          <span>main</span>
        </div>

        <div className="header-actions">
          <div className="online-status">
            <span className={online ? 'dot online' : 'dot'} />
            {online ? 'Engine online' : 'Engine offline'}
          </div>

          <button className="icon-button" onClick={loadGraph}>
            <RefreshCw size={17} />
          </button>
        </div>
      </header>

      <div className="workspace">

        <aside className="left-sidebar">

          <div className="section-label">WORKSPACE</div>

          <button className="nav-button active">
            <MapIcon size={19} /> Code Map
          </button>

          <button
            className={`nav-button ${showSecurity ? 'active' : ''}`}
            onClick={() => { setShowSecurity(true); setLayer('security') }}
          >
            <Shield size={18} /> Security Agent
          </button>

          <div className="section-label">MAP LAYERS</div>

          {[
            { id: 'architecture', name: 'Architecture', icon: Network },
            { id: 'dependencies', name: 'Dependencies', icon: GitBranch },
            { id: 'security', name: 'Security Heatmap', icon: Shield },
          ].map(item => (
            <button
              key={item.id}
              className={`nav-button ${layer === item.id ? 'active' : ''}`}
              onClick={() => setLayer(item.id as Layer)}
            >
              <item.icon size={18} />
              {item.name}
            </button>
          ))}

          <div className="section-label">REPOSITORY</div>

          <div className="stats-list">
            {Object.entries(graph?.stats || {}).map(([key, value]) => (
              <div className="stat-row" key={key}>
                <span>{key}</span>
                <strong>{value}</strong>
              </div>
            ))}
          </div>

          <div className="section-label">MAP LEGEND</div>

          {Object.entries(COLORS).map(([kind, color]) => (
            <div className="legend-row" key={kind}>
              <span
                className="legend-dot"
                style={{ background: color }}
              />
              {kind}
            </div>
          ))}

          <div className="sidebar-footer">
            <Activity size={16} />
            Code Intelligence Engine
            <small>v0.1.0</small>
          </div>
        </aside>

        <main className="map-area">

          <div className="map-toolbar">

            <div className="search-wrapper">
              <div className="search-box">
                <Search size={18} />
                <input
                  placeholder="Search your codebase..."
                  value={search}
                  onChange={e => setSearch(e.target.value)}
                />
                {search && (
                  <button onClick={() => setSearch('')}>
                    <X size={15} />
                  </button>
                )}
              </div>

              {search && (
                <div className="search-results">
                  {searchResults.length === 0 && (
                    <div className="empty-result">No matches found</div>
                  )}

                  {searchResults.map(n => {
                    const Icon = ICONS[n.type] || Code2

                    return (
                      <button
                        key={n.id}
                        onClick={() => navigateTo(n)}
                      >
                        <Icon size={17} color={COLORS[n.type]} />
                        <div>
                          <strong>{n.label}</strong>
                          <small>{n.path || n.type}</small>
                        </div>
                        <ArrowUpRight size={14} />
                      </button>
                    )
                  })}
                </div>
              )}
            </div>

            <button
              className="toolbar-button"
              onClick={() => flow.fitView({
                padding: 0.18,
                duration: 600,
              })}
            >
              <Maximize2 size={17} />
              Fit map
            </button>

            {focus && (
              <button
                className="toolbar-button"
                onClick={() => setFocus(null)}
              >
                <X size={16} /> Exit focus
              </button>
            )}

          </div>

          <div className="map-location">
            <Layers size={14} />
            Repository
            <ChevronRight size={13} />
            {layer}
            {selected && (
              <>
                <ChevronRight size={13} />
                {selected.label}
              </>
            )}
          </div>

          <ReactFlow
            nodes={nodes}
            edges={edges}
            nodeTypes={nodeTypes}
            className="dark"
            fitView
            minZoom={0.15}
            maxZoom={4}
            nodesDraggable={false}
            nodesConnectable={false}
            onNodeClick={(_, node) => {
              const match = graph?.nodes.find(n => n.id === node.id)

              if (match) {
                setSelected(match)
                setShowCode(false)
              }
            }}
            onNodeDoubleClick={(_, node) => {
              const match = graph?.nodes.find(n => n.id === node.id)

              if (match) {
                navigateTo(match)
                setFocus(match.id)
              }
            }}
            proOptions={{ hideAttribution: true }}
          >
            <Background
              variant={BackgroundVariant.Dots}
              gap={24}
              size={1}
              color="#29243b"
            />

            <Controls position="bottom-left" />

            <MiniMap
              position="bottom-right"
              pannable
              zoomable
              nodeColor={n => String(n.data.color || '#8b5cf6')}
              maskColor="rgba(8, 8, 16, 0.7)"
              style={{
                background: '#14131f',
                border: '1px solid #302942',
                borderRadius: 12,
              }}
            />
          </ReactFlow>

          {loading && (
            <div className="map-overlay">
              <RefreshCw className="spin" size={32} />
              Mapping repository...
            </div>
          )}

          {error && (
            <div className="map-overlay">
              <Shield size={30} />
              {error}
              <button className="primary-button" onClick={loadGraph}>
                Retry connection
              </button>
            </div>
          )}

          <div className="map-status">
            <span className="dot online" />
            {nodes.length} components · {edges.length} connections
          </div>
        </main>

        {selected && (
          <aside className={`inspector ${showCode ? 'wide' : ''}`}>

            <div className="inspector-header">
              <span>COMPONENT INSPECTOR</span>
              <button onClick={() => setSelected(null)}>
                <X size={18} />
              </button>
            </div>

            <div className="component-heading">
              <div
                className="component-icon"
                style={{ color: COLORS[selected.type] }}
              >
                <Code2 size={28} />
              </div>

              <small>{selected.type}</small>
              <h2>{selected.label}</h2>
              <p>{selected.path || 'Repository component'}</p>
            </div>

            {selected.line && (
              <div className="detail-row">
                Source location
                <strong>
                  L{selected.line}–{selected.end_line}
                </strong>
              </div>
            )}

            <div className="detail-row">
              Connections
              <strong>{connected.length}</strong>
            </div>

            <div className="inspector-actions">

              <button
                className="primary-button"
                onClick={() => setFocus(selected.id)}
              >
                <Crosshair size={17} />
                Focus component
              </button>

              {selected.path?.endsWith('.py') && (
                <button
                  className="secondary-button"
                  onClick={() => openSource(selected)}
                >
                  <Terminal size={17} />
                  Open source code
                </button>
              )}

            </div>

            {showCode && (
              <div className="source-editor">
                <Editor
                  height="340px"
                  language="python"
                  theme="vs-dark"
                  value={source}
                  line={selected.line || 1}
                  options={{
                    readOnly: true,
                    fontSize: 12,
                    minimap: { enabled: false },
                    scrollBeyondLastLine: false,
                    automaticLayout: true,
                  }}
                />
              </div>
            )}

            <div className="section-label">
              CONNECTED COMPONENTS
            </div>

            <div className="connection-list">
              {connected.map((item, index) => {
                const node = item.node!

                return (
                  <button
                    key={`${node.id}-${index}`}
                    onClick={() => navigateTo(node)}
                  >
                    <span
                      className="legend-dot"
                      style={{ background: COLORS[node.type] }}
                    />

                    <div>
                      <strong>{node.label}</strong>
                      <small>{item.relation}</small>
                    </div>

                    <ChevronRight size={15} />
                  </button>
                )
              })}
            </div>

            <div className="ai-placeholder">
              <Brain size={22} />
              <strong>AI Security Agent</strong>
              <p>
                Scan vulnerabilities and generate security patches.
              </p>
              <button onClick={() => { setShowSecurity(true); setLayer('security') }}>Open Security Agent</button>
            </div>
          </aside>
        )}

      </div>
    </div>
  )
}

export default function App() {
  return (
    <ReactFlowProvider>
      <Workspace />
    </ReactFlowProvider>
  )
}
