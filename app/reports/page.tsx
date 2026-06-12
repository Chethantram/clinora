'use client'

import { useState, useEffect, useCallback, useRef } from 'react'
import { useRouter } from 'next/navigation'
import {
  TrendingUp, Download, Settings2, Eye, AlertCircle,
  BarChart3, Loader2, X, ChevronDown, User
} from 'lucide-react'
import axios, { AxiosError } from 'axios'
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid,
  Tooltip, Legend, ResponsiveContainer, ReferenceLine
} from 'recharts'
import jsPDF from 'jspdf'
import html2canvas from 'html2canvas'

// ─── Types ────────────────────────────────────────────────────────────────────

interface PatientOption {
  id: string
  first_name: string
  last_name: string
  age: number
  gender: string
}

interface ChartDataPoint {
  date: string
  HbA1c?: number
  Glucose?: number
  Cholesterol?: number
  LDL?: number
  HDL?: number
  Triglycerides?: number
  Creatinine?: number
  'Systolic BP'?: number
  'Diastolic BP'?: number
}

interface LabHistoryItem {
  date: string
  fileName: string
  test: string
  value: string
  referenceRange: string
  status: string
  extractionId: string
}

interface Alert {
  biomarker: string
  value: string
  severity: 'critical' | 'warning'
  direction: string
}

interface Insight {
  id: string
  summary: string
  risks: { risk: string; severity: string; explanation: string }[]
  confidence_score: number
  second_opinion: string
}

interface ReportData {
  patient: { id: string; first_name: string; last_name: string; age: number; gender: string }
  chartData: ChartDataPoint[]
  labHistory: LabHistoryItem[]
  alerts: Alert[]
  latestInsight: Insight | null
  totalUploads: number
  totalExtractions: number
}

// ─── Constants ────────────────────────────────────────────────────────────────

const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:5000'

const getToken = (): string | null => {
  if (typeof document === 'undefined') return null
  const match = document.cookie.match(/(?:^|;\s*)auth_token=([^;]+)/)
  return match ? decodeURIComponent(match[1]) : null
}

const authHeaders = () => ({ Authorization: `Bearer ${getToken()}` })

const BIOMARKER_PANELS = [
  { key: 'glycemic', label: 'Glycemic', lines: ['HbA1c', 'Glucose'], colors: ['#2563eb', '#10b981'] },
  { key: 'lipid', label: 'Lipid', lines: ['Cholesterol', 'LDL', 'HDL', 'Triglycerides'], colors: ['#8b5cf6', '#f59e0b', '#06b6d4', '#ef4444'] },
  { key: 'renal', label: 'Renal', lines: ['Creatinine'], colors: ['#f97316'] },
  { key: 'bp', label: 'Blood Pressure', lines: ['Systolic BP', 'Diastolic BP'], colors: ['#dc2626', '#3b82f6'] },
]

const STATUS_COLORS: Record<string, string> = {
  normal: 'bg-green-100 text-green-700',
  abnormal: 'bg-yellow-100 text-yellow-700',
  critical: 'bg-red-100 text-red-700',
  unknown: 'bg-gray-100 text-gray-600',
}

// ─── Component ────────────────────────────────────────────────────────────────

