'use client'

import { useState, useEffect, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import {
  Download, Calendar, Eye, MoreVertical,
  Loader2, X, ChevronLeft, ChevronRight, Filter
} from 'lucide-react'
import axios, { AxiosError } from 'axios'

// ─── Types ────────────────────────────────────────────────────────────────────

interface AuditLog {
  id: string
  action: string
  icon: string
  actionType: string
  status: 'AUTHORIZED' | 'FLAGGED' | 'BLOCKED'
  statusColor: string
  patientName: string | null
  patientId: string | null
  modelVersion: string | null
  inputHash: string
  outputHash: string
  timestamp: string
  confidence: number | null
}

interface Pagination {
  total: number
  page: number
  limit: number
  totalPages: number
}

interface Metrics {
  totalLogs: number
  weeklyLogs: number
  flaggedEvents: number
}

interface AuditResponse {
  logs: AuditLog[]
  pagination: Pagination
  metrics: Metrics
}

// ─── Constants ────────────────────────────────────────────────────────────────

const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:5000'

const getToken = (): string | null => {
  if (typeof document === 'undefined') return null
  const match = document.cookie.match(/(?:^|;\s*)auth_token=([^;]+)/)
  return match ? decodeURIComponent(match[1]) : null
}

const authHeaders = () => ({ Authorization: `Bearer ${getToken()}` })

const ACTION_TYPES = [
  { value: '',             label: 'All Actions' },
  { value: 'extraction',   label: 'Data Extraction' },
  { value: 'ai_insight',   label: 'AI Insight' },
  { value: 'upload',       label: 'Document Upload' },
  { value: 'login',        label: 'Login' },
  { value: 'logout',       label: 'Logout' },
  { value: 'failed_login', label: 'Failed Login' },
  { value: 'delete',       label: 'Delete' },
]

// ─── Component ────────────────────────────────────────────────────────────────

export default function AuditLogsPage() {
  const router = useRouter()

  const [logs, setLogs]             = useState<AuditLog[]>([])
  const [pagination, setPagination] = useState<Pagination | null>(null)
  const [metrics, setMetrics]       = useState<Metrics | null>(null)
  const [isLoading, setIsLoading]   = useState(true)
  const [error, setError]           = useState('')
  const [expandedId, setExpandedId] = useState<string | null>(null)
  const [isExporting, setIsExporting] = useState(false)

  // Filters
  const [page, setPage]             = useState(1)
  const [actionType, setActionType] = useState('')
  const [from, setFrom]             = useState('')
  const [to, setTo]                 = useState('')

  // ─── Auth guard ──────────────────────────────────────────────────────────────

  const guard = useCallback((err: unknown) => {
    if (err instanceof AxiosError && err.response?.status === 401) {
      document.cookie = 'auth_token=; path=/; max-age=0'
      router.replace('/login')
      return true
    }
    return false
  }, [router])

  // ─── Fetch logs ───────────────────────────────────────────────────────────────

  const fetchLogs = useCallback(async () => {
    setIsLoading(true)
    setError('')

    try {
      const params = new URLSearchParams({
        page: page.toString(),
        limit: '10',
        ...(actionType && { action_type: actionType }),
        ...(from && { from }),
        ...(to && { to }),
      })

      const { data } = await axios.get<AuditResponse>(
        `${API_BASE}/api/audit?${params}`,
        { headers: authHeaders() }
      )

      setLogs(data.logs)
      setPagination(data.pagination)
      setMetrics(data.metrics)
    } catch (err) {
      if (guard(err)) return
      if (err instanceof AxiosError)
        setError(err.response?.data?.message ?? 'Failed to load audit logs.')
    } finally {
      setIsLoading(false)
    }
  }, [page, actionType, from, to, guard])

  useEffect(() => { fetchLogs() }, [fetchLogs])

  // ─── Export CSV ───────────────────────────────────────────────────────────────

  const handleExportCsv = async () => {
    setIsExporting(true)
    try {
      const params = new URLSearchParams({
        ...(actionType && { action_type: actionType }),
        ...(from && { from }),
        ...(to && { to }),
      })

      const response = await axios.get(
        `${API_BASE}/api/audit/export?${params}`,
        { headers: authHeaders(), responseType: 'blob' }
      )

      const url  = window.URL.createObjectURL(new Blob([response.data]))
      const link = document.createElement('a')
      link.href  = url
      link.setAttribute('download', 'audit_logs.csv')
      document.body.appendChild(link)
      link.click()
      link.remove()
      window.URL.revokeObjectURL(url)
    } catch (err) {
      if (guard(err)) return
      setError('Failed to export CSV.')
    } finally {
      setIsExporting(false)
    }
  }

  // ─── Clear filters ────────────────────────────────────────────────────────────

  const clearFilters = () => {
    setActionType('')
    setFrom('')
    setTo('')
    setPage(1)
  }

  const hasFilters = actionType || from || to

  // ─── Render ───────────────────────────────────────────────────────────────────

  return (
    <div className="p-8">

      {/* Header */}
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-foreground mb-2">Audit Logs</h1>
        <p className="text-base text-muted mb-6">
          High-transparency clinical activity tracking for compliance and security.
        </p>

        {/* Controls */}
        <div className="flex flex-col sm:flex-row gap-4 items-start sm:items-center justify-between">
          <div className="flex flex-wrap gap-3 items-center">

            {/* Date From */}
            <div className="flex items-center gap-2 border border-border rounded-lg px-3 py-2 bg-white">
              <Calendar size={16} className="text-muted flex-shrink-0" />
              <input
                type="date"
                value={from}
                onChange={(e) => { setFrom(e.target.value); setPage(1) }}
                className="bg-transparent text-sm focus:outline-none text-foreground"
              />
            </div>

            {/* Date To */}
            <div className="flex items-center gap-2 border border-border rounded-lg px-3 py-2 bg-white">
              <Calendar size={16} className="text-muted flex-shrink-0" />
              <input
                type="date"
                value={to}
                onChange={(e) => { setTo(e.target.value); setPage(1) }}
                className="bg-transparent text-sm focus:outline-none text-foreground"
              />
            </div>

            {/* Action Type */}
            <select
              value={actionType}
              onChange={(e) => { setActionType(e.target.value); setPage(1) }}
              className="px-4 py-2 border border-border rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-primary"
            >
              {ACTION_TYPES.map((a) => (
                <option key={a.value} value={a.value}>{a.label}</option>
              ))}
            </select>

            {/* Clear filters */}
            {hasFilters && (
              <button
                onClick={clearFilters}
                className="text-primary hover:underline font-medium text-sm flex items-center gap-1"
              >
                <X size={14} /> Clear filters
              </button>
            )}
          </div>

          {/* Export */}
          <button
            onClick={handleExportCsv}
            disabled={isExporting}
            className="flex items-center gap-2 bg-primary text-white font-semibold px-4 py-2 rounded-lg hover:opacity-90 disabled:opacity-60 text-sm"
          >
            {isExporting
              ? <Loader2 size={16} className="animate-spin" />
              : <Download size={16} />
            }
            Export CSV
          </button>
        </div>
      </div>

      {/* Error */}
      {error && (
        <div className="mb-6 flex items-center justify-between p-4 bg-red-50 border border-red-200 text-red-600 rounded-xl text-sm">
          <span>{error}</span>
          <button onClick={() => setError('')}><X size={16} /></button>
        </div>
      )}

      {/* Table */}
      <div className="bg-white border border-border rounded-xl overflow-hidden shadow-sm mb-8">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border bg-gray-50/50">
                <th className="px-6 py-4 text-left font-semibold text-foreground text-xs">Action</th>
                <th className="px-6 py-4 text-left font-semibold text-foreground text-xs">Associated Patient</th>
                <th className="px-6 py-4 text-left font-semibold text-foreground text-xs">Model</th>
                <th className="px-6 py-4 text-left font-semibold text-foreground text-xs">Timestamp</th>
                <th className="px-6 py-4 text-left font-semibold text-foreground text-xs">Status</th>
                <th className="px-6 py-4 text-left font-semibold text-foreground text-xs">Details</th>
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                <tr>
                  <td colSpan={6} className="px-6 py-16 text-center">
                    <Loader2 className="w-8 h-8 animate-spin text-primary mx-auto mb-3" />
                    <p className="text-muted text-sm">Loading audit records...</p>
                  </td>
                </tr>
              ) : logs.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-6 py-16 text-center">
                    <Filter className="w-10 h-10 text-muted mx-auto mb-3" />
                    <p className="font-semibold text-foreground mb-1">No audit records found</p>
                    <p className="text-sm text-muted">
                      {hasFilters ? 'Try clearing your filters.' : 'Activity will appear here as you use the system.'}
                    </p>
                  </td>
                </tr>
              ) : (
                logs.map((log) => (
                  <>
                    <tr
                      key={log.id}
                      className="border-b border-border hover:bg-gray-50/50 transition-colors cursor-pointer"
                      onClick={() => setExpandedId(expandedId === log.id ? null : log.id)}
                    >
                      {/* Action */}
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-3">
                          <span className="text-xl">{log.icon}</span>
                          <div>
                            <p className="font-semibold text-foreground text-sm">{log.action}</p>
                            <p className="text-xs text-muted">{log.actionType}</p>
                          </div>
                        </div>
                      </td>

                      {/* Patient */}
                      <td className="px-6 py-4">
                        {log.patientName ? (
                          <div>
                            <p className="font-medium text-foreground text-sm">{log.patientName}</p>
                            <p className="text-xs text-muted">{log.patientId?.slice(0, 8).toUpperCase()}</p>
                          </div>
                        ) : (
                          <p className="text-xs text-muted italic">No patient linked</p>
                        )}
                      </td>

                      {/* Model */}
                      <td className="px-6 py-4">
                        <p className="text-xs text-muted font-mono">
                          {log.modelVersion ?? '—'}
                        </p>
                        {log.confidence && (
                          <p className="text-xs text-green-600 font-semibold">
                            {Math.round(log.confidence * 100)}% conf.
                          </p>
                        )}
                      </td>

                      {/* Timestamp */}
                      <td className="px-6 py-4 text-xs text-muted">
                        {new Date(log.timestamp).toLocaleString('en-US', {
                          month: 'short', day: 'numeric', year: 'numeric',
                          hour: '2-digit', minute: '2-digit', second: '2-digit',
                        })}
                      </td>

                      {/* Status */}
                      <td className="px-6 py-4">
                        <span className={`text-xs font-bold px-3 py-1 rounded-full ${log.statusColor}`}>
                          {log.status}
                        </span>
                      </td>

                      {/* Expand */}
                      <td className="px-6 py-4">
                        <button className="text-muted hover:text-foreground p-1">
                          <MoreVertical size={16} />
                        </button>
                      </td>
                    </tr>

                    {/* Expanded row — hashes */}
                    {expandedId === log.id && (
                      <tr key={`${log.id}-expanded`} className="bg-gray-50 border-b border-border">
                        <td colSpan={6} className="px-6 py-4">
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                            <div>
                              <p className="font-bold text-muted uppercase mb-1">Input Hash (SHA-256)</p>
                              <p className="font-mono text-foreground bg-white border border-border px-3 py-2 rounded-lg break-all">
                                {log.inputHash}
                              </p>
                            </div>
                            <div>
                              <p className="font-bold text-muted uppercase mb-1">Output Hash (SHA-256)</p>
                              <p className="font-mono text-foreground bg-white border border-border px-3 py-2 rounded-lg break-all">
                                {log.outputHash}
                              </p>
                            </div>
                            <div>
                              <p className="font-bold text-muted uppercase mb-1">Log ID</p>
                              <p className="font-mono text-foreground">{log.id}</p>
                            </div>
                            {log.modelVersion && (
                              <div>
                                <p className="font-bold text-muted uppercase mb-1">AI Model</p>
                                <p className="font-mono text-foreground">{log.modelVersion}</p>
                              </div>
                            )}
                          </div>
                        </td>
                      </tr>
                    )}
                  </>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        {pagination && pagination.total > 0 && (
          <div className="px-6 py-4 border-t border-border flex items-center justify-between bg-gray-50/30">
            <p className="text-sm text-muted">
              Showing {((pagination.page - 1) * pagination.limit) + 1}–{Math.min(pagination.page * pagination.limit, pagination.total)} of {pagination.total.toLocaleString()} records
            </p>
            <div className="flex items-center gap-2">
              <button
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={page === 1}
                className="p-2 hover:bg-gray-100 rounded-lg disabled:opacity-40 transition-colors"
              >
                <ChevronLeft size={16} />
              </button>

              {/* Page numbers */}
              {Array.from({ length: Math.min(5, pagination.totalPages) }, (_, i) => {
                const pageNum = Math.max(1, Math.min(
                  pagination.totalPages - 4,
                  page - 2
                )) + i;
                return (
                  <button
                    key={pageNum}
                    onClick={() => setPage(pageNum)}
                    className={`w-8 h-8 rounded-lg text-sm font-semibold transition-colors ${
                      pageNum === page
                        ? 'bg-primary text-white'
                        : 'hover:bg-gray-100 text-foreground'
                    }`}
                  >
                    {pageNum}
                  </button>
                );
              })}

              <button
                onClick={() => setPage((p) => Math.min(pagination.totalPages, p + 1))}
                disabled={page === pagination.totalPages}
                className="p-2 hover:bg-gray-100 rounded-lg disabled:opacity-40 transition-colors"
              >
                <ChevronRight size={16} />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Metrics */}
      {metrics && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <MetricCard
            title="Total Audit Records"
            value={metrics.totalLogs.toLocaleString()}
            sub="All time"
            icon="📋"
            color="bg-blue-100 text-blue-700"
          />
          <MetricCard
            title="Activity This Week"
            value={metrics.weeklyLogs.toLocaleString()}
            sub="Last 7 days"
            icon="⚙️"
            color="bg-green-100 text-green-700"
            showBar
            barValue={metrics.weeklyLogs}
            barMax={metrics.totalLogs}
          />
          <MetricCard
            title="Flagged Events"
            value={metrics.flaggedEvents.toLocaleString()}
            sub={metrics.flaggedEvents > 0 ? 'Requires Review' : 'All clear'}
            icon={metrics.flaggedEvents > 0 ? '⚠️' : '✅'}
            color={metrics.flaggedEvents > 0 ? 'bg-orange-100 text-orange-700' : 'bg-green-100 text-green-700'}
          />
        </div>
      )}
    </div>
  )
}

// ─── Sub-components ───────────────────────────────────────────────────────────

function MetricCard({ title, value, sub, icon, color, showBar, barValue, barMax }: {
  title: string
  value: string
  sub: string
  icon: string
  color: string
  showBar?: boolean
  barValue?: number
  barMax?: number
}) {
  return (
    <div className="bg-white border border-border rounded-xl p-6 shadow-sm">
      <h3 className="text-sm font-bold text-foreground mb-4">{title}</h3>
      <div className="flex items-start justify-between">
        <div>
          <p className="text-4xl font-bold text-foreground">{value}</p>
          <p className="text-xs text-muted mt-2">{sub}</p>
        </div>
        <div className={`text-2xl ${color} p-3 rounded-xl`}>{icon}</div>
      </div>
      {showBar && barMax && barMax > 0 && (
        <div className="mt-4 h-2 bg-gray-100 rounded-full overflow-hidden">
          <div
            className="h-full bg-primary rounded-full transition-all"
            style={{ width: `${Math.min(100, ((barValue ?? 0) / barMax) * 100)}%` }}
          />
        </div>
      )}
    </div>
  )
}