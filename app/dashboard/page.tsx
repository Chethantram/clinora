'use client'

import { useState, useEffect, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import {
  Users, AlertTriangle, Calendar, Zap, Eye,
  Loader2, Plus, X, Clock, Mail, AlertCircle, Check
} from 'lucide-react'
import axios, { AxiosError } from 'axios'

// ─── Types ────────────────────────────────────────────────────────────────────

interface Doctor {
  id: string
  email: string
  name: string
  specialization: string
  createdAt: string
}

interface RecentPatient {
  id: string
  initials: string
  name: string
  age: number
  gender: string
  registeredAt: string
}

interface Appointment {
  id: string
  title: string
  scheduledAt: string
  patientName: string
}

interface Activity {
  id: string
  icon: string
  title: string
  detail: string
  time: string
}

interface LatestInsight {
  id: string
  summary: string
  confidence_score: number
  patientName: string | null
  topRisk: { risk: string; severity: string } | null
}

interface DashboardData {
  metrics: {
    totalPatients: number
    highRiskCount: number
    upcomingAppointments: number
  }
  recentPatients: RecentPatient[]
  upcomingAppointments: Appointment[]
  recentActivity: Activity[]
  latestInsight: LatestInsight | null
}

interface PatientOption {
  id: string
  first_name: string
  last_name: string
  email: string
}

// ─── Constants ────────────────────────────────────────────────────────────────

const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:5000'

const getToken = (): string | null => {
  if (typeof document === 'undefined') return null
  const match = document.cookie.match(/(?:^|;\s*)auth_token=([^;]+)/)
  return match ? decodeURIComponent(match[1]) : null
}

const authHeaders = () => ({ Authorization: `Bearer ${getToken()}` })

const COMMON_REQUIREMENTS = [
  'Fast for 8 hours before appointment',
  'Bring previous medical records',
  'Bring current medication list',
  'Bring insurance card',
  'Arrive 10 minutes early',
  'Bring referral letter',
]

// ─── Component ────────────────────────────────────────────────────────────────

export default function DashboardPage() {
  const router = useRouter()

  const [doctor, setDoctor] = useState<Doctor | null>(null)
  const [dashboard, setDashboard] = useState<DashboardData | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  // Appointment modal
  const [showModal, setShowModal] = useState(false)
  const [patients, setPatients] = useState<PatientOption[]>([])
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [apptError, setApptError] = useState('')
  const [reqInput, setReqInput] = useState('')
  const [apptForm, setApptForm] = useState({
    patient_id: '',
    title: '',
    notes: '',
    scheduled_at: '',
    location: '',
    duration_minutes: 30,
    requirements: [],
  })

  // ─── Auth guard ─────────────────────────────────────────────────────────────

  const guard = useCallback((err: unknown) => {
    if (err instanceof AxiosError && err.response?.status === 401) {
      document.cookie = 'auth_token=; path=/; max-age=0'
      router.replace('/login')
      return true
    }
    return false
  }, [router])

  // ─── Fetch doctor profile ────────────────────────────────────────────────────

  const fetchProfile = useCallback(async () => {
    const token = getToken()
    if (!token) { router.replace('/login'); return }

    try {
      const { data } = await axios.get<{ doctor: Doctor }>(`${API_BASE}/api/auth/me`, {
        headers: authHeaders(),
      })
      setDoctor(data.doctor)
    } catch (err) {
      if (guard(err)) return
      setError('Failed to load profile.')
    }
  }, [router, guard])

  // ─── Fetch dashboard data ────────────────────────────────────────────────────

  const fetchDashboard = useCallback(async () => {
    try {
      const { data } = await axios.get<DashboardData>(`${API_BASE}/api/dashboard`, {
        headers: authHeaders(),
      })
      console.log('Dashboard data:', data)
      setDashboard(data)
    } catch (err) {
      if (guard(err)) return
      setError('Failed to load dashboard data.')
    }
  }, [guard])

  // ─── Fetch patients for appointment modal ─────────────────────────────────

  const fetchPatients = useCallback(async () => {
    try {
      const { data } = await axios.get<PatientOption[]>(`${API_BASE}/api/patients`, {
        headers: authHeaders(),
      })
      setPatients(data)
    } catch {
      // non-critical
    }
  }, [])

  useEffect(() => {
    const init = async () => {
      setIsLoading(true)
      await Promise.all([fetchProfile(), fetchDashboard()])
      setIsLoading(false)
    }
    init()
  }, [fetchProfile, fetchDashboard])

  // ─── Create appointment ──────────────────────────────────────────────────────

  const handleCreateAppointment = async (e: React.FormEvent) => {
    e.preventDefault()
    setApptError('')
    setIsSubmitting(true)

    try {
      await axios.post(`${API_BASE}/api/dashboard/appointments`, apptForm, {
        headers: authHeaders(),
      })
      setShowModal(false)
      setApptForm({
        patient_id: '',
        title: '',
        notes: '',
        scheduled_at: '',
        location: '',
        duration_minutes: 30,
        requirements: [],
      })
      setReqInput('')
      await fetchDashboard() // refresh metrics + upcoming list
    } catch (err) {
      if (err instanceof AxiosError)
        setApptError(err.response?.data?.message ?? 'Failed to create appointment.')
    } finally {
      setIsSubmitting(false)
    }
  }

  const openModal = () => {
    fetchPatients()
    setShowModal(true)
  }

  // ─── Requirements helpers ─────────────────────────────────────────────────

  const addRequirement = (req: string) => {
    if (!req.trim() || apptForm.requirements.includes(req.trim())) return
    setApptForm((f) => ({ ...f, requirements: [...f.requirements, req.trim()] }))
    setReqInput('')
  }

  const removeRequirement = (req: string) => {
    setApptForm((f) => ({ ...f, requirements: f.requirements.filter((r) => r !== req) }))
  }

  // ─── Loading ──────────────────────────────────────────────────────────────

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="flex flex-col items-center gap-3">
          <Loader2 className="w-10 h-10 animate-spin text-primary" />
          <p className="text-muted text-sm">Loading clinical overview...</p>
        </div>
      </div>
    )
  }

  if (error) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="text-center">
          <p className="text-red-600 font-medium mb-3">{error}</p>
          <button onClick={() => window.location.reload()} className="text-primary hover:underline text-sm">
            Try again
          </button>
        </div>
      </div>
    )
  }

  const today = new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
  const m = dashboard?.metrics

  // ─── Render ───────────────────────────────────────────────────────────────

  return (
    <div className="p-8">

      {/* Welcome */}
      <div className="mb-8 flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold text-foreground mb-2">
            Welcome back, {doctor?.name ?? 'Doctor'}
          </h1>
          <p className="text-base text-muted">
            Clinical overview for {today}
            {doctor?.specialization && ` • ${doctor.specialization}`}
          </p>
        </div>
        <button
          onClick={openModal}
          className="bg-primary hover:opacity-90 text-white font-semibold py-3 px-6 rounded-lg flex items-center gap-2"
        >
          <Plus size={20} /> New Appointment
        </button>
      </div>

      {/* Metrics */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
        <MetricCard
          label="Total Patients"
          value={m?.totalPatients?.toLocaleString() ?? '—'}
          trend="All registered patients"
          trendColor="text-green-600"
          icon={<Users className="text-primary" size={28} />}
        />
        <MetricCard
          label="High-Risk Patients"
          value={m?.highRiskCount?.toString() ?? '—'}
          trend={m?.highRiskCount ? 'Attention Required' : 'No critical risks'}
          trendColor={m?.highRiskCount ? 'text-red-600' : 'text-green-600'}
          icon={<AlertTriangle className="text-red-600" size={28} />}
        />
        <MetricCard
          label="Upcoming Appointments"
          value={m?.upcomingAppointments?.toString() ?? '—'}
          trend="Next 24 hours"
          trendColor="text-muted"
          icon={<Calendar className="text-orange-600" size={28} />}
        />
      </div>

      {/* Content Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">

        {/* Recent Patients */}
        <div className="lg:col-span-2 bg-white border border-border rounded-lg p-6">
          <div className="flex items-center justify-between mb-6">
            <h2 className="text-xl font-bold text-foreground">Recent Patients</h2>
            <Link href="/patients" className="text-primary hover:underline text-sm font-medium">
              View All
            </Link>
          </div>

          {!dashboard?.recentPatients?.length ? (
            <div className="text-center py-12">
              <Users className="w-10 h-10 text-muted mx-auto mb-3" />
              <p className="text-muted text-sm">No patients yet.</p>
              <Link href="/patients" className="text-primary text-sm font-bold hover:underline mt-2 inline-block">
                Add your first patient
              </Link>
            </div>
          ) : (
            <div className="space-y-3">
              {dashboard.recentPatients.map((patient) => (
                <Link
                  key={patient.id}
                  href={`/patients/${patient.id}`}
                  className="flex items-center justify-between p-4 border border-border rounded-lg hover:bg-gray-50 transition-colors"
                >
                  <div className="flex items-center gap-4">
                    <div className="w-10 h-10 bg-blue-100 rounded-full flex items-center justify-center font-semibold text-primary text-sm">
                      {patient.initials}
                    </div>
                    <div>
                      <p className="font-semibold text-foreground text-sm">{patient.name}</p>
                      <p className="text-xs text-muted">
                        Age {patient.age} • {patient.gender} • Registered {new Date(patient.registeredAt).toLocaleDateString()}
                      </p>
                    </div>
                  </div>
                  <Eye size={16} className="text-muted" />
                </Link>
              ))}
            </div>
          )}
        </div>

        {/* Right Column */}
        <div className="space-y-6">

          {/* Upcoming Appointments */}
          <div className="bg-white border border-border rounded-lg p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-bold text-foreground">Upcoming (24h)</h2>
              <button onClick={openModal} className="text-primary hover:underline text-xs font-bold">
                + Add
              </button>
            </div>

            {!dashboard?.upcomingAppointments?.length ? (
              <div className="text-center py-6">
                <Calendar className="w-8 h-8 text-muted mx-auto mb-2" />
                <p className="text-muted text-xs">No appointments in next 24h</p>
              </div>
            ) : (
              <div className="space-y-3">
                {dashboard.upcomingAppointments.map((appt) => (
                  <div key={appt.id} className="flex items-start gap-3 p-3 bg-gray-50 rounded-lg border border-border">
                    <div className="p-1.5 bg-orange-100 rounded-lg flex-shrink-0">
                      <Clock size={14} className="text-orange-600" />
                    </div>
                    <div className="min-w-0">
                      <p className="font-semibold text-foreground text-sm truncate">{appt.title}</p>
                      <p className="text-xs text-muted">{appt.patientName}</p>
                      <p className="text-xs text-muted mt-0.5">
                        {new Date(appt.scheduledAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Recent Activity */}
          <div className="bg-white border border-border rounded-lg p-6">
            <h2 className="text-lg font-bold text-foreground mb-4">Recent Activity</h2>

            {!dashboard?.recentActivity?.length ? (
              <p className="text-muted text-xs text-center py-4">No activity yet</p>
            ) : (
              <div className="space-y-4">
                {dashboard.recentActivity.map((activity) => (
                  <div key={activity.id} className="flex gap-3 pb-3 border-b border-border last:border-b-0">
                    <span className="text-xl">{activity.icon}</span>
                    <div>
                      <p className="font-semibold text-foreground text-sm">{activity.title}</p>
                      <p className="text-xs text-muted">{activity.detail}</p>
                      <p className="text-xs text-muted mt-0.5">{activity.time}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* AI Insight */}
          {dashboard?.latestInsight ? (
            <div className="bg-primary text-white rounded-lg p-5">
              <div className="flex items-start gap-3">
                <Zap size={20} className="mt-1 flex-shrink-0" />
                <div>
                  <div className="flex items-center gap-2 mb-1">
                    <p className="font-semibold text-sm">AI PRECISION INSIGHT</p>
                    {dashboard.latestInsight.confidence_score && (
                      <span className="text-xs bg-white/20 px-2 py-0.5 rounded-full">
                        {Math.round(dashboard.latestInsight.confidence_score * 100)}% confidence
                      </span>
                    )}
                  </div>
                  {dashboard.latestInsight.patientName && (
                    <p className="text-xs text-white/70 mb-1">
                      Patient: {dashboard.latestInsight.patientName}
                    </p>
                  )}
                  <p className="text-sm opacity-90 line-clamp-3">
                    {dashboard.latestInsight.summary}
                  </p>
                  {dashboard.latestInsight.topRisk && (
                    <div className="mt-2 text-xs bg-white/10 rounded-lg px-3 py-1.5">
                      ⚠️ Top risk: {dashboard.latestInsight.topRisk.risk}
                    </div>
                  )}
                  <Link
                    href="/patients"
                    className="mt-3 inline-block bg-white bg-opacity-20 hover:bg-opacity-30 text-white text-sm font-semibold px-3 py-2 rounded transition-colors"
                  >
                    View Patient
                  </Link>
                </div>
              </div>
            </div>
          ) : (
            <div className="bg-primary text-white rounded-lg p-5">
              <div className="flex items-start gap-3">
                <Zap size={20} className="mt-1 flex-shrink-0" />
                <div>
                  <p className="font-semibold text-sm mb-1">AI PRECISION INSIGHT</p>
                  <p className="text-sm opacity-90">
                    Upload a medical document and run an extraction to generate your first AI insight.
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* ── New Appointment Modal ────────────────────────────────────────────── */}
      {showModal && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto">

            <div className="p-6 border-b border-border flex items-center justify-between sticky top-0 bg-white z-10">
              <div>
                <h2 className="text-lg font-bold text-foreground">New Appointment</h2>
                <p className="text-xs text-muted">Patient will receive a confirmation email</p>
              </div>
              <button onClick={() => setShowModal(false)} className="p-2 hover:bg-gray-100 rounded-full">
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleCreateAppointment} className="p-6 space-y-5">
              {apptError && (
                <div className="p-3 bg-red-50 text-red-600 text-sm rounded-lg border border-red-200 flex items-center gap-2">
                  <AlertCircle size={16} />{apptError}
                </div>
              )}

              {/* Patient */}
              <div>
                <label className="block text-xs font-bold text-muted uppercase mb-2">
                  Patient <span className="text-red-500">*</span>
                </label>
                <select
                  required
                  value={apptForm.patient_id}
                  onChange={(e) => setApptForm((f) => ({ ...f, patient_id: e.target.value }))}
                  className="w-full px-4 py-3 border border-border rounded-lg focus:ring-2 focus:ring-primary focus:outline-none text-sm"
                >
                  <option value="">Select a patient</option>
                  {patients.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.first_name} {p.last_name}
                      {p.email ? ` (${p.email})` : ' — No email'}
                    </option>
                  ))}
                </select>
                {apptForm.patient_id && !patients.find((p) => p.id === apptForm.patient_id)?.email && (
                  <p className="text-xs text-orange-600 mt-1 flex items-center gap-1">
                    <AlertCircle size={12} /> This patient has no email — confirmation will not be sent
                  </p>
                )}
              </div>

              {/* Title */}
              <div>
                <label className="block text-xs font-bold text-muted uppercase mb-2">
                  Title <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="Follow-up consultation"
                  value={apptForm.title}
                  onChange={(e) => setApptForm((f) => ({ ...f, title: e.target.value }))}
                  className="w-full px-4 py-3 border border-border rounded-lg focus:ring-2 focus:ring-primary focus:outline-none text-sm"
                />
              </div>

              {/* Date & Duration */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-muted uppercase mb-2">
                    Date & Time <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="datetime-local"
                    required
                    value={apptForm.scheduled_at}
                    onChange={(e) => setApptForm((f) => ({ ...f, scheduled_at: e.target.value }))}
                    className="w-full px-4 py-3 border border-border rounded-lg focus:ring-2 focus:ring-primary focus:outline-none text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-muted uppercase mb-2">Duration</label>
                  <select
                    value={apptForm.duration_minutes}
                    onChange={(e) => setApptForm((f) => ({ ...f, duration_minutes: parseInt(e.target.value) }))}
                    className="w-full px-4 py-3 border border-border rounded-lg focus:ring-2 focus:ring-primary focus:outline-none text-sm"
                  >
                    {[15, 30, 45, 60, 90, 120].map((d) => (
                      <option key={d} value={d}>{d} minutes</option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Location */}
              <div>
                <label className="block text-xs font-bold text-muted uppercase mb-2">Location</label>
                <input
                  type="text"
                  placeholder="Room 204, Wing B"
                  value={apptForm.location}
                  onChange={(e) => setApptForm((f) => ({ ...f, location: e.target.value }))}
                  className="w-full px-4 py-3 border border-border rounded-lg focus:ring-2 focus:ring-primary focus:outline-none text-sm"
                />
              </div>

              {/* Requirements */}
              <div>
                <label className="block text-xs font-bold text-muted uppercase mb-2">
                  Preparation Requirements
                </label>

                {/* Quick add chips */}
                <div className="flex flex-wrap gap-2 mb-3">
                  {COMMON_REQUIREMENTS.map((req) => (
                    <button
                      key={req}
                      type="button"
                      onClick={() => addRequirement(req)}
                      disabled={apptForm.requirements.includes(req)}
                      className={`text-xs px-3 py-1.5 rounded-full border transition-colors ${
                        apptForm.requirements.includes(req)
                          ? 'bg-primary/10 text-primary border-primary/20 cursor-not-allowed'
                          : 'bg-gray-50 text-muted border-border hover:border-primary hover:text-primary'
                      }`}
                    >
                      {apptForm.requirements.includes(req) ? <Check size={10} className="inline mr-1" /> : '+ '}
                      {req}
                    </button>
                  ))}
                </div>

                {/* Custom requirement input */}
                <div className="flex gap-2">
                  <input
                    type="text"
                    placeholder="Add custom requirement..."
                    value={reqInput}
                    onChange={(e) => setReqInput(e.target.value)}
                    onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addRequirement(reqInput) } }}
                    className="flex-1 px-4 py-2.5 border border-border rounded-lg focus:ring-2 focus:ring-primary focus:outline-none text-sm"
                  />
                  <button
                    type="button"
                    onClick={() => addRequirement(reqInput)}
                    className="px-4 py-2.5 bg-primary text-white font-bold rounded-lg text-sm hover:opacity-90"
                  >
                    Add
                  </button>
                </div>

                {/* Selected requirements */}
                {apptForm.requirements.length > 0 && (
                  <div className="mt-3 space-y-2">
                    {apptForm.requirements.map((req) => (
                      <div key={req} className="flex items-center justify-between bg-blue-50 px-3 py-2 rounded-lg">
                        <span className="text-xs text-foreground">• {req}</span>
                        <button
                          type="button"
                          onClick={() => removeRequirement(req)}
                          className="text-muted hover:text-red-600 ml-2"
                        >
                          <X size={14} />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Notes */}
              <div>
                <label className="block text-xs font-bold text-muted uppercase mb-2">Notes</label>
                <textarea
                  rows={3}
                  placeholder="Additional clinical notes..."
                  value={apptForm.notes}
                  onChange={(e) => setApptForm((f) => ({ ...f, notes: e.target.value }))}
                  className="w-full px-4 py-3 border border-border rounded-lg focus:ring-2 focus:ring-primary focus:outline-none text-sm resize-none"
                />
              </div>

              {/* Email notice */}
              <div className="flex items-start gap-2 bg-blue-50 border border-blue-100 rounded-xl p-3">
                <Mail size={16} className="text-blue-600 flex-shrink-0 mt-0.5" />
                <p className="text-xs text-blue-700">
                  A confirmation email with the token number, timing, and requirements will be sent to the patient automatically.
                </p>
              </div>

              {/* Buttons */}
              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="flex-1 border border-border text-foreground font-bold py-3 rounded-xl hover:bg-gray-50 text-sm"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="flex-1 bg-primary text-white font-bold py-3 rounded-xl flex items-center justify-center gap-2 text-sm hover:opacity-90 disabled:opacity-70"
                >
                  {isSubmitting
                    ? <Loader2 size={16} className="animate-spin" />
                    : 'Schedule & Send Email'
                  }
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}

// ─── Sub-components ───────────────────────────────────────────────────────────

function MetricCard({ label, value, trend, trendColor, icon }: {
  label: string; value: string; trend: string; trendColor: string; icon: React.ReactNode
}) {
  return (
    <div className="bg-white border border-border rounded-lg p-6">
      <div className="flex items-start justify-between">
        <div>
          <p className="text-sm text-muted mb-2">{label}</p>
          <h3 className="text-4xl font-bold text-foreground">{value}</h3>
          <p className={`text-xs mt-2 ${trendColor}`}>{trend}</p>
        </div>
        {icon}
      </div>
    </div>
  )
}