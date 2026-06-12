'use client'

import { useState, useEffect, useCallback, use, useRef } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import {
  AlertCircle, Share2, AlertTriangle, TrendingUp, CheckCircle,
  Loader2, ArrowLeft, FileText, Calendar, User, Mail, Phone,
  Plus, Upload, Trash2, Eye, Zap, X, ChevronDown, ChevronUp,
} from 'lucide-react'
import axios, { AxiosError } from 'axios'

// ─── Types ────────────────────────────────────────────────────────────────────

type TabType = 'overview' | 'uploads' | 'extractions' | 'insights'

interface Patient {
  id: string
  first_name: string
  last_name: string
  age: number
  gender: string
  email: string
  contact: string
  created_at: string
}

interface UploadRecord {
  id: string
  file_name: string
  mime_type: string
  created_at: string
}

interface Extraction {
  id: string
  upload_id: string
  raw_text: string
  structured_json: any
  created_at: string
  uploads: { file_name: string }
}

interface Insight {
  id: string
  summary: string
  risks: { risk: string; severity: string; explanation: string }[]
  drug_interactions: { drug1: string; drug2: string; interaction: string; severity: string }[]
  second_opinion: string
  confidence_score: number
  created_at: string
  extractions: { uploads: { file_name: string } }
}

// ─── Constants ────────────────────────────────────────────────────────────────

const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:5000'

const getToken = (): string | null => {
  const match = document.cookie.match(/(?:^|;\s*)auth_token=([^;]+)/)
  return match ? decodeURIComponent(match[1]) : null
}

const authHeaders = () => ({ Authorization: `Bearer ${getToken()}` })

const SEVERITY_COLORS: Record<string, string> = {
  low: 'bg-green-100 text-green-700',
  medium: 'bg-yellow-100 text-yellow-700',
  high: 'bg-orange-100 text-orange-700',
  critical: 'bg-red-100 text-red-700',
  mild: 'bg-green-100 text-green-700',
  moderate: 'bg-yellow-100 text-yellow-700',
  severe: 'bg-red-100 text-red-700',
}

const TABS: { id: TabType; label: string; icon: React.ReactNode }[] = [
  { id: 'overview', label: 'Overview', icon: <User size={18} /> },
  { id: 'uploads', label: 'Uploaded Documents', icon: <FileText size={18} /> },
  { id: 'extractions', label: 'Data Extractions', icon: <TrendingUp size={18} /> },
  { id: 'insights', label: 'AI Insights', icon: <AlertTriangle size={18} /> },
]

// ─── Component ────────────────────────────────────────────────────────────────

