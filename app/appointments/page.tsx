'use client'

import { useState, useEffect, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import {
  Calendar, Plus, Loader2, X, ChevronLeft, ChevronRight,
  Clock, User, Mail, Check, Trash2, Edit, Send,
  AlertCircle, Filter, RefreshCw
} from 'lucide-react'
import axios, { AxiosError } from 'axios'

// ─── Types ────────────────────────────────────────────────────────────────────

type AppointmentStatus = 'scheduled' | 'completed' | 'cancelled'

interface Patient {
  id: string
  first_name: string
  last_name: string
  email: string
  age: number
  gender: string
}

interface Appointment {
  id: string
  title: string
  notes: string | null
  scheduled_at: string
  status: AppointmentStatus
  token_number: number | null
  location: string | null
  duration_minutes: number
  requirements: string[]
  email_sent: boolean
  patients: Patient
}

interface Pagination {
  total: number
  page: number
  limit: number
  totalPages: number
}

interface PatientOption {
  id: string
  first_name: string
  last_name: string
  email: string
}

interface AppointmentForm {
  patient_id: string
  title: string
  notes: string
  scheduled_at: string
  location: string
  duration_minutes: number
  requirements: string[]
}

// ─── Constants ────────────────────────────────────────────────────────────────

const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:5000'

const getToken = (): string | null => {
  if (typeof document === 'undefined') return null
  const match = document.cookie.match(/(?:^|;\s*)auth_token=([^;]+)/)
  return match ? decodeURIComponent(match[1]) : null
}

const authHeaders = () => ({ Authorization: `Bearer ${getToken()}` })

const EMPTY_FORM: AppointmentForm = {
  patient_id: '', title: '', notes: '',
  scheduled_at: '', location: '',
  duration_minutes: 30, requirements: [],
}

const COMMON_REQUIREMENTS = [
  'Fast for 8 hours before appointment',
  'Bring previous medical records',
  'Bring current medication list',
  'Bring insurance card',
  'Arrive 10 minutes early',
  'Bring referral letter',
]

const STATUS_STYLES: Record<AppointmentStatus, string> = {
  scheduled:  'bg-blue-100 text-blue-700',
  completed:  'bg-green-100 text-green-700',
  cancelled:  'bg-red-100 text-red-700',
}

// ─── Component ────────────────────────────────────────────────────────────────

export default function AppointmentsPage() {
  const router = useRouter()

  const [appointments, setAppointments] = useState<Appointment[]>([])
  const [pagination, setPagination]     = useState<Pagination | null>(null)
  const [patients, setPatients]         = useState<PatientOption[]>([])
  const [isLoading, setIsLoading]       = useState(true)
  const [error, setError]               = useState('')

  // Filters
  const [page, setPage]         = useState(1)
  const [statusFilter, setStatusFilter] = useState<string>('')
  const [fromDate, setFromDate] = useState('')
  const [toDate, setToDate]     = useState('')

  // Modal state
  const [showModal, setShowModal]         = useState(false)
  const [editingId, setEditingId]         = useState<string | null>(null)
  const [form, setForm]                   = useState<AppointmentForm>(EMPTY_FORM)
  const [reqInput, setReqInput]           = useState('')
  const [isSubmitting, setIsSubmitting]   = useState(false)
  const [modalError, setModalError]       = useState('')

  // Per-row loading
  const [resendingId, setResendingId]   = useState<string | null>(null)
  const [deletingId, setDeletingId]     = useState<string | null>(null)
  const [updatingId, setUpdatingId]     = useState<string | null>(null)

  // ─── Auth guard ──────────────────────────────────────────────────────────────

  const guard = useCallback((err: unknown) => {
    if (err instanceof AxiosError && err.response?.status === 401) {
      document.cookie = 'auth_token=; path=/; max-age=0'
      router.replace('/login')
      return true
    }
    return false
  }, [router])

  // ─── Fetch ───────────────────────────────────────────────────────────────────

  const fetchAppointments = useCallback(async () => {
    setIsLoading(true)
    setError('')

    try {
      const params = new URLSearchParams({
        page: page.toString(),
        limit: '10',
        ...(statusFilter && { status: statusFilter }),
        ...(fromDate && { from: fromDate }),
        ...(toDate && { to: toDate }),
      })

      const { data } = await axios.get<{ appointments: Appointment[]; pagination: Pagination }>(
        `${API_BASE}/api/appointments?${params}`,
        { headers: authHeaders() }
      )

      setAppointments(data.appointments)
      setPagination(data.pagination)
    } catch (err) {
      if (guard(err)) return
      if (err instanceof AxiosError)
        setError(err.response?.data?.message ?? 'Failed to load appointments.')
    } finally {
      setIsLoading(false)
    }
  }, [page, statusFilter, fromDate, toDate, guard])

  const fetchPatients = useCallback(async () => {
    try {
      const { data } = await axios.get<PatientOption[]>(
        `${API_BASE}/api/patients`,
        { headers: authHeaders() }
      )
      setPatients(data)
    } catch { /* non-critical */ }
  }, [])

  useEffect(() => { fetchAppointments() }, [fetchAppointments])

  // ─── Open modal ───────────────────────────────────────────────────────────────

  const openCreate = () => {
    fetchPatients()
    setEditingId(null)
    setForm(EMPTY_FORM)
    setModalError('')
    setShowModal(true)
  }

  const openEdit = (appt: Appointment) => {
    fetchPatients()
    setEditingId(appt.id)
    setForm({
      patient_id:       appt.patients.id,
      title:            appt.title,
      notes:            appt.notes ?? '',
      scheduled_at:     appt.scheduled_at.slice(0, 16), // datetime-local format
      location:         appt.location ?? '',
      duration_minutes: appt.duration_minutes,
      requirements:     appt.requirements ?? [],
    })
    setModalError('')
    setShowModal(true)
  }

  // ─── Submit ───────────────────────────────────────────────────────────────────

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setModalError('')
    setIsSubmitting(true)

    try {
      if (editingId) {
        await axios.put(
          `${API_BASE}/api/appointments/${editingId}`,
          form,
          { headers: authHeaders() }
        )
      } else {
        await axios.post(
          `${API_BASE}/api/dashboard/appointments`,
          form,
          { headers: authHeaders() }
        )
      }

      setShowModal(false)
      await fetchAppointments()
    } catch (err) {
      if (guard(err)) return
      if (err instanceof AxiosError)
        setModalError(err.response?.data?.message ?? 'Failed to save appointment.')
    } finally {
      setIsSubmitting(false)
    }
  }

  // ─── Status update ────────────────────────────────────────────────────────────

  const handleStatusChange = async (id: string, status: AppointmentStatus) => {
    setUpdatingId(id)
    try {
      await axios.put(
        `${API_BASE}/api/appointments/${id}`,
        { status },
        { headers: authHeaders() }
      )
      setAppointments((prev) =>
        prev.map((a) => a.id === id ? { ...a, status } : a)
      )
    } catch (err) {
      if (guard(err)) return
      if (err instanceof AxiosError)
        setError(err.response?.data?.message ?? 'Failed to update status.')
    } finally {
      setUpdatingId(null)
    }
  }

  // ─── Delete ───────────────────────────────────────────────────────────────────

  const handleDelete = async (id: string) => {
    if (!confirm('Delete this appointment? This cannot be undone.')) return
    setDeletingId(id)
    try {
      await axios.delete(
        `${API_BASE}/api/appointments/${id}`,
        { headers: authHeaders() }
      )
      setAppointments((prev) => prev.filter((a) => a.id !== id))
    } catch (err) {
      if (guard(err)) return
      if (err instanceof AxiosError)
        setError(err.response?.data?.message ?? 'Failed to delete appointment.')
    } finally {
      setDeletingId(null)
    }
  }

  // ─── Resend email ─────────────────────────────────────────────────────────────

  const handleResendEmail = async (id: string) => {
    setResendingId(id)
    try {
      await axios.post(
        `${API_BASE}/api/appointments/${id}/resend-email`,
        {},
        { headers: authHeaders() }
      )
      setAppointments((prev) =>
        prev.map((a) => a.id === id ? { ...a, email_sent: true } : a)
      )
    } catch (err) {
      if (guard(err)) return
      if (err instanceof AxiosError)
        setError(err.response?.data?.message ?? 'Failed to resend email.')
    } finally {
      setResendingId(null)
    }
  }

  // ─── Requirements helpers ─────────────────────────────────────────────────────

  const addRequirement = (req: string) => {
    if (!req.trim() || form.requirements.includes(req.trim())) return
    setForm((f) => ({ ...f, requirements: [...f.requirements, req.trim()] }))
    setReqInput('')
  }

  const removeRequirement = (req: string) => {
    setForm((f) => ({ ...f, requirements: f.requirements.filter((r) => r !== req) }))
  }

  const clearFilters = () => {
    setStatusFilter('')
    setFromDate('')
    setToDate('')
    setPage(1)
  }

  const hasFilters = statusFilter || fromDate || toDate

  // ─── Render ───────────────────────────────────────────────────────────────────

  return (
    <div className="p-8">

      {/* Header */}
      <div className="mb-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-foreground mb-2">Appointments</h1>
          <p className="text-base text-muted">Schedule and manage patient appointments.</p>
        </div>
        <button
          onClick={openCreate}
          className="bg-primary hover:opacity-90 text-white font-bold py-3 px-6 rounded-xl flex items-center gap-2 shadow-lg transition-opacity"
        >
          <Plus size={20} /> New Appointment
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap gap-3 items-center mb-6">
        <select
          value={statusFilter}
          onChange={(e) => { setStatusFilter(e.target.value); setPage(1) }}
          className="px-4 py-2.5 border border-border rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-primary"
        >
          <option value="">All Statuses</option>
          <option value="scheduled">Scheduled</option>
          <option value="completed">Completed</option>
          <option value="cancelled">Cancelled</option>
        </select>

        <input
          type="date"
          value={fromDate}
          onChange={(e) => { setFromDate(e.target.value); setPage(1) }}
          className="px-4 py-2.5 border border-border rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-primary"
        />

        <input
          type="date"
          value={toDate}
          onChange={(e) => { setToDate(e.target.value); setPage(1) }}
          className="px-4 py-2.5 border border-border rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-primary"
        />

        {hasFilters && (
          <button
            onClick={clearFilters}
            className="flex items-center gap-1 text-primary hover:underline text-sm font-medium"
          >
            <X size={14} /> Clear
          </button>
        )}

        <button
          onClick={fetchAppointments}
          className="ml-auto flex items-center gap-2 text-muted hover:text-foreground text-sm"
        >
          <RefreshCw size={16} /> Refresh
        </button>
      </div>

      {/* Error */}
      {error && (
        <div className="mb-6 flex items-center justify-between p-4 bg-red-50 border border-red-200 text-red-600 rounded-xl text-sm">
          <div className="flex items-center gap-2"><AlertCircle size={16} />{error}</div>
          <button onClick={() => setError('')}><X size={16} /></button>
        </div>
      )}

      {/* Table */}
      <div className="bg-white border border-border rounded-2xl shadow-sm overflow-hidden mb-6">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border bg-gray-50/50">
                <th className="px-6 py-4 text-left text-xs font-bold text-foreground uppercase">Token</th>
                <th className="px-6 py-4 text-left text-xs font-bold text-foreground uppercase">Patient</th>
                <th className="px-6 py-4 text-left text-xs font-bold text-foreground uppercase">Appointment</th>
                <th className="px-6 py-4 text-left text-xs font-bold text-foreground uppercase">Date & Time</th>
                <th className="px-6 py-4 text-left text-xs font-bold text-foreground uppercase">Status</th>
                <th className="px-6 py-4 text-left text-xs font-bold text-foreground uppercase">Email</th>
                <th className="px-6 py-4 text-left text-xs font-bold text-foreground uppercase">Actions</th>
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                <tr>
                  <td colSpan={7} className="px-6 py-16 text-center">
                    <Loader2 className="w-8 h-8 animate-spin text-primary mx-auto mb-3" />
                    <p className="text-muted text-sm">Loading appointments...</p>
                  </td>
                </tr>
              ) : appointments.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-6 py-16 text-center">
                    <Calendar className="w-12 h-12 text-muted mx-auto mb-4" />
                    <p className="font-semibold text-foreground mb-1">No appointments found</p>
                    <p className="text-sm text-muted mb-4">
                      {hasFilters ? 'Try clearing your filters.' : 'Create your first appointment.'}
                    </p>
                    {!hasFilters && (
                      <button onClick={openCreate} className="text-primary font-bold hover:underline text-sm">
                        + New Appointment
                      </button>
                    )}
                  </td>
                </tr>
              ) : (
                appointments.map((appt) => (
                  <tr key={appt.id} className="border-b border-border hover:bg-gray-50/50 transition-colors">

                    {/* Token */}
                    <td className="px-6 py-4">
                      <div className="w-10 h-10 bg-primary/10 rounded-xl flex items-center justify-center">
                        <span className="text-primary font-black text-sm">
                          #{appt.token_number ?? '—'}
                        </span>
                      </div>
                    </td>

                    {/* Patient */}
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-3">
                        <div className="w-9 h-9 bg-blue-100 rounded-full flex items-center justify-center text-primary font-bold text-xs flex-shrink-0">
                          {appt.patients.first_name.charAt(0)}{appt.patients.last_name.charAt(0)}
                        </div>
                        <div>
                          <Link
                            href={`/patients/${appt.patients.id}`}
                            className="font-semibold text-foreground hover:text-primary transition-colors text-sm"
                          >
                            {appt.patients.first_name} {appt.patients.last_name}
                          </Link>
                          <p className="text-xs text-muted">
                            {appt.patients.age}y • {appt.patients.gender}
                          </p>
                        </div>
                      </div>
                    </td>

                    {/* Appointment details */}
                    <td className="px-6 py-4">
                      <p className="font-semibold text-foreground text-sm">{appt.title}</p>
                      <div className="flex items-center gap-2 mt-1">
                        <span className="text-xs text-muted flex items-center gap-1">
                          <Clock size={11} /> {appt.duration_minutes}min
                        </span>
                        {appt.location && (
                          <span className="text-xs text-muted">• {appt.location}</span>
                        )}
                      </div>
                      {appt.requirements?.length > 0 && (
                        <p className="text-xs text-orange-600 mt-1">
                          {appt.requirements.length} requirement{appt.requirements.length > 1 ? 's' : ''}
                        </p>
                      )}
                    </td>

                    {/* Date & Time */}
                    <td className="px-6 py-4">
                      <p className="font-medium text-foreground text-sm">
                        {new Date(appt.scheduled_at).toLocaleDateString('en-US', {
                          month: 'short', day: 'numeric', year: 'numeric'
                        })}
                      </p>
                      <p className="text-xs text-muted mt-0.5">
                        {new Date(appt.scheduled_at).toLocaleTimeString('en-US', {
                          hour: '2-digit', minute: '2-digit', hour12: true
                        })}
                      </p>
                    </td>

                    {/* Status */}
                    <td className="px-6 py-4">
                      <select
                        value={appt.status}
                        onChange={(e) => handleStatusChange(appt.id, e.target.value as AppointmentStatus)}
                        disabled={updatingId === appt.id}
                        className={`text-xs font-bold px-3 py-1.5 rounded-full border-0 focus:outline-none focus:ring-2 focus:ring-primary cursor-pointer ${STATUS_STYLES[appt.status]}`}
                      >
                        <option value="scheduled">Scheduled</option>
                        <option value="completed">Completed</option>
                        <option value="cancelled">Cancelled</option>
                      </select>
                    </td>

                    {/* Email sent */}
                    <td className="px-6 py-4">
                      {appt.patients.email ? (
                        <div className="flex items-center gap-1">
                          <span className={`text-xs font-bold flex items-center gap-1 ${
                            appt.email_sent ? 'text-green-600' : 'text-muted'
                          }`}>
                            {appt.email_sent ? <><Check size={12} /> Sent</> : 'Not sent'}
                          </span>
                        </div>
                      ) : (
                        <span className="text-xs text-muted">No email</span>
                      )}
                    </td>

                    {/* Actions */}
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-1">
                        <button
                          onClick={() => openEdit(appt)}
                          className="p-2 hover:bg-gray-100 rounded-lg text-muted hover:text-primary transition-colors"
                          title="Edit"
                        >
                          <Edit size={15} />
                        </button>

                        {appt.patients.email && (
                          <button
                            onClick={() => handleResendEmail(appt.id)}
                            disabled={resendingId === appt.id}
                            className="p-2 hover:bg-blue-50 rounded-lg text-muted hover:text-blue-600 disabled:opacity-50 transition-colors"
                            title="Resend email"
                          >
                            {resendingId === appt.id
                              ? <Loader2 size={15} className="animate-spin" />
                              : <Send size={15} />
                            }
                          </button>
                        )}

                        <button
                          onClick={() => handleDelete(appt.id)}
                          disabled={deletingId === appt.id}
                          className="p-2 hover:bg-red-50 rounded-lg text-muted hover:text-red-600 disabled:opacity-50 transition-colors"
                          title="Delete"
                        >
                          {deletingId === appt.id
                            ? <Loader2 size={15} className="animate-spin" />
                            : <Trash2 size={15} />
                          }
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        {pagination && pagination.total > 0 && (
          <div className="px-6 py-4 border-t border-border flex items-center justify-between bg-gray-50/30">
            <p className="text-sm text-muted">
              Showing {((pagination.page - 1) * pagination.limit) + 1}–{Math.min(pagination.page * pagination.limit, pagination.total)} of {pagination.total} appointments
            </p>
            <div className="flex items-center gap-2">
              <button
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={page === 1}
                className="p-2 hover:bg-gray-100 rounded-lg disabled:opacity-40"
              >
                <ChevronLeft size={16} />
              </button>
              {Array.from({ length: Math.min(5, pagination.totalPages) }, (_, i) => {
                const n = Math.max(1, Math.min(pagination.totalPages - 4, page - 2)) + i
                return (
                  <button
                    key={n}
                    onClick={() => setPage(n)}
                    className={`w-8 h-8 rounded-lg text-sm font-semibold ${
                      n === page ? 'bg-primary text-white' : 'hover:bg-gray-100'
                    }`}
                  >
                    {n}
                  </button>
                )
              })}
              <button
                onClick={() => setPage((p) => Math.min(pagination.totalPages, p + 1))}
                disabled={page === pagination.totalPages}
                className="p-2 hover:bg-gray-100 rounded-lg disabled:opacity-40"
              >
                <ChevronRight size={16} />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* ── Create / Edit Modal ──────────────────────────────────────────────── */}
      {showModal && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto">

            <div className="p-6 border-b border-border flex items-center justify-between sticky top-0 bg-white z-10">
              <div>
                <h2 className="text-lg font-bold text-foreground">
                  {editingId ? 'Edit Appointment' : 'New Appointment'}
                </h2>
                <p className="text-xs text-muted">
                  {editingId ? 'Update appointment details' : 'Patient will receive a confirmation email'}
                </p>
              </div>
              <button onClick={() => setShowModal(false)} className="p-2 hover:bg-gray-100 rounded-full">
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-6 space-y-5">
              {modalError && (
                <div className="p-3 bg-red-50 text-red-600 text-sm rounded-lg border border-red-200 flex items-center gap-2">
                  <AlertCircle size={16} />{modalError}
                </div>
              )}

              {/* Patient */}
              <div>
                <label className="block text-xs font-bold text-muted uppercase mb-2">
                  Patient <span className="text-red-500">*</span>
                </label>
                <select
                  required
                  value={form.patient_id}
                  onChange={(e) => setForm((f) => ({ ...f, patient_id: e.target.value }))}
                  disabled={!!editingId}
                  className="w-full px-4 py-3 border border-border rounded-lg focus:ring-2 focus:ring-primary focus:outline-none text-sm disabled:bg-gray-50"
                >
                  <option value="">Select a patient</option>
                  {patients.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.first_name} {p.last_name}
                      {p.email ? ` (${p.email})` : ' — No email'}
                    </option>
                  ))}
                </select>
                {form.patient_id && !patients.find((p) => p.id === form.patient_id)?.email && (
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
                  value={form.title}
                  onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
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
                    value={form.scheduled_at}
                    onChange={(e) => setForm((f) => ({ ...f, scheduled_at: e.target.value }))}
                    className="w-full px-4 py-3 border border-border rounded-lg focus:ring-2 focus:ring-primary focus:outline-none text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-muted uppercase mb-2">Duration</label>
                  <select
                    value={form.duration_minutes}
                    onChange={(e) => setForm((f) => ({ ...f, duration_minutes: parseInt(e.target.value) }))}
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
                  value={form.location}
                  onChange={(e) => setForm((f) => ({ ...f, location: e.target.value }))}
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
                      disabled={form.requirements.includes(req)}
                      className={`text-xs px-3 py-1.5 rounded-full border transition-colors ${
                        form.requirements.includes(req)
                          ? 'bg-primary/10 text-primary border-primary/20 cursor-not-allowed'
                          : 'bg-gray-50 text-muted border-border hover:border-primary hover:text-primary'
                      }`}
                    >
                      {form.requirements.includes(req) ? <Check size={10} className="inline mr-1" /> : '+ '}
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
                {form.requirements.length > 0 && (
                  <div className="mt-3 space-y-2">
                    {form.requirements.map((req) => (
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
                  value={form.notes}
                  onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
                  className="w-full px-4 py-3 border border-border rounded-lg focus:ring-2 focus:ring-primary focus:outline-none text-sm resize-none"
                />
              </div>

              {/* Email notice */}
              {!editingId && (
                <div className="flex items-start gap-2 bg-blue-50 border border-blue-100 rounded-xl p-3">
                  <Mail size={16} className="text-blue-600 flex-shrink-0 mt-0.5" />
                  <p className="text-xs text-blue-700">
                    A confirmation email with the token number, timing, and requirements will be sent to the patient automatically.
                  </p>
                </div>
              )}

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
                    : editingId ? 'Update Appointment' : 'Schedule & Send Email'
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