'use client'

import Link from 'next/link'
import { Bell } from 'lucide-react'
import { useNotifications } from '@/hooks/useNotifications'

export default function NotificationBell({ doctorId }: { doctorId: string | null }) {
  const { unreadCount } = useNotifications(doctorId)

  return (
    <Link
      href="/notifications"
      className="relative p-2.5 hover:bg-gray-100 rounded-xl transition-colors"
      aria-label="Notifications"
    >
      <Bell size={22} className="text-foreground" />
      {unreadCount > 0 && (
        <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 bg-red-500 text-white text-[10px] font-bold rounded-full flex items-center justify-center">
          {unreadCount > 99 ? '99+' : unreadCount}
        </span>
      )}
    </Link>
  )
}