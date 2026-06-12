'use client'

import { Bell, Settings, HelpCircle, User } from 'lucide-react'
import Link from 'next/link'
import NotificationBell from './NotificationBell'
import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import axios, { AxiosError } from 'axios'

interface HeaderProps {
  searchPlaceholder?: string
}
const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:5000'

const getToken = (): string | null => {
  if (typeof document === 'undefined') return null
  const match = document.cookie.match(/(?:^|;\s*)auth_token=([^;]+)/)
  return match ? decodeURIComponent(match[1]) : null
}

interface Doctor {
  id: string
  name: string
  email: string
  specialization: string
}

export function Header({ searchPlaceholder = 'Search...' }: HeaderProps) {
  const router = useRouter()
  const [doctor, setDoctor] = useState<Doctor | null>(null)

  useEffect(() => {
    const fetchDoctor = async () => {
      const token = getToken()
      if (!token) {
        router.replace('/login')
        return
      }

      try {
        const { data } = await axios.get<{ doctor: Doctor }>(
          `${API_BASE}/api/auth/me`,
          { headers: { Authorization: `Bearer ${token}` } }
        )
        setDoctor(data.doctor)
      } catch (err) {
        if (err instanceof AxiosError && err.response?.status === 401) {
          document.cookie = 'auth_token=; path=/; max-age=0'
          router.replace('/login')
        }
      }
    }

    fetchDoctor()
  }, [router])
  return (
    <header className="border-b border-border bg-white h-16 flex items-center justify-between px-8">
      <div className="flex-1">
        <div className="relative max-w-md">
          <input
            type="text"
            placeholder={searchPlaceholder}
            className="w-full px-4 py-2 pl-10 text-sm border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent"
          />
          <svg
            className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
            />
          </svg>
        </div>
      </div>

      <div className="flex items-center gap-6 ml-8">
          <NotificationBell doctorId={doctor?.id ?? null} />
        
        <button className="text-muted hover:text-foreground transition-colors">
          <Settings size={20} />
        </button>
        <button className="text-muted hover:text-foreground transition-colors">
          <HelpCircle size={20} />
        </button>
        <Link href="/profile" className="flex items-center justify-center w-8 h-8 rounded-full bg-primary text-white font-bold text-sm hover:opacity-90 transition-opacity">
          JV
        </Link>
      </div>
    </header>
  )
}