export default function PatientDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params)
  const router = useRouter()

  const [activeTab, setActiveTab] = useState<TabType>('overview')
  const [patient, setPatient] = useState<Patient | null>(null)
  const [uploads, setUploads] = useState<UploadRecord[]>([])
  const [extractions, setExtractions] = useState<Extraction[]>([])
  const [insights, setInsights] = useState<Insight[]>([])

  const [isLoading, setIsLoading] = useState(true)
  const [uploading, setUploading] = useState(false)
  const [extractingId, setExtractingId] = useState<string | null>(null)
  const [generatingId, setGeneratingId] = useState<string | null>(null)
  const [deletingId, setDeletingId] = useState<string | null>(null)

  const [error, setError] = useState('')
  const [tabError, setTabError] = useState('')

  const fileInputRef = useRef<HTMLInputElement>(null)

  // ─── Auth guard ────────────────────────────────────────────────────────────

  const guardedRequest = useCallback(async <T,>(fn: () => Promise<T>): Promise<T | null> => {
    try {
      return await fn()
    } catch (err) {
      if (err instanceof AxiosError && err.response?.status === 401) {
        document.cookie = 'auth_token=; path=/; max-age=0'
        router.replace('/login')
      }
      throw err
    }
  }, [router])



  // ─── Fetch patient ─────────────────────────────────────────────────────────

  const fetchPatient = useCallback(async () => {
    const token = getToken()
    if (!token) { router.replace('/login'); return }

    try {
      setIsLoading(true)
      const { data } = await axios.get<Patient>(`${API_BASE}/api/patients/${id}`, {
        headers: authHeaders(),
      })
      setPatient(data)
    } catch (err) {
      if (err instanceof AxiosError) {
        if (err.response?.status === 401) { router.replace('/login'); return }
        setError(err.response?.data?.message ?? 'Patient not found.')
      }
    } finally {
      setIsLoading(false)
    }
  }, [id, router])

  // ─── Fetch uploads ─────────────────────────────────────────────────────────

  const fetchUploads = useCallback(async () => {
    setTabError('')
    try {
      await guardedRequest(async () => {
        const { data } = await axios.get(`${API_BASE}/api/uploads/${id}`, {
          headers: authHeaders(),
        })
        setUploads(data)
      })
    } catch (err) {
      if (err instanceof AxiosError)
        setTabError(err.response?.data?.message ?? 'Failed to load uploads.')
    }
  }, [id, guardedRequest])

  // ─── Fetch extractions ────────────────────────────────────────────────────

  const fetchExtractions = useCallback(async () => {
    setTabError('')
    try {
      await guardedRequest(async () => {
        const { data } = await axios.get(`${API_BASE}/api/uploads/${id}/extractions`, {
          headers: authHeaders(),
        })
        setExtractions(data)
      })
    } catch (err) {
      if (err instanceof AxiosError)
        setTabError(err.response?.data?.message ?? 'Failed to load extractions.')
    }
  }, [id, guardedRequest])

  // ─── Fetch insights ───────────────────────────────────────────────────────

  const fetchInsights = useCallback(async () => {
    setTabError('')
    try {
      await guardedRequest(async () => {
        const { data } = await axios.get(`${API_BASE}/api/uploads/${id}/insights`, {
          headers: authHeaders(),
        })
        setInsights(data)
      })
    } catch (err) {
      if (err instanceof AxiosError)
        setTabError(err.response?.data?.message ?? 'Failed to load insights.')
    }
  }, [id, guardedRequest])

  // ─── Load on tab switch ───────────────────────────────────────────────────

  useEffect(() => { fetchPatient() }, [fetchPatient])

  useEffect(() => {
    if (activeTab === 'uploads') fetchUploads()
    if (activeTab === 'extractions') fetchExtractions()
    if (activeTab === 'insights') fetchInsights()
  }, [activeTab, fetchUploads, fetchExtractions, fetchInsights])

  // ─── Upload file ──────────────────────────────────────────────────────────

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return

    setUploading(true)
    setTabError('')

    try {
      const form = new FormData()
      form.append('file', file)

      const token = getToken()
      if (!token) {
        setTabError('Authentication required.')
        setUploading(false)
        return
      }

      await guardedRequest(() =>
        axios.post(`${API_BASE}/api/uploads/${id}`, form, {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        })
      )
      await fetchUploads()
    } catch (err) {
      if (err instanceof AxiosError)
        setTabError(err.response?.data?.message ?? 'Upload failed.')
    } finally {
      setUploading(false)
      if (fileInputRef.current) fileInputRef.current.value = ''
    }
  }

  // ─── Delete upload ────────────────────────────────────────────────────────

  const handleDelete = async (uploadId: string) => {
    if (!confirm('Delete this file and all its extractions/insights?')) return
    setDeletingId(uploadId)
    try {
      await guardedRequest(() =>
        axios.delete(`${API_BASE}/api/uploads/${id}/${uploadId}`, {
          headers: authHeaders(),
        })
      )
      setUploads((prev) => prev.filter((u) => u.id !== uploadId))
    } catch (err) {
      if (err instanceof AxiosError)
        setTabError(err.response?.data?.message ?? 'Delete failed.')
    } finally {
      setDeletingId(null)
    }
  }

  // ─── View file ────────────────────────────────────────────────────────────

  const handleViewFile = async (uploadId: string) => {
    try {
      const { data } = await axios.get(`${API_BASE}/api/uploads/${id}/${uploadId}/url`, {
        headers: authHeaders(),
      })
      window.open(data.url, '_blank')
    } catch {
      setTabError('Failed to get file URL.')
    }
  }

  // ─── Extract ──────────────────────────────────────────────────────────────

  const handleExtract = async (uploadId: string) => {
    setExtractingId(uploadId)
    setTabError('')
    try {
      await guardedRequest(() =>
        axios.post(`${API_BASE}/api/uploads/${id}/${uploadId}/extract`, {}, {
          headers: authHeaders(),
        })
      )
      await fetchExtractions()
      setActiveTab('extractions')
    } catch (err) {
      if (err instanceof AxiosError)
        setTabError(err.response?.data?.message ?? 'Extraction failed.')
    } finally {
      setExtractingId(null)
    }
  }

  // ─── Generate insights ────────────────────────────────────────────────────

  const handleGenerateInsights = async (extractionId: string) => {
    setGeneratingId(extractionId)
    setTabError('')
    try {
      await guardedRequest(() =>
        axios.post(`${API_BASE}/api/uploads/${id}/${extractionId}/insights`, {}, {
          headers: authHeaders(),
        })
      )
      await fetchInsights()
      setActiveTab('insights')
    } catch (err) {
      if (err instanceof AxiosError)
        setTabError(err.response?.data?.message ?? 'Insight generation failed.')
    } finally {
      setGeneratingId(null)
    }
  }

  // ─── Loading / Error ──────────────────────────────────────────────────────

  if (isLoading) {
    return (
      <div className="min-h-[80vh] flex items-center justify-center">
        <div className="text-center">
          <Loader2 className="w-10 h-10 animate-spin text-primary mx-auto mb-4" />
          <p className="text-muted text-lg font-medium">Retrieving Clinical Data...</p>
        </div>
      </div>
    )
  }

  if (error || !patient) {
    return (
      <div className="p-8">
        <div className="bg-red-50 border border-red-200 text-red-600 p-12 rounded-2xl text-center max-w-2xl mx-auto">
          <AlertCircle className="w-16 h-16 mx-auto mb-6 opacity-80" />
          <h2 className="text-2xl font-bold mb-3">Patient Record Missing</h2>
          <p className="mb-8 opacity-90">{error || 'Record does not exist.'}</p>
          <Link href="/patients" className="inline-flex items-center gap-2 bg-red-600 text-white px-6 py-3 rounded-xl font-bold hover:bg-red-700">
            <ArrowLeft size={18} /> Return to Registry
          </Link>
        </div>
      </div>
    )
  }

  const fullName = `${patient.first_name} ${patient.last_name}`

  // ─── Render ───────────────────────────────────────────────────────────────

  return (
    <div className="p-8 space-y-8">

      {/* Breadcrumb */}
      <div className="flex items-center gap-2 text-sm font-medium text-muted">
        <Link href="/patients" className="hover:text-primary transition-colors">Registry</Link>
        <span className="opacity-40">/</span>
        <span className="text-foreground">{fullName}</span>
      </div>

      {/* Patient Header */}
      <div className="bg-white border border-border rounded-2xl p-8 shadow-sm">
        <div className="flex flex-col xl:flex-row xl:items-center gap-8">
          <div className="relative group">
            <div className="w-32 h-32 bg-gradient-to-br from-primary to-blue-700 rounded-3xl flex-shrink-0 flex items-center justify-center text-white text-5xl font-bold shadow-xl transition-transform group-hover:scale-105 duration-300">
              {patient.first_name.charAt(0)}{patient.last_name?.charAt(0) ?? ''}
            </div>
            <div className="absolute -bottom-2 -right-2 w-10 h-10 bg-green-500 border-4 border-white rounded-full shadow-lg flex items-center justify-center">
              <CheckCircle size={16} className="text-white" />
            </div>
          </div>

          <div className="flex-1">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
              <div>
                <h1 className="text-4xl font-black text-foreground tracking-tight mb-2">{fullName}</h1>
                <div className="flex items-center gap-3 text-sm flex-wrap">
                  <span className="bg-blue-50 text-primary font-bold px-3 py-1 rounded-full border border-blue-100">
                    ID: {String(patient.id).slice(0, 8).toUpperCase()}
                  </span>
                  <span className="text-muted font-medium flex items-center gap-1.5">
                    <Calendar size={14} /> Registered {new Date(patient.created_at).toLocaleDateString()}
                  </span>
                </div>
              </div>
              <div className="flex gap-3">
                <input ref={fileInputRef} type="file" accept=".pdf,image/*" className="hidden" onChange={handleUpload} />
                <button
                  onClick={() => { setActiveTab('uploads'); fileInputRef.current?.click() }}
                  disabled={uploading}
                  className="bg-primary hover:opacity-90 text-white font-bold py-3 px-6 rounded-xl transition-all shadow-lg flex items-center gap-2 disabled:opacity-70"
                >
                  {uploading ? <Loader2 size={18} className="animate-spin" /> : <Plus size={18} />}
                  New Upload
                </button>
                <button className="border border-border hover:bg-gray-50 text-foreground font-bold py-3 px-4 rounded-xl">
                  <Share2 size={18} />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <StatCard icon={<User size={18} />} label="Age / Gender" value={`${patient.age}Y • ${patient.gender}`} />
              <StatCard icon={<Mail size={18} />} label="Email" value={patient.email || 'None'} truncate />
              <StatCard icon={<Phone size={18} />} label="Contact" value={patient.contact || 'None'} />
              <StatCard icon={<FileText size={18} />} label="Docs" value={`${uploads.length} Uploaded`} />
            </div>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-2 p-1.5 bg-gray-100/80 rounded-2xl w-fit overflow-x-auto">
        {TABS.map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={`flex items-center gap-2 px-6 py-3 rounded-xl font-bold text-sm transition-all whitespace-nowrap ${activeTab === tab.id ? 'bg-white text-primary shadow-sm' : 'text-muted hover:text-foreground'
              }`}
          >
            {tab.icon} {tab.label}
          </button>
        ))}
      </div>

      {/* Tab Error */}
      {tabError && (
        <div className="flex items-center justify-between p-4 bg-red-50 border border-red-200 text-red-600 rounded-xl text-sm">
          <span>{tabError}</span>
          <button onClick={() => setTabError('')}><X size={16} /></button>
        </div>
      )}

      {/* ── Overview Tab ─────────────────────────────────────────────────── */}
      {activeTab === 'overview' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          <div className="lg:col-span-2">
            <div className="bg-gradient-to-r from-blue-600 to-primary p-8 rounded-3xl text-white shadow-xl">
              <div className="flex items-center gap-3 mb-4">
                <div className="p-2 bg-white/20 rounded-lg"><AlertTriangle size={24} /></div>
                <h2 className="text-xl font-bold">Initial AI Analysis Pending</h2>
              </div>
              <p className="text-white/80 leading-relaxed mb-6">
                Upload a medical document to begin automated data extraction and risk analysis for{' '}
                <span className="font-bold">{patient.first_name}</span>.
              </p>
              <button
                onClick={() => { setActiveTab('uploads'); fileInputRef.current?.click() }}
                className="bg-white text-primary font-black py-3 px-8 rounded-xl hover:bg-blue-50 transition-colors shadow-lg"
              >
                Begin Upload Process
              </button>
            </div>
          </div>
          <div className="bg-white border border-border rounded-3xl p-8 shadow-sm h-fit">
            <h3 className="text-lg font-bold text-foreground mb-6">Recent Activity</h3>
            <div className="flex gap-4">
              <div className="w-2 h-2 bg-blue-500 rounded-full mt-2 flex-shrink-0" />
              <div>
                <p className="text-sm font-bold text-foreground">Record Created</p>
                <p className="text-xs text-muted">Initial registration by doctor.</p>
                <p className="text-[10px] text-muted mt-1 uppercase font-bold">
                  {new Date(patient.created_at).toLocaleDateString()}
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── Uploads Tab ──────────────────────────────────────────────────── */}
      {activeTab === 'uploads' && (
        <div className="bg-white border border-border rounded-2xl shadow-sm overflow-hidden">
          <div className="p-6 border-b border-border flex items-center justify-between">
            <h2 className="text-lg font-bold text-foreground">Medical Documents</h2>
            <button
              onClick={() => fileInputRef.current?.click()}
              disabled={uploading}
              className="bg-primary text-white font-bold py-2 px-4 rounded-lg flex items-center gap-2 text-sm hover:opacity-90 disabled:opacity-70"
            >
              {uploading ? <Loader2 size={16} className="animate-spin" /> : <Upload size={16} />}
              {uploading ? 'Uploading...' : 'Upload File'}
            </button>
          </div>

          {uploads.length === 0 ? (
            <div className="p-16 text-center">
              <FileText className="w-12 h-12 text-muted mx-auto mb-4" />
              <p className="font-semibold text-foreground mb-1">No documents uploaded</p>
              <p className="text-sm text-muted mb-4">Upload lab reports, prescriptions, or clinical notes.</p>
              <button onClick={() => fileInputRef.current?.click()} className="text-primary font-bold hover:underline text-sm">
                Upload First Document
              </button>
            </div>
          ) : (
            <div className="divide-y divide-border">
              {uploads.map((upload) => (
                <div key={upload.id} className="flex items-center justify-between p-5 hover:bg-gray-50 transition-colors">
                  <div className="flex items-center gap-4">
                    <div className="w-10 h-10 bg-blue-50 rounded-lg flex items-center justify-center">
                      <FileText size={20} className="text-primary" />
                    </div>
                    <div>
                      <p className="font-semibold text-foreground text-sm">{upload.file_name}</p>
                      <p className="text-xs text-muted">
                        {upload.mime_type} • {new Date(upload.created_at).toLocaleDateString()}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => handleViewFile(upload.id)}
                      className="p-2 hover:bg-gray-100 rounded-lg text-muted hover:text-primary transition-colors"
                      title="View file"
                    >
                      <Eye size={16} />
                    </button>
                    <button
                      onClick={() => handleExtract(upload.id)}
                      disabled={extractingId === upload.id}
                      className="flex items-center gap-1.5 px-3 py-1.5 bg-blue-50 text-primary font-bold rounded-lg text-xs hover:bg-blue-100 disabled:opacity-60 transition-colors"
                    >
                      {extractingId === upload.id
                        ? <><Loader2 size={12} className="animate-spin" /> Extracting...</>
                        : <><Zap size={12} /> Extract</>
                      }
                    </button>
                    <button
                      onClick={() => handleDelete(upload.id)}
                      disabled={deletingId === upload.id}
                      className="p-2 hover:bg-red-50 rounded-lg text-muted hover:text-red-600 transition-colors"
                      title="Delete"
                    >
                      {deletingId === upload.id
                        ? <Loader2 size={16} className="animate-spin" />
                        : <Trash2 size={16} />
                      }
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ── Extractions Tab ───────────────────────────────────────────────── */}
      {activeTab === 'extractions' && (
        <div className="space-y-4">
          {extractions.length === 0 ? (
            <EmptyTab
              icon={<TrendingUp size={32} className="text-muted" />}
              label="No extractions yet"
              description="Upload a document and click Extract to pull clinical data."
              action={() => setActiveTab('uploads')}
              actionLabel="Go to Uploads"
            />
          ) : (
            extractions.map((ext) => (
              <ExtractionCard
                key={ext.id}
                extraction={ext}
                onGenerateInsights={() => handleGenerateInsights(ext.id)}
                isGenerating={generatingId === ext.id}
              />
            ))
          )}
        </div>
      )}

      {/* ── Insights Tab ──────────────────────────────────────────────────── */}
      {activeTab === 'insights' && (
        <div className="space-y-4">
          {insights.length === 0 ? (
            <EmptyTab
              icon={<AlertTriangle size={32} className="text-muted" />}
              label="No AI insights yet"
              description="Extract data from a document first, then generate AI insights."
              action={() => setActiveTab('extractions')}
              actionLabel="Go to Extractions"
            />
          ) : (
            insights.map((insight) => (
              <InsightCard key={insight.id} insight={insight} />
            ))
          )}
        </div>
      )}
    </div>
  )
}

// ─── Sub-components ───────────────────────────────────────────────────────────

function StatCard({ icon, label, value, truncate = false }: {
  icon: React.ReactNode; label: string; value: string; truncate?: boolean
}) {
  return (
    <div className="flex items-center gap-3 p-3 bg-gray-50 rounded-xl border border-gray-100">
      <div className="p-2 bg-white rounded-lg shadow-sm text-primary flex-shrink-0">{icon}</div>
      <div className="min-w-0">
        <p className="text-[10px] font-bold text-muted uppercase">{label}</p>
        <p className={`text-sm font-bold text-foreground ${truncate ? 'truncate' : ''}`}>{value}</p>
      </div>
    </div>
  )
}

function EmptyTab({ icon, label, description, action, actionLabel }: {
  icon: React.ReactNode; label: string; description: string; action: () => void; actionLabel: string
}) {
  return (
    <div className="bg-white border border-border rounded-3xl p-24 text-center shadow-sm">
      <div className="max-w-xs mx-auto">
        <div className="w-20 h-20 bg-gray-50 rounded-full flex items-center justify-center mx-auto mb-6">{icon}</div>
        <h3 className="text-xl font-bold text-foreground mb-2">{label}</h3>
        <p className="text-sm text-muted mb-8">{description}</p>
        <button onClick={action} className="bg-primary text-white font-bold py-3 px-8 rounded-xl shadow-md hover:opacity-90">
          {actionLabel}
        </button>
      </div>
    </div>
  )
}

function ExtractionCard({ extraction, onGenerateInsights, isGenerating }: {
  extraction: Extraction; onGenerateInsights: () => void; isGenerating: boolean
}) {
  const [expanded, setExpanded] = useState(false)
  const data = extraction.structured_json

  return (
    <div className="bg-white border border-border rounded-2xl shadow-sm overflow-hidden">
      <div className="flex items-center justify-between p-6 cursor-pointer" onClick={() => setExpanded(!expanded)}>
        <div>
          <p className="font-bold text-foreground">{extraction.uploads?.file_name ?? 'Document'}</p>
          <p className="text-xs text-muted mt-1">
            {data?.document_type ?? 'Document'} • Extracted {new Date(extraction.created_at).toLocaleDateString()}
          </p>
        </div>
        <div className="flex items-center gap-3">
          <button
            onClick={(e) => { e.stopPropagation(); onGenerateInsights() }}
            disabled={isGenerating}
            className="flex items-center gap-1.5 px-4 py-2 bg-primary text-white font-bold rounded-lg text-xs hover:opacity-90 disabled:opacity-60"
          >
            {isGenerating
              ? <><Loader2 size={12} className="animate-spin" /> Generating...</>
              : <><Zap size={12} /> Generate Insights</>
            }
          </button>
          {expanded ? <ChevronUp size={20} className="text-muted" /> : <ChevronDown size={20} className="text-muted" />}
        </div>
      </div>

      {expanded && data && (
        <div className="border-t border-border p-6 space-y-6 bg-gray-50">

          {/* Medications */}
          {data.medications?.length > 0 && (
            <div>
              <h4 className="text-xs font-bold text-muted uppercase mb-3">Medications</h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {data.medications.map((med: any, i: number) => (
                  <div key={i} className="bg-white p-3 rounded-xl border border-border">
                    <p className="font-bold text-sm text-foreground">{med.name}</p>
                    <p className="text-xs text-muted">{med.dosage} • {med.frequency}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Lab Results */}
          {data.lab_results?.length > 0 && (
            <div>
              <h4 className="text-xs font-bold text-muted uppercase mb-3">Lab Results</h4>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-left text-xs text-muted">
                      <th className="pb-2 font-bold">Test</th>
                      <th className="pb-2 font-bold">Value</th>
                      <th className="pb-2 font-bold">Reference</th>
                      <th className="pb-2 font-bold">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {data.lab_results.map((lab: any, i: number) => (
                      <tr key={i}>
                        <td className="py-2 font-medium text-foreground">{lab.test}</td>
                        <td className="py-2 text-foreground">{lab.value} {lab.unit}</td>
                        <td className="py-2 text-muted">{lab.reference_range}</td>
                        <td className="py-2">
                          <span className={`px-2 py-0.5 rounded text-xs font-bold ${SEVERITY_COLORS[lab.status] ?? 'bg-gray-100 text-gray-700'}`}>
                            {lab.status}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Raw text fallback */}
          {!data.medications?.length && !data.lab_results?.length && (
            <pre className="text-xs text-muted whitespace-pre-wrap bg-white p-4 rounded-xl border border-border">
              {extraction.raw_text}
            </pre>
          )}
        </div>
      )}
    </div>
  )
}

function InsightCard({ insight }: { insight: Insight }) {
  const [expanded, setExpanded] = useState(false)

  return (
    <div className="bg-white border border-border rounded-2xl shadow-sm overflow-hidden">
      <div className="flex items-center justify-between p-6 cursor-pointer" onClick={() => setExpanded(!expanded)}>
        <div className="flex-1 mr-4">
          <div className="flex items-center gap-3 mb-2">
            <div className="p-1.5 bg-primary/10 rounded-lg"><Zap size={16} className="text-primary" /></div>
            <p className="font-bold text-foreground text-sm">
              {insight.extractions?.uploads?.file_name ?? 'AI Insight'}
            </p>
            {(insight.confidence_score !== null && insight.confidence_score !== undefined) && (
              <span className="text-xs font-bold bg-green-100 text-green-700 px-2 py-0.5 rounded-full">
                {Math.round(insight.confidence_score * 100)}% confidence
              </span>
            )}
          </div>
          <p className="text-sm text-muted line-clamp-2">{insight.summary}</p>
        </div>
        {expanded ? <ChevronUp size={20} className="text-muted flex-shrink-0" /> : <ChevronDown size={20} className="text-muted flex-shrink-0" />}
      </div>

      {expanded && (
        <div className="border-t border-border p-6 bg-gray-50 space-y-6">

          {/* Summary */}
          <div>
            <h4 className="text-xs font-bold text-muted uppercase mb-2">Clinical Summary</h4>
            <p className="text-sm text-foreground leading-relaxed">{insight.summary}</p>
          </div>

          {/* Risks */}
          {insight.risks?.length > 0 && (
            <div>
              <h4 className="text-xs font-bold text-muted uppercase mb-3">Risk Factors</h4>
              <div className="space-y-2">
                {insight.risks.map((r, i) => (
                  <div key={i} className="flex items-start gap-3 bg-white p-3 rounded-xl border border-border">
                    <span className={`px-2 py-0.5 rounded text-xs font-bold flex-shrink-0 ${SEVERITY_COLORS[r.severity] ?? 'bg-gray-100 text-gray-700'}`}>
                      {r.severity}
                    </span>
                    <div>
                      <p className="font-bold text-sm text-foreground">{r.risk}</p>
                      <p className="text-xs text-muted">{r.explanation}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Drug Interactions */}
          {insight.drug_interactions?.length > 0 && (
            <div>
              <h4 className="text-xs font-bold text-muted uppercase mb-3">Drug Interactions</h4>
              <div className="space-y-2">
                {insight.drug_interactions.map((d, i) => (
                  <div key={i} className="bg-white p-3 rounded-xl border border-border">
                    <div className="flex items-center gap-2 mb-1">
                      <span className="font-bold text-sm text-foreground">{d.drug1}</span>
                      <span className="text-muted">+</span>
                      <span className="font-bold text-sm text-foreground">{d.drug2}</span>
                      <span className={`ml-auto px-2 py-0.5 rounded text-xs font-bold ${SEVERITY_COLORS[d.severity] ?? 'bg-gray-100 text-gray-700'}`}>
                        {d.severity}
                      </span>
                    </div>
                    <p className="text-xs text-muted">{d.interaction}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Second Opinion */}
          {insight.second_opinion && (
            <div>
              <h4 className="text-xs font-bold text-muted uppercase mb-2">Recommendations</h4>
              <p className="text-sm text-foreground leading-relaxed bg-blue-50 p-4 rounded-xl border border-blue-100">
                {insight.second_opinion}
              </p>
            </div>
          )}
        </div>
      )}
    </div>
  )
}