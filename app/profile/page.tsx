'use client'

import { useState, useEffect, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import {
  Shield, Loader2, Check, X, Eye, EyeOff,
  User, Mail, Phone, FileText, Zap
} from 'lucide-react'
import axios, { AxiosError } from 'axios'

// ─── Types ────────────────────────────────────────────────────────────────────

interface Doctor {
  id: string
  email: string
  name: string
  specialization: string
  phone: string | null
  bio: string | null
  createdAt: string
}

interface FormState {
  name: string
  email: string
  specialization: string
  phone: string
  bio: string
}

interface PasswordForm {
  accessToken: string
  newPassword: string
  confirmPassword: string
}

// ─── Constants ────────────────────────────────────────────────────────────────

const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:5000'

const getToken = (): string | null => {
  if (typeof document === 'undefined') return null
  const match = document.cookie.match(/(?:^|;\s*)auth_token=([^;]+)/)
  return match ? decodeURIComponent(match[1]) : null
}

const authHeaders = () => ({ Authorization: `Bearer ${getToken()}` })

// ─── Component ────────────────────────────────────────────────────────────────

export default function ProfilePage() {
  const router = useRouter()

  const [doctor, setDoctor]       = useState<Doctor | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [isSaving, setIsSaving]   = useState(false)
  const [isDirty, setIsDirty]     = useState(false)
  const [error, setError]         = useState('')
  const [success, setSuccess]     = useState('')

  const [form, setForm] = useState<FormState>({
    name: '', email: '', specialization: '', phone: '', bio: '',
  })

  const [originalForm, setOriginalForm] = useState<FormState>({
    name: '', email: '', specialization: '', phone: '', bio: '',
  })

  // Password change modal
  const [showPwdModal, setShowPwdModal]   = useState(false)
  const [showNewPwd, setShowNewPwd]       = useState(false)
  const [showConfirmPwd, setShowConfirmPwd] = useState(false)
  const [pwdForm, setPwdForm]             = useState<PasswordForm>({
    accessToken: '', newPassword: '', confirmPassword: '',
  })
  const [pwdError, setPwdError]   = useState('')
  const [pwdSuccess, setPwdSuccess] = useState('')
  const [isSavingPwd, setIsSavingPwd] = useState(false)

  // ─── Auth guard ─────────────────────────────────────────────────────────────

  const guard = useCallback((err: unknown) => {
    if (err instanceof AxiosError && err.response?.status === 401) {
      document.cookie = 'auth_token=; path=/; max-age=0'
      router.replace('/login')
      return true
    }
    return false
  }, [router])

  // ─── Fetch profile ───────────────────────────────────────────────────────────

  const fetchProfile = useCallback(async () => {
    const token = getToken()
    if (!token) { router.replace('/login'); return }

    try {
      const { data } = await axios.get<{ doctor: Doctor }>(
        `${API_BASE}/api/auth/me`,
        { headers: authHeaders() }
      )

      const d = data.doctor
      setDoctor(d)

      const populated: FormState = {
        name:           d.name ?? '',
        email:          d.email ?? '',
        specialization: d.specialization ?? '',
        phone:          d.phone ?? '',
        bio:            d.bio ?? '',
      }
      setForm(populated)
      setOriginalForm(populated)

      // Pre-fill password modal with current token
      setPwdForm((p) => ({ ...p, accessToken: token }))
    } catch (err) {
      if (guard(err)) return
      setError('Failed to load profile.')
    } finally {
      setIsLoading(false)
    }
  }, [router, guard])

  useEffect(() => { fetchProfile() }, [fetchProfile])

  // ─── Track dirty state ───────────────────────────────────────────────────────

  useEffect(() => {
    const dirty = (Object.keys(form) as (keyof FormState)[]).some(
      (key) => form[key] !== originalForm[key]
    )
    setIsDirty(dirty)
  }, [form, originalForm])

  // ─── Form handlers ───────────────────────────────────────────────────────────

  const handleChange = (key: keyof FormState, value: string) => {
    setForm((prev) => ({ ...prev, [key]: value }))
    setError('')
    setSuccess('')
  }

  const handleDiscard = () => {
    setForm(originalForm)
    setError('')
    setSuccess('')
  }

  // ─── Save profile ────────────────────────────────────────────────────────────

  const handleSave = async () => {
    if (!form.name.trim()) {
      setError('Name is required.')
      return
    }

    setIsSaving(true)
    setError('')
    setSuccess('')

    try {
      const { data } = await axios.put<{ doctor: Doctor; message: string }>(
        `${API_BASE}/api/auth/me`,
        {
          name:           form.name.trim(),
          email:          form.email.trim(),
          specialization: form.specialization.trim(),
          phone:          form.phone.trim(),
          bio:            form.bio.trim(),
        },
        { headers: authHeaders() }
      )

      setDoctor(data.doctor)
      setOriginalForm(form)
      setIsDirty(false)
      setSuccess('Profile updated successfully.')

      setTimeout(() => setSuccess(''), 3000)
    } catch (err) {
      if (guard(err)) return
      if (err instanceof AxiosError)
        setError(err.response?.data?.message ?? 'Failed to update profile.')
    } finally {
      setIsSaving(false)
    }
  }

  // ─── Change password ─────────────────────────────────────────────────────────

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault()
    setPwdError('')
    setPwdSuccess('')

    if (pwdForm.newPassword.length < 8) {
      setPwdError('Password must be at least 8 characters.')
      return
    }

    if (pwdForm.newPassword !== pwdForm.confirmPassword) {
      setPwdError('Passwords do not match.')
      return
    }

    setIsSavingPwd(true)

    try {
      await axios.post(
        `${API_BASE}/api/auth/reset-password`,
        { accessToken: pwdForm.accessToken, newPassword: pwdForm.newPassword },
        { headers: authHeaders() }
      )

      setPwdSuccess('Password changed successfully.')
      setPwdForm((p) => ({ ...p, newPassword: '', confirmPassword: '' }))
      setTimeout(() => { setShowPwdModal(false); setPwdSuccess('') }, 2000)
    } catch (err) {
      if (err instanceof AxiosError)
        setPwdError(err.response?.data?.message ?? 'Failed to change password.')
    } finally {
      setIsSavingPwd(false)
    }
  }

  // ─── Loading ──────────────────────────────────────────────────────────────────

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="flex flex-col items-center gap-3">
          <Loader2 className="w-10 h-10 animate-spin text-primary" />
          <p className="text-muted text-sm">Loading profile...</p>
        </div>
      </div>
    )
  }

  const initials = doctor
    ? doctor.name.split(' ').map((n) => n[0]).join('').slice(0, 2).toUpperCase()
    : 'DR'

  // ─── Render ───────────────────────────────────────────────────────────────────

  return (
    <div className="p-8">

      {/* Header */}
      <div className="mb-8 flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold text-foreground mb-2">My Profile</h1>
          <p className="text-base text-muted">Manage your professional credentials and account security.</p>
        </div>
        <div className="flex gap-3">
          {isDirty && (
            <button
              onClick={handleDiscard}
              className="border border-border text-foreground font-semibold px-6 py-3 rounded-lg hover:bg-gray-50 transition-colors"
            >
              Discard
            </button>
          )}
          <button
            onClick={handleSave}
            disabled={isSaving || !isDirty}
            className="bg-primary hover:opacity-90 text-white font-semibold px-6 py-3 rounded-lg transition-opacity flex items-center gap-2 disabled:opacity-50"
          >
            {isSaving
              ? <><Loader2 size={18} className="animate-spin" /> Saving...</>
              : <><Check size={18} /> Save Changes</>
            }
          </button>
        </div>
      </div>

      {/* Global alerts */}
      {error && (
        <div className="mb-6 flex items-center justify-between p-4 bg-red-50 border border-red-200 text-red-600 rounded-xl text-sm">
          <span>{error}</span>
          <button onClick={() => setError('')}><X size={16} /></button>
        </div>
      )}
      {success && (
        <div className="mb-6 flex items-center gap-2 p-4 bg-green-50 border border-green-200 text-green-700 rounded-xl text-sm">
          <Check size={16} />
          <span>{success}</span>
        </div>
      )}

      {/* Profile Header Card */}
      <div className="bg-white border border-border rounded-xl p-8 mb-8 shadow-sm">
        <div className="flex flex-col sm:flex-row gap-6 items-start sm:items-center">
          <div className="w-24 h-24 bg-gradient-to-br from-primary to-blue-700 rounded-2xl flex items-center justify-center text-white text-3xl font-bold flex-shrink-0 shadow-lg">
            {initials}
          </div>
          <div className="flex-1">
            <h2 className="text-2xl font-bold text-foreground mb-1">
              {doctor?.name ?? 'Doctor'}
            </h2>
            <span className="text-xs font-bold text-primary bg-blue-50 px-3 py-1 rounded-full border border-blue-100">
              Verified Professional
            </span>
            <p className="text-sm text-muted mt-3">
              {doctor?.specialization ?? 'Specialization not set'}
              {doctor?.email && ` • ${doctor.email}`}
            </p>
            <p className="text-xs text-muted mt-1">
              Member since {doctor?.createdAt
                ? new Date(doctor.createdAt).toLocaleDateString('en-US', { month: 'long', year: 'numeric' })
                : '—'}
            </p>
          </div>
        </div>
      </div>

      {/* Content Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">

        {/* ── Left — Personal Info ─────────────────────────────────────────── */}
        <div className="lg:col-span-2 space-y-6">

          {/* Personal Information */}
          <div className="bg-white border border-border rounded-xl p-8 shadow-sm">
            <h3 className="text-xl font-bold text-foreground mb-6 flex items-center gap-2">
              <User size={20} className="text-primary" />
              Personal Information
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
              <FormField
                label="Full Name"
                required
                icon={<User size={16} />}
              >
                <input
                  type="text"
                  value={form.name}
                  onChange={(e) => handleChange('name', e.target.value)}
                  placeholder="Dr. John Smith"
                  className="w-full px-4 py-3 border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary text-sm"
                />
              </FormField>

              <FormField label="Medical Email" icon={<Mail size={16} />}>
                <input
                  type="email"
                  value={form.email}
                  onChange={(e) => handleChange('email', e.target.value)}
                  placeholder="dr.smith@hospital.com"
                  className="w-full px-4 py-3 border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary text-sm"
                />
              </FormField>

              <FormField label="Specialization" icon={<Zap size={16} />}>
                <input
                  type="text"
                  value={form.specialization}
                  onChange={(e) => handleChange('specialization', e.target.value)}
                  placeholder="Cardiology"
                  className="w-full px-4 py-3 border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary text-sm"
                />
              </FormField>

              <FormField label="Phone Number" icon={<Phone size={16} />}>
                <input
                  type="tel"
                  value={form.phone}
                  onChange={(e) => handleChange('phone', e.target.value)}
                  placeholder="+1 (555) 000-0000"
                  className="w-full px-4 py-3 border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary text-sm"
                />
              </FormField>
            </div>

            <div className="mt-6">
              <FormField label="Professional Bio" icon={<FileText size={16} />}>
                <textarea
                  value={form.bio}
                  onChange={(e) => handleChange('bio', e.target.value)}
                  placeholder="Brief description of your clinical background and expertise..."
                  rows={4}
                  className="w-full px-4 py-3 border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary text-sm resize-none"
                />
              </FormField>
            </div>
          </div>

          {/* Account Info — read only */}
          <div className="bg-white border border-border rounded-xl p-8 shadow-sm">
            <h3 className="text-xl font-bold text-foreground mb-6">Account Information</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
              <div>
                <label className="block text-xs font-bold text-muted uppercase mb-2">Doctor ID</label>
                <p className="font-mono text-sm text-foreground bg-gray-50 px-4 py-3 rounded-lg border border-border">
                  {doctor?.id.slice(0, 8).toUpperCase() ?? '—'}
                </p>
              </div>
              <div>
                <label className="block text-xs font-bold text-muted uppercase mb-2">Account Created</label>
                <p className="text-sm text-foreground bg-gray-50 px-4 py-3 rounded-lg border border-border">
                  {doctor?.createdAt
                    ? new Date(doctor.createdAt).toLocaleDateString('en-US', {
                        month: 'long', day: 'numeric', year: 'numeric'
                      })
                    : '—'}
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* ── Right — Security ─────────────────────────────────────────────── */}
        <div className="space-y-6">

          {/* Security */}
          <div className="bg-white border border-border rounded-xl p-8 shadow-sm">
            <h3 className="text-xl font-bold text-foreground mb-6 flex items-center gap-2">
              <Shield size={20} className="text-primary" />
              Security
            </h3>

            <div className="space-y-6">

              {/* Password */}
              <div>
                <p className="text-sm font-semibold text-foreground mb-1">Password</p>
                <p className="text-xs text-muted mb-3">
                  Keep your account secure with a strong password.
                </p>
                <button
                  onClick={() => setShowPwdModal(true)}
                  className="w-full border border-border text-foreground font-semibold py-2.5 rounded-lg hover:bg-gray-50 text-sm transition-colors"
                >
                  Change Password
                </button>
              </div>

              <div className="border-t border-border pt-6">
                <div className="flex items-start justify-between mb-3">
                  <div>
                    <p className="text-sm font-semibold text-foreground">Two-Factor Authentication</p>
                    <p className="text-xs text-muted mt-1">Coming soon</p>
                  </div>
                  <span className="text-xs bg-gray-100 text-gray-500 font-bold px-3 py-1 rounded-full">
                    Soon
                  </span>
                </div>
              </div>

              {/* Session info */}
              <div className="bg-blue-50 border border-blue-100 rounded-xl p-4">
                <p className="text-xs text-blue-700 leading-relaxed">
                  Sessions automatically expire after 1 hour of inactivity for clinical security compliance.
                </p>
              </div>
            </div>
          </div>

          {/* Danger Zone */}
          <div className="bg-white border border-red-200 rounded-xl p-8 shadow-sm">
            <h3 className="text-xl font-bold text-red-600 mb-4">Danger Zone</h3>
            <p className="text-xs text-muted mb-4">
              Deleting your account is permanent and will remove all your patient data, extractions, and insights.
            </p>
            <button className="w-full border border-red-300 text-red-600 font-semibold py-2.5 rounded-lg hover:bg-red-50 text-sm transition-colors">
              Delete Account
            </button>
          </div>
        </div>
      </div>

      {/* ── Password Modal ───────────────────────────────────────────────────── */}
      {showPwdModal && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden">

            <div className="p-6 border-b border-border flex items-center justify-between">
              <div>
                <h2 className="text-lg font-bold text-foreground">Change Password</h2>
                <p className="text-xs text-muted">Must be at least 8 characters</p>
              </div>
              <button
                onClick={() => { setShowPwdModal(false); setPwdError(''); setPwdSuccess('') }}
                className="p-2 hover:bg-gray-100 rounded-full"
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleChangePassword} className="p-6 space-y-4">
              {pwdError && (
                <div className="p-3 bg-red-50 text-red-600 text-sm rounded-lg border border-red-200">
                  {pwdError}
                </div>
              )}
              {pwdSuccess && (
                <div className="p-3 bg-green-50 text-green-700 text-sm rounded-lg border border-green-200 flex items-center gap-2">
                  <Check size={16} /> {pwdSuccess}
                </div>
              )}

              {/* New Password */}
              <div>
                <label className="block text-xs font-bold text-muted uppercase mb-2">New Password</label>
                <div className="relative">
                  <input
                    type={showNewPwd ? 'text' : 'password'}
                    required
                    minLength={8}
                    value={pwdForm.newPassword}
                    onChange={(e) => setPwdForm((p) => ({ ...p, newPassword: e.target.value }))}
                    placeholder="••••••••"
                    className="w-full px-4 py-3 pr-10 border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary text-sm"
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewPwd((v) => !v)}
                    className="absolute right-3 top-3 text-muted hover:text-foreground"
                  >
                    {showNewPwd ? <EyeOff size={18} /> : <Eye size={18} />}
                  </button>
                </div>
              </div>

              {/* Confirm Password */}
              <div>
                <label className="block text-xs font-bold text-muted uppercase mb-2">Confirm Password</label>
                <div className="relative">
                  <input
                    type={showConfirmPwd ? 'text' : 'password'}
                    required
                    minLength={8}
                    value={pwdForm.confirmPassword}
                    onChange={(e) => setPwdForm((p) => ({ ...p, confirmPassword: e.target.value }))}
                    placeholder="••••••••"
                    className="w-full px-4 py-3 pr-10 border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary text-sm"
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPwd((v) => !v)}
                    className="absolute right-3 top-3 text-muted hover:text-foreground"
                  >
                    {showConfirmPwd ? <EyeOff size={18} /> : <Eye size={18} />}
                  </button>
                </div>

                {/* Password match indicator */}
                {pwdForm.confirmPassword && (
                  <p className={`text-xs mt-1 flex items-center gap-1 ${
                    pwdForm.newPassword === pwdForm.confirmPassword
                      ? 'text-green-600' : 'text-red-500'
                  }`}>
                    {pwdForm.newPassword === pwdForm.confirmPassword
                      ? <><Check size={12} /> Passwords match</>
                      : <><X size={12} /> Passwords do not match</>
                    }
                  </p>
                )}
              </div>

              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => { setShowPwdModal(false); setPwdError('') }}
                  className="flex-1 border border-border text-foreground font-semibold py-2.5 rounded-lg hover:bg-gray-50 text-sm"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingPwd}
                  className="flex-1 bg-primary text-white font-bold py-2.5 rounded-lg flex items-center justify-center gap-2 text-sm hover:opacity-90 disabled:opacity-70"
                >
                  {isSavingPwd
                    ? <Loader2 size={16} className="animate-spin" />
                    : 'Update Password'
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

function FormField({ label, required, icon, children }: {
  label: string
  required?: boolean
  icon?: React.ReactNode
  children: React.ReactNode
}) {
  return (
    <div>
      <label className="block text-xs font-bold text-muted uppercase mb-2 flex items-center gap-1.5">
        {icon && <span className="text-muted">{icon}</span>}
        {label}
        {required && <span className="text-red-500">*</span>}
      </label>
      {children}
    </div>
  )
}