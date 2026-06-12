'use client'

import { useState, useEffect, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import {
  Bell, Calendar, AlertTriangle, XCircle, RefreshCw,
  Check, CheckCheck, Trash2, Loader2, ChevronLeft, ChevronRight,
  X
} from 'lucide-react'
import axios, { AxiosError } from 'axios'
import { supabase } from '@/lib/supabaseClient'

// ─── Types ────────────────────────────────────────────────────────────────────

interface Notification {
  id: string
  type: 'appointment_scheduled' | 'appointment_cancelled' | 'appointment_rescheduled' | 'high_risk_detected'
  title: string
  message: string
  is_read: boolean
  created_at: string
  patients: { id: string; first_name: string; last_name: string } | null
  appointments: { id: string; title: string; scheduled_at: string; token_number: number } | null
}

interface Pagination {
  total: number
  page: number
  limit: number
  totalPages: number
}

// ─── Constants ────────────────────────────────────────────────────────────────

const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:5000'

const getToken = (): string | null => {
  if (typeof document === 'undefined') return null
  const match = document.cookie.match(/(?:^|;\s*)auth_token=([^;]+)/)
  return match ? decodeURIComponent(match[1]) : null
}

const authHeaders = () => ({ Authorization: `Bearer ${getToken()}` })

const TYPE_CONFIG: Record<Notification['type'], { icon: React.ElementType; color: string; bg: string }> = {
  appointment_scheduled:    { icon: Calendar,      color: 'text-blue-600',   bg: 'bg-blue-50' },
  appointment_cancelled:    { icon: XCircle,       color: 'text-red-600',    bg: 'bg-red-50' },
  appointment_rescheduled:  { icon: RefreshCw,     color: 'text-orange-600', bg: 'bg-orange-50' },
  high_risk_detected:       { icon: AlertTriangle, color: 'text-red-600',    bg: 'bg-red-50' },
}

// ─── Component ────────────────────────────────────────────────────────────────

export default function NotificationsPage() {
  const router = useRouter()

  const [notifications, setNotifications] = useState<Notification[]>([])
  const [pagination, setPagination]       = useState<Pagination | null>(null)
  const [isLoading, setIsLoading]         = useState(true)
  const [error, setError]                 = useState('')
  const [page, setPage]                   = useState(1)
  const [unreadOnly, setUnreadOnly]       = useState(false)
  const [markingId, setMarkingId]         = useState<string | null>(null)
  const [deletingId, setDeletingId]       = useState<string | null>(null)
  const [markingAll, setMarkingAll]       = useState(false)
  const [doctorId, setDoctorId]           = useState<string | null>(null)

  // ─── Auth guard ──────────────────────────────────────────────────────────────

  const guard = useCallback((err: unknown) => {
    if (err instanceof AxiosError && err.response?.status === 401) {
      document.cookie = 'auth_token=; path=/; max-age=0'
      router.replace('/login')
      return true
    }
    return false
  }, [router])

  // ─── Fetch doctor id (for realtime filter) ──────────────────────────────────

  useEffect(() => {
    const fetchDoctorId = async () => {
      try {
        const { data } = await axios.get<{ doctor: { id: string } }>(
          `${API_BASE}/api/auth/me`,
          { headers: authHeaders() }
        )
        setDoctorId(data.doctor.id)
      } catch { /* handled by main fetch */ }
    }
    fetchDoctorId()
  }, [])

  // ─── Fetch notifications ──────────────────────────────────────────────────────

  const fetchNotifications = useCallback(async () => {
    setIsLoading(true)
    setError('')

    try {
      const params = new URLSearchParams({
        page: page.toString(),
        limit: '15',
        ...(unreadOnly && { unread_only: 'true' }),
      })

      const { data } = await axios.get<{
        notifications: Notification[]
        pagination: Pagination
        unreadCount: number
      }>(`${API_BASE}/api/notifications?${params}`, { headers: authHeaders() })

      setNotifications(data.notifications)
      setPagination(data.pagination)
    } catch (err) {
      if (guard(err)) return
      if (err instanceof AxiosError)
        setError(err.response?.data?.message ?? 'Failed to load notifications.')
    } finally {
      setIsLoading(false)
    }
  }, [page, unreadOnly, guard])

  useEffect(() => { fetchNotifications() }, [fetchNotifications])

  // ─── Realtime — prepend new notifications live ───────────────────────────────

  useEffect(() => {
    if (!doctorId) return

    const channel = supabase
      .channel(`notifications-page:${doctorId}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'notifications',
          filter: `doctor_id=eq.${doctorId}`,
        },
        (payload) => {
          // Only prepend if we're on page 1 and not filtering unread-only
          // (otherwise just let user refresh)
          if (page === 1) {
            fetchNotifications()
          }
        }
      )
      .subscribe()

    return () => { supabase.removeChannel(channel) }
  }, [doctorId, page, fetchNotifications])

  // ─── Mark as read ─────────────────────────────────────────────────────────────

  const handleMarkAsRead = async (id: string) => {
    setMarkingId(id)
    try {
      await axios.put(`${API_BASE}/api/notifications/${id}/read`, {}, { headers: authHeaders() })
      setNotifications((prev) =>
        prev.map((n) => n.id === id ? { ...n, is_read: true } : n)
      )
    } catch (err) {
      if (guard(err)) return
      setError('Failed to mark as read.')
    } finally {
      setMarkingId(null)
    }
  }

  // ─── Mark all as read ─────────────────────────────────────────────────────────

  const handleMarkAllAsRead = async () => {
    setMarkingAll(true)
    try {
      await axios.put(`${API_BASE}/api/notifications/read-all`, {}, { headers: authHeaders() })
      setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })))
    } catch (err) {
      if (guard(err)) return
      setError('Failed to mark all as read.')
    } finally {
      setMarkingAll(false)
    }
  }

  // ─── Delete ───────────────────────────────────────────────────────────────────

  const handleDelete = async (id: string) => {
    setDeletingId(id)
    try {
      await axios.delete(`${API_BASE}/api/notifications/${id}`, { headers: authHeaders() })
      setNotifications((prev) => prev.filter((n) => n.id !== id))
    } catch (err) {
      if (guard(err)) return
      setError('Failed to delete notification.')
    } finally {
      setDeletingId(null)
    }
  }

  // ─── Helpers ────────────────────────────────────────────────────────────────────

  const getTimeAgo = (date: string) => {
    const seconds = Math.floor((Date.now() - new Date(date).getTime()) / 1000)
    if (seconds < 60) return `${seconds}s ago`
    if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`
    if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`
    return `${Math.floor(seconds / 86400)}d ago`
  }

  const hasUnread = notifications.some((n) => !n.is_read)

  // ─── Render ───────────────────────────────────────────────────────────────────

  return (
    <div className="p-8 max-w-4xl mx-auto">

      {/* Header */}
      <div className="mb-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-foreground mb-2 flex items-center gap-3">
            <Bell size={28} className="text-primary" />
            Notifications
          </h1>
          <p className="text-base text-muted">Stay updated on appointments and patient alerts.</p>
        </div>

        <div className="flex gap-3">
          <button
            onClick={() => { setUnreadOnly((v) => !v); setPage(1) }}
            className={`px-4 py-2.5 rounded-xl text-sm font-bold border transition-colors ${
              unreadOnly
                ? 'bg-primary text-white border-primary'
                : 'bg-white border-border text-foreground hover:bg-gray-50'
            }`}
          >
            {unreadOnly ? 'Showing Unread' : 'Show All'}
          </button>

          {hasUnread && (
            <button
              onClick={handleMarkAllAsRead}
              disabled={markingAll}
              className="flex items-center gap-2 px-4 py-2.5 bg-white border border-border rounded-xl text-sm font-bold text-foreground hover:bg-gray-50 disabled:opacity-50"
            >
              {markingAll
                ? <Loader2 size={16} className="animate-spin" />
                : <CheckCheck size={16} />
              }
              Mark all read
            </button>
          )}
        </div>
      </div>

      {/* Error */}
      {error && (
        <div className="mb-6 flex items-center justify-between p-4 bg-red-50 border border-red-200 text-red-600 rounded-xl text-sm">
          <span>{error}</span>
          <button onClick={() => setError('')}><X size={16} /></button>
        </div>
      )}

      {/* Notification List */}
      <div className="space-y-3">
        {isLoading ? (
          <div className="flex flex-col items-center justify-center py-24 bg-white border border-border rounded-2xl">
            <Loader2 className="w-10 h-10 animate-spin text-primary mb-3" />
            <p className="text-muted text-sm">Loading notifications...</p>
          </div>
        ) : notifications.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-24 bg-white border border-border rounded-2xl">
            <Bell className="w-12 h-12 text-muted mb-4" />
            <h3 className="text-lg font-bold text-foreground mb-1">
              {unreadOnly ? 'No unread notifications' : 'No notifications yet'}
            </h3>
            <p className="text-sm text-muted">
              You'll be notified about appointments and high-risk patients here.
            </p>
          </div>
        ) : (
          notifications.map((notif) => {
            const config = TYPE_CONFIG[notif.type]
            const Icon = config.icon

            return (
              <div
                key={notif.id}
                className={`bg-white border rounded-2xl p-5 transition-all ${
                  notif.is_read ? 'border-border' : 'border-primary/30 bg-blue-50/30 shadow-sm'
                }`}
              >
                <div className="flex items-start gap-4">

                  {/* Icon */}
                  <div className={`p-3 rounded-xl flex-shrink-0 ${config.bg}`}>
                    <Icon size={20} className={config.color} />
                  </div>

                  {/* Content */}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex-1">
                        <div className="flex items-center gap-2 mb-1">
                          <h3 className="font-bold text-foreground text-sm">{notif.title}</h3>
                          {!notif.is_read && (
                            <span className="w-2 h-2 bg-primary rounded-full flex-shrink-0" />
                          )}
                        </div>
                        <p className="text-sm text-muted leading-relaxed">{notif.message}</p>

                        <div className="flex items-center gap-3 mt-3">
                          <span className="text-xs text-muted">{getTimeAgo(notif.created_at)}</span>

                          {notif.patients && (
                            <Link
                              href={`/patients/${notif.patients.id}`}
                              className="text-xs text-primary font-semibold hover:underline"
                            >
                              View {notif.patients.first_name} {notif.patients.last_name} →
                            </Link>
                          )}

                          {notif.appointments && (
                            <span className="text-xs bg-gray-100 text-gray-600 font-bold px-2 py-0.5 rounded-full">
                              Token #{notif.appointments.token_number}
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Actions */}
                      <div className="flex items-center gap-1 flex-shrink-0">
                        {!notif.is_read && (
                          <button
                            onClick={() => handleMarkAsRead(notif.id)}
                            disabled={markingId === notif.id}
                            className="p-2 hover:bg-green-50 rounded-lg text-muted hover:text-green-600 disabled:opacity-50 transition-colors"
                            title="Mark as read"
                          >
                            {markingId === notif.id
                              ? <Loader2 size={15} className="animate-spin" />
                              : <Check size={15} />
                            }
                          </button>
                        )}
                        <button
                          onClick={() => handleDelete(notif.id)}
                          disabled={deletingId === notif.id}
                          className="p-2 hover:bg-red-50 rounded-lg text-muted hover:text-red-600 disabled:opacity-50 transition-colors"
                          title="Delete"
                        >
                          {deletingId === notif.id
                            ? <Loader2 size={15} className="animate-spin" />
                            : <Trash2 size={15} />
                          }
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )
          })
        )}
      </div>

      {/* Pagination */}
      {pagination && pagination.totalPages > 1 && (
        <div className="flex items-center justify-center gap-2 mt-6">
          <button
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            disabled={page === 1}
            className="p-2 bg-white border border-border rounded-lg hover:bg-gray-50 disabled:opacity-40"
          >
            <ChevronLeft size={16} />
          </button>
          <span className="text-sm text-muted px-3">
            Page {pagination.page} of {pagination.totalPages}
          </span>
          <button
            onClick={() => setPage((p) => Math.min(pagination.totalPages, p + 1))}
            disabled={page === pagination.totalPages}
            className="p-2 bg-white border border-border rounded-lg hover:bg-gray-50 disabled:opacity-40"
          >
            <ChevronRight size={16} />
          </button>
        </div>
      )}
    </div>
  )
}