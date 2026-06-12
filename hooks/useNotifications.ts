'use client'

import { useState, useEffect, useCallback, useRef } from 'react'
import { useRouter } from 'next/navigation'
import axios, { AxiosError } from 'axios'
import { supabase } from '@/lib/supabaseClient'

const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:5000'

const getToken = (): string | null => {
  if (typeof document === 'undefined') return null
  const match = document.cookie.match(/(?:^|;\s*)auth_token=([^;]+)/)
  return match ? decodeURIComponent(match[1]) : null
}

const authHeaders = () => ({ Authorization: `Bearer ${getToken()}` })

export interface Notification {
  id: string
  type: 'appointment_scheduled' | 'appointment_cancelled' | 'appointment_rescheduled' | 'high_risk_detected'
  title: string
  message: string
  is_read: boolean
  created_at: string
  patients: { id: string; first_name: string; last_name: string } | null
  appointments: { id: string; title: string; scheduled_at: string; token_number: number } | null
  doctor_id?: string // present on realtime payload
}

export function useNotifications(doctorId: string | null) {
  const router = useRouter()
  const [unreadCount, setUnreadCount] = useState(0)
  const channelRef = useRef<ReturnType<typeof supabase.channel> | null>(null)

  const guard = useCallback((err: unknown) => {
    if (err instanceof AxiosError && err.response?.status === 401) {
      document.cookie = 'auth_token=; path=/; max-age=0'
      router.replace('/login')
      return true
    }
    return false
  }, [router])

  // ─── Initial fetch ────────────────────────────────────────────────────────

  const fetchUnreadCount = useCallback(async () => {
    try {
      const { data } = await axios.get<{ unreadCount: number }>(
        `${API_BASE}/api/notifications/unread-count`,
        { headers: authHeaders() }
      )
      setUnreadCount(data.unreadCount)
    } catch (err) {
      guard(err)
    }
  }, [guard])

  useEffect(() => {
    fetchUnreadCount()
  }, [fetchUnreadCount])

  // ─── Realtime subscription ────────────────────────────────────────────────

  useEffect(() => {
    if (!doctorId) return

    const channel = supabase
      .channel(`notifications:${doctorId}`, {
        config: {
          broadcast: { self: true },
        },
      })
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'notifications',
          filter: `doctor_id=eq.${doctorId}`,
        },
        (payload) => {
          console.log('[Realtime] New notification:', payload)
          // New notification arrived — bump count
          setUnreadCount((prev) => prev + 1)
        }
      )
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'notifications',
          filter: `doctor_id=eq.${doctorId}`,
        },
        (payload) => {
          console.log('[Realtime] Notification updated:', payload)
          // A notification was marked read elsewhere — refresh count
          fetchUnreadCount()
        }
      )
      .subscribe((status) => {
        console.log(`[Realtime] Subscription status for doctor ${doctorId}:`, status)
      })

    channelRef.current = channel

    return () => {
      supabase.removeChannel(channel)
    }
  }, [doctorId, fetchUnreadCount])

  return { unreadCount, refetchUnreadCount: fetchUnreadCount, setUnreadCount }
}