export default function ReportsPage() {
  const router = useRouter()

  const [patients, setPatients] = useState<PatientOption[]>([])
  const [selectedPatient, setSelectedPatient] = useState<string>('')
  const [range, setRange] = useState<'6m' | '1y' | 'all'>('6m')
  const [activePanel, setActivePanel] = useState<string>('glycemic')
  const [showPanelPicker, setShowPanelPicker] = useState(false)
  const [report, setReport] = useState<ReportData | null>(null)
  const [isLoadingPatients, setIsLoadingPatients] = useState(true)
  const [isLoadingReport, setIsLoadingReport] = useState(false)
  const [error, setError] = useState('')
  const [isExporting, setIsExporting] = useState(false)

  const reportRef = useRef<HTMLDivElement>(null)

  // ─── Auth guard ─────────────────────────────────────────────────────────────

  const guard = useCallback((err: unknown) => {
    if (err instanceof AxiosError && err.response?.status === 401) {
      document.cookie = 'auth_token=; path=/; max-age=0'
      router.replace('/login')
      return true
    }
    return false
  }, [router])

  // ─── Fetch patient list ──────────────────────────────────────────────────────

  const fetchPatients = useCallback(async () => {
    try {
      const { data } = await axios.get<PatientOption[]>(`${API_BASE}/api/reports/patients`, {
        headers: authHeaders(),
      })
      setPatients(data)
      if (data.length > 0) setSelectedPatient(data[0].id)
    } catch (err) {
      if (guard(err)) return
      setError('Failed to load patients.')
    } finally {
      setIsLoadingPatients(false)
    }
  }, [guard])

  // ─── Fetch report ────────────────────────────────────────────────────────────

  const fetchReport = useCallback(async () => {
    if (!selectedPatient) return
    setIsLoadingReport(true)
    setError('')

    try {
      const { data } = await axios.get<ReportData>(
        `${API_BASE}/api/reports/${selectedPatient}?range=${range}`,
        { headers: authHeaders() }
      )
      setReport(data)
    } catch (err) {
      if (guard(err)) return
      if (err instanceof AxiosError)
        setError(err.response?.data?.message ?? 'Failed to load report.')
    } finally {
      setIsLoadingReport(false)
    }
  }, [selectedPatient, range, guard])

  useEffect(() => { fetchPatients() }, [fetchPatients])
  useEffect(() => { fetchReport() }, [fetchReport])

  // ─── PDF Export ───────────────────────────────────────────────────────────────

  const handleExportPDF = async () => {
    if (!reportRef.current || !report) return
    setIsExporting(true)

    try {
      const canvas = await html2canvas(reportRef.current, {
        scale: 2,
        useCORS: true,
        backgroundColor: '#ffffff',
      })

      const imgData = canvas.toDataURL('image/png')
      const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' })

      const pageWidth = pdf.internal.pageSize.getWidth()
      const pageHeight = pdf.internal.pageSize.getHeight()
      const imgWidth = pageWidth - 20
      const imgHeight = (canvas.height * imgWidth) / canvas.width

      let y = 10
      let remaining = imgHeight

      // Split across pages if content is long
      while (remaining > 0) {
        pdf.addImage(imgData, 'PNG', 10, y, imgWidth, imgHeight)
        remaining -= (pageHeight - 20)
        if (remaining > 0) {
          pdf.addPage()
          y = -(imgHeight - remaining)
        }
      }

      pdf.save(`${report.patient.first_name}_${report.patient.last_name}_report.pdf`)
    } catch (err) {
      console.error('[exportPDF]', err)
    } finally {
      setIsExporting(false)
    }
  }

  // ─── Current panel config ─────────────────────────────────────────────────────

  const currentPanel = BIOMARKER_PANELS.find((p) => p.key === activePanel) ?? BIOMARKER_PANELS[0]
  const selectedPatientObj = patients.find((p) => p.id === selectedPatient)

  // ─── Loading ──────────────────────────────────────────────────────────────────

  if (isLoadingPatients) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="flex flex-col items-center gap-3">
          <Loader2 className="w-10 h-10 animate-spin text-primary" />
          <p className="text-muted text-sm">Loading report data...</p>
        </div>
      </div>
    )
  }

  // ─── Render ───────────────────────────────────────────────────────────────────

  return (
    <div className="p-8">

      {/* Header */}
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-foreground mb-2">Lab Analytics & Reports</h1>
        <p className="text-base text-muted mb-6">Longitudinal tracking of critical patient biomarkers</p>

        {/* Controls */}
        <div className="flex flex-col sm:flex-row gap-3 items-start sm:items-center justify-between">
          <div className="flex flex-wrap gap-3 items-center">

            {/* Patient Dropdown */}
            <div className="relative">
              <div className="flex items-center gap-2 px-4 py-2 bg-white border border-border rounded-lg cursor-pointer min-w-[200px]">
                <User size={16} className="text-muted flex-shrink-0" />
                <select
                  value={selectedPatient}
                  onChange={(e) => setSelectedPatient(e.target.value)}
                  className="bg-transparent text-sm font-semibold text-foreground focus:outline-none w-full cursor-pointer"
                >
                  {patients.length === 0 && <option value="">No patients found</option>}
                  {patients.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.first_name} {p.last_name} (Age {p.age})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Range Buttons */}
            <div className="flex gap-2">
              {(['6m', '1y', 'all'] as const).map((r) => (
                <button
                  key={r}
                  onClick={() => setRange(r)}
                  className={`font-semibold px-4 py-2 rounded-lg transition-colors text-sm ${range === r
                      ? 'bg-primary text-white'
                      : 'bg-white border border-border text-foreground hover:bg-gray-50'
                    }`}
                >
                  {r === '6m' ? '6 Months' : r === '1y' ? '1 Year' : 'All Time'}
                </button>
              ))}
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex gap-2">
            <div className="relative">
              <button
                onClick={() => setShowPanelPicker(!showPanelPicker)}
                className="flex items-center gap-2 border border-border text-foreground font-semibold px-4 py-2 rounded-lg hover:bg-gray-50 text-sm"
              >
                <Settings2 size={16} />
                {currentPanel.label} Panel
                <ChevronDown size={14} />
              </button>

              {showPanelPicker && (
                <div className="absolute top-full mt-2 right-0 bg-white border border-border rounded-xl shadow-lg z-20 min-w-[180px] overflow-hidden">
                  {BIOMARKER_PANELS.map((panel) => (
                    <button
                      key={panel.key}
                      onClick={() => { setActivePanel(panel.key); setShowPanelPicker(false) }}
                      className={`w-full text-left px-4 py-3 text-sm font-semibold transition-colors ${activePanel === panel.key
                          ? 'bg-primary text-white'
                          : 'text-foreground hover:bg-gray-50'
                        }`}
                    >
                      {panel.label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <button
              onClick={handleExportPDF}
              disabled={isExporting || !report}
              className="bg-primary hover:opacity-90 text-white font-semibold px-4 py-2 rounded-lg flex items-center gap-2 text-sm disabled:opacity-60"
            >
              {isExporting
                ? <Loader2 size={16} className="animate-spin" />
                : <Download size={16} />
              }
              Export PDF
            </button>
          </div>
        </div>
      </div>

      {/* Error */}
      {error && (
        <div className="mb-6 flex items-center justify-between p-4 bg-red-50 border border-red-200 text-red-600 rounded-xl text-sm">
          <span>{error}</span>
          <button onClick={() => setError('')}><X size={16} /></button>
        </div>
      )}

      {/* No patients */}
      {patients.length === 0 && (
        <div className="text-center py-24 bg-white border border-border rounded-2xl">
          <User className="w-12 h-12 text-muted mx-auto mb-4" />
          <h3 className="text-xl font-bold text-foreground mb-2">No patients found</h3>
          <p className="text-muted text-sm">Add patients and upload documents to generate reports.</p>
        </div>
      )}

      {/* Report Content */}
      {patients.length > 0 && (
        <div ref={reportRef}>

          {/* Patient Info Bar */}
          {selectedPatientObj && (
            <div className="bg-white border border-border rounded-xl p-4 mb-6 flex items-center justify-between">
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 bg-gradient-to-br from-primary to-blue-700 rounded-xl flex items-center justify-center text-white font-bold text-lg">
                  {selectedPatientObj.first_name.charAt(0)}{selectedPatientObj.last_name.charAt(0)}
                </div>
                <div>
                  <h2 className="font-bold text-foreground">
                    {selectedPatientObj.first_name} {selectedPatientObj.last_name}
                  </h2>
                  <p className="text-xs text-muted">
                    Age {selectedPatientObj.age} • {selectedPatientObj.gender}
                    {report && ` • ${report.totalUploads} uploads • ${report.totalExtractions} extractions`}
                  </p>
                </div>
              </div>
              {report && (
                <div className="flex items-center gap-2">
                  {report.alerts.length > 0 && (
                    <span className="text-xs font-bold bg-red-100 text-red-700 px-3 py-1 rounded-full">
                      {report.alerts.length} alert{report.alerts.length > 1 ? 's' : ''}
                    </span>
                  )}
                </div>
              )}
            </div>
          )}

          {isLoadingReport ? (
            <div className="flex items-center justify-center py-32 bg-white border border-border rounded-2xl">
              <div className="flex flex-col items-center gap-3">
                <Loader2 className="w-10 h-10 animate-spin text-primary" />
                <p className="text-muted text-sm">Analysing biomarker data...</p>
              </div>
            </div>
          ) : report ? (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">

              {/* ── Main Chart ─────────────────────────────────────────────── */}
              <div className="lg:col-span-2 bg-white border border-border rounded-xl p-6">
                <div className="flex items-center gap-2 mb-1">
                  <BarChart3 className="text-primary" size={20} />
                  <h3 className="text-lg font-bold text-foreground">{currentPanel.label} Panel</h3>
                </div>
                <p className="text-xs text-muted mb-6">
                  {currentPanel.lines.join(', ')} over time
                </p>

                {report.chartData.length === 0 ? (
                  <div className="h-64 flex items-center justify-center bg-gray-50 rounded-xl">
                    <div className="text-center">
                      <BarChart3 className="w-10 h-10 text-muted mx-auto mb-3" />
                      <p className="text-sm text-muted">No data for this period.</p>
                      <p className="text-xs text-muted mt-1">Upload lab reports to see trends.</p>
                    </div>
                  </div>
                ) : (
                  <ResponsiveContainer width="100%" height={280}>
                    <LineChart data={report.chartData} margin={{ top: 5, right: 20, left: 0, bottom: 5 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                      <XAxis
                        dataKey="date"
                        tick={{ fontSize: 11, fill: '#6b7280' }}
                        tickLine={false}
                        axisLine={false}
                      />
                      <YAxis
                        tick={{ fontSize: 11, fill: '#6b7280' }}
                        tickLine={false}
                        axisLine={false}
                      />
                      <Tooltip
                        contentStyle={{ borderRadius: '8px', border: '1px solid #e5e7eb', fontSize: '12px' }}
                      />
                      <Legend
                        wrapperStyle={{ fontSize: '12px', paddingTop: '12px' }}
                      />
                      {currentPanel.lines.map((line, idx) => (
                        <Line
                          key={line}
                          type="monotone"
                          dataKey={line}
                          stroke={currentPanel.colors[idx]}
                          strokeWidth={2}
                          dot={{ r: 4, fill: currentPanel.colors[idx] }}
                          activeDot={{ r: 6 }}
                          connectNulls
                        />
                      ))}
                    </LineChart>
                  </ResponsiveContainer>
                )}
              </div>

              {/* ── AI Prognosis Sidebar ──────────────────────────────────── */}
              <div className="space-y-4">

                {/* Confidence + Risk Score */}
                <div className="bg-white border border-border rounded-xl p-6">
                  <h3 className="text-lg font-bold text-foreground mb-5">AI Prognosis</h3>

                  {report.latestInsight ? (
                    <>
                      <div className="mb-5">
                        <div className="flex items-center justify-between mb-1">
                          <p className="text-sm font-semibold text-foreground">Confidence Score</p>
                          <span className="text-2xl font-bold text-primary">
                            {Math.round((report.latestInsight.confidence_score ?? 0) * 100)}%
                          </span>
                        </div>
                        <div className="w-full h-2 bg-gray-100 rounded-full">
                          <div
                            className="h-full bg-primary rounded-full transition-all"
                            style={{ width: `${Math.round((report.latestInsight.confidence_score ?? 0) * 100)}%` }}
                          />
                        </div>
                      </div>

                      <div className="mb-5 pt-4 border-t border-border">
                        <p className="text-sm font-semibold text-foreground mb-2">Summary</p>
                        <p className="text-xs text-muted leading-relaxed line-clamp-4">
                          {report.latestInsight.summary}
                        </p>
                      </div>

                      {report.latestInsight.second_opinion && (
                        <div className="pt-4 border-t border-border">
                          <p className="text-sm font-semibold text-foreground mb-2">Recommendations</p>
                          <p className="text-xs text-muted leading-relaxed line-clamp-4">
                            {report.latestInsight.second_opinion}
                          </p>
                        </div>
                      )}
                    </>
                  ) : (
                    <div className="text-center py-6">
                      <p className="text-sm text-muted">No AI insights yet.</p>
                      <p className="text-xs text-muted mt-1">Generate insights from the patient page.</p>
                    </div>
                  )}
                </div>

                {/* Out of Range Alerts */}
                {report.alerts.length > 0 && (
                  <div className="bg-orange-50 border border-orange-200 rounded-xl p-5">
                    <h4 className="text-sm font-bold text-orange-700 mb-3 flex items-center gap-2">
                      <AlertCircle size={16} />
                      OUT-OF-RANGE ALERTS
                    </h4>
                    <div className="space-y-3">
                      {report.alerts.map((alert, idx) => (
                        <div key={idx} className="flex items-start justify-between">
                          <div>
                            <p className={`text-xs font-bold ${alert.severity === 'critical' ? 'text-red-700' : 'text-orange-700'}`}>
                              {alert.biomarker}
                            </p>
                            <p className={`text-xs ${alert.severity === 'critical' ? 'text-red-600' : 'text-orange-600'}`}>
                              {alert.value} ({alert.direction})
                            </p>
                          </div>
                          <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${alert.severity === 'critical'
                              ? 'bg-red-100 text-red-700'
                              : 'bg-orange-100 text-orange-700'
                            }`}>
                            {alert.severity}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Risk Factors from insight */}
                {report.latestInsight?.risks && report.latestInsight.risks.length > 0 && (
                  <div className="bg-white border border-border rounded-xl p-5">
                    <h4 className="text-sm font-bold text-foreground mb-3">Risk Factors</h4>
                    <div className="space-y-2">
                      {report.latestInsight.risks.slice(0, 3).map((risk, idx) => (
                        <div key={idx} className="flex items-start gap-2">
                          <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full flex-shrink-0 mt-0.5 ${STATUS_COLORS[risk.severity] ?? 'bg-gray-100 text-gray-600'
                            }`}>
                            {risk.severity}
                          </span>
                          <p className="text-xs text-foreground">{risk.risk}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* ── Lab History Table ─────────────────────────────────────── */}
              <div className="lg:col-span-3 bg-white border border-border rounded-xl p-6">
                <div className="flex items-center justify-between mb-5">
                  <h3 className="text-lg font-bold text-foreground">Comprehensive Lab History</h3>
                  <span className="text-xs text-muted">{report.labHistory.length} records</span>
                </div>

                {report.labHistory.length === 0 ? (
                  <div className="text-center py-12 bg-gray-50 rounded-xl">
                    <p className="text-sm text-muted">No lab records found for this period.</p>
                    <p className="text-xs text-muted mt-1">Upload and extract lab reports to populate this table.</p>
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="border-b border-border bg-gray-50/50">
                          <th className="px-4 py-3 text-left font-semibold text-foreground text-xs">Date</th>
                          <th className="px-4 py-3 text-left font-semibold text-foreground text-xs">Source File</th>
                          <th className="px-4 py-3 text-left font-semibold text-foreground text-xs">Test</th>
                          <th className="px-4 py-3 text-left font-semibold text-foreground text-xs">Value</th>
                          <th className="px-4 py-3 text-left font-semibold text-foreground text-xs">Reference</th>
                          <th className="px-4 py-3 text-left font-semibold text-foreground text-xs">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border">
                        {report.labHistory.map((item, idx) => (
                          <tr key={idx} className="hover:bg-gray-50/50 transition-colors">
                            <td className="px-4 py-3 text-foreground text-xs">{item.date}</td>
                            <td className="px-4 py-3 text-muted text-xs truncate max-w-[150px]">{item.fileName}</td>
                            <td className="px-4 py-3 font-medium text-foreground text-xs">{item.test}</td>
                            <td className="px-4 py-3 text-foreground text-xs font-semibold">{item.value}</td>
                            <td className="px-4 py-3 text-muted text-xs">{item.referenceRange}</td>
                            <td className="px-4 py-3">
                              <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${STATUS_COLORS[item.status] ?? STATUS_COLORS.unknown
                                }`}>
                                {item.status}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          ) : null}
        </div>
      )}
    </div>
  )
}