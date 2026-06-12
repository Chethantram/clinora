'use client'

import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { LayoutGrid, Users, FileText, Clock, Calendar, User, LogOut, HelpCircle, Settings, Bell } from 'lucide-react'
import { signOut } from '@/lib/auth'

export function Sidebar() {
  const pathname = usePathname()
  const router = useRouter()

  const navItems = [
    { label: 'Dashboard', icon: LayoutGrid, href: '/dashboard' },
    { label: 'Patients', icon: Users, href: '/patients' },
    { label: 'Reports', icon: FileText, href: '/reports' },
    { label: 'Audit Logs', icon: Clock, href: '/audit-logs' },
    { label: 'Appointments', icon: Calendar, href: '/appointments' },
  ]

  const isActive = (href: string) => pathname === href || pathname.startsWith(href + '/')

  return (
    <aside className="w-64 h-screen bg-white border-r border-border flex flex-col">
      {/* Logo */}
      <div className="px-6 py-6 border-b border-border">
        <Link href="/dashboard" className="flex items-center gap-2">
          <div className="w-8 h-8 bg-primary rounded-lg flex items-center justify-center text-white font-bold">
            📊
          </div>
          <div>
            <h1 className="text-xl font-bold text-foreground">Clinora AI</h1>
            <p className="text-xs text-muted uppercase tracking-wider">Clinical Precision</p>
          </div>
        </Link>
      </div>

      {/* Navigation */}
      <nav className="flex-1 px-3 py-6 space-y-2">
        {navItems.map((item) => {
          const Icon = item.icon
          const active = isActive(item.href)
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex items-center gap-3 px-4 py-3 rounded-lg font-medium text-sm transition-colors relative ${
                active
                  ? 'text-primary bg-blue-50'
                  : 'text-foreground hover:bg-card-hover'
              }`}
            >
              {active && (
                <div className="absolute left-0 top-0 bottom-0 w-1 bg-primary rounded-r" />
              )}
              <Icon size={20} />
              <span>{item.label}</span>
            </Link>
          )
        })}
      </nav>

      {/* Bottom Section */}
      <div className="px-3 py-6 border-t border-border space-y-2">
        <button className="w-full flex items-center gap-3 px-4 py-3 rounded-lg text-foreground hover:bg-card-hover text-sm font-medium transition-colors">
          <HelpCircle size={20} />
          Support
        </button>
        <button onClick={() => {signOut(); router.push('/')}} className="w-full cursor-pointer flex items-center gap-3 px-4 py-3 rounded-lg text-foreground hover:bg-card-hover text-sm font-medium transition-colors">
          <LogOut size={20} />
          Logout
        </button>
      </div>

      {/* System Status */}
      <div className="px-6 py-4 border-t border-border">
        <div className="flex items-center gap-2 text-xs">
          <div className="w-2 h-2 bg-green-500 rounded-full" />
          <span className="text-muted">AI Core Active</span>
        </div>
      </div>
    </aside>
  )
}
