'use client'

import Link from 'next/link'
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Eye, EyeOff, Lock, Mail, User, Loader2, KeyRound, Stethoscope } from 'lucide-react'
import axios, { AxiosError } from 'axios'

// ─── Constants ───────────────────────────────────────────────────────────────

const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:5000'

// ─── Types ───────────────────────────────────────────────────────────────────

type Mode = 'login' | 'register' | 'otp'

interface ApiError {
  message?: string
}

// ─── Component ───────────────────────────────────────────────────────────────

export default function LoginPage() {
  const router = useRouter()

  const [mode, setMode] = useState<Mode>('login')
  const [showPassword, setShowPassword] = useState(false)
  const [isLoading, setIsLoading] = useState(false)
  const [isResending, setIsResending] = useState(false)
  const [error, setError] = useState('')
  const [successMsg, setSuccessMsg] = useState('')

  // Form fields
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [fullName, setFullName] = useState('')
  const [specialization, setSpecialization] = useState('')
  const [otp, setOtp] = useState('')

  // ─── Helpers ───────────────────────────────────────────────────────────────

  const clearMessages = () => {
    setError('')
    setSuccessMsg('')
  }

  const getErrorMessage = (err: unknown): string => {
    if (err instanceof AxiosError) {
      const data = err.response?.data as ApiError | undefined
      return data?.message ?? err.message ?? 'Something went wrong.'
    }
    if (err instanceof Error) return err.message
    return 'An unexpected error occurred.'
  }

  // ─── Handlers ──────────────────────────────────────────────────────────────

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    clearMessages()
    setIsLoading(true)

    try {
      if (mode === 'otp') {
        await axios.post(`${API_BASE}/api/auth/verify-otp`, { email, otp })
        setSuccessMsg('Email verified! Redirecting...')
        router.push('/dashboard')
        return
      }

      if (mode === 'register') {
        await axios.post(`${API_BASE}/api/auth/register`, {
          email,
          password,
          fullName,
          specialization,
        })
        setSuccessMsg('Account created! Please check your email for the OTP.')
        setMode('otp')
        return
      }

      // Login
      const { data } = await axios.post(`${API_BASE}/api/auth/login`, { email, password })

      // Persist token however your app expects (cookie preferred over localStorage in prod)
      if (data?.token) {
        document.cookie = `auth_token=${data.token}; path=/; SameSite=Lax`
      }

      router.push('/dashboard')
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setIsLoading(false)
    }
  }

  const handleResendOtp = async () => {
    if (isResending) return
    clearMessages()
    setIsResending(true)
    try {
      await axios.post(`${API_BASE}/api/auth/resend-otp`, { email })
      setSuccessMsg('A new OTP has been sent to your email.')
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setIsResending(false)
    }
  }

  const switchMode = (next: Mode) => {
    clearMessages()
    setMode(next)
  }

  // ─── Derived UI labels ─────────────────────────────────────────────────────

  const heading =
    mode === 'otp' ? 'Verify Email' : mode === 'login' ? 'Welcome back' : 'Create an account'

  const subheading =
    mode === 'otp'
      ? `Enter the 6-digit code sent to ${email}`
      : mode === 'login'
        ? 'Please enter your clinical credentials to continue.'
        : 'Register for access to clinical tools.'

  const submitLabel =
    mode === 'otp' ? 'Verify OTP' : mode === 'login' ? 'Sign In to Dashboard' : 'Create Account'

  const loadingLabel =
    mode === 'otp' ? 'Verifying...' : mode === 'login' ? 'Signing In...' : 'Registering...'

  // ─── Render ────────────────────────────────────────────────────────────────

  return (
    <div className="min-h-screen flex">
      {/* ── Left – Form ───────────────────────────────────────────────────── */}
      <div className="w-full md:w-1/2 flex flex-col justify-center px-8 sm:px-12 bg-white">
        <div className="max-w-sm w-full mx-auto">

          {/* Logo */}
          <Link href="/" className="flex items-center gap-3 mb-12">
            <div className="w-10 h-10 bg-primary rounded-lg flex items-center justify-center text-white font-bold">
              📊
            </div>
            <div>
              <h1 className="text-2xl font-bold text-foreground">Clinora AI</h1>
              <p className="text-xs text-muted uppercase tracking-wider">Clinical Precision</p>
            </div>
          </Link>

          {/* Heading */}
          <div className="mb-8">
            <h2 className="text-3xl font-bold text-foreground mb-2">{heading}</h2>
            <p className="text-base text-muted">{subheading}</p>
          </div>

          {/* Alerts */}
          {error && (
            <div className="mb-6 p-3 bg-red-50 text-red-600 text-sm rounded-lg border border-red-200">
              {error}
            </div>
          )}
          {successMsg && (
            <div className="mb-6 p-3 bg-green-50 text-green-600 text-sm rounded-lg border border-green-200">
              {successMsg}
            </div>
          )}

          {/* Form */}
          <form className="space-y-6" onSubmit={handleSubmit} noValidate>

            {mode === 'otp' ? (
              /* ── OTP ── */
              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-foreground mb-2">OTP Code</label>
                  <div className="relative">
                    <KeyRound className="absolute left-3 top-3 text-muted" size={20} />
                    <input
                      type="text"
                      inputMode="numeric"
                      pattern="\d{6}"
                      maxLength={6}
                      required
                      placeholder="123456"
                      value={otp}
                      onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))}
                      className="w-full pl-10 pr-4 py-3 border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent bg-white text-foreground"
                    />
                  </div>
                </div>
                <div className="text-right">
                  <button
                    type="button"
                    onClick={handleResendOtp}
                    disabled={isResending}
                    className="text-xs text-primary hover:underline font-medium disabled:opacity-50"
                  >
                    {isResending ? 'Sending...' : "Didn't get the code? Resend"}
                  </button>
                </div>
              </div>
            ) : (
              /* ── Login / Register ── */
              <>
                {mode === 'register' && (
                  <>
                    <div>
                      <label className="block text-sm font-medium text-foreground mb-2">Full Name</label>
                      <div className="relative">
                        <User className="absolute left-3 top-3 text-muted" size={20} />
                        <input
                          type="text"
                          required
                          placeholder="Dr. John Smith"
                          value={fullName}
                          onChange={(e) => setFullName(e.target.value)}
                          className="w-full pl-10 pr-4 py-3 border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent bg-white text-foreground"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-foreground mb-2">Specialization</label>
                      <div className="relative">
                        <Stethoscope className="absolute left-3 top-3 text-muted" size={20} />
                        <input
                          type="text"
                          required
                          placeholder="Cardiology"
                          value={specialization}
                          onChange={(e) => setSpecialization(e.target.value)}
                          className="w-full pl-10 pr-4 py-3 border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent bg-white text-foreground"
                        />
                      </div>
                    </div>
                  </>
                )}

                <div>
                  <label className="block text-sm font-medium text-foreground mb-2">Medical Email</label>
                  <div className="relative">
                    <Mail className="absolute left-3 top-3 text-muted" size={20} />
                    <input
                      type="email"
                      required
                      placeholder="dr.smith@clinora.ai"
                      autoComplete="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="w-full pl-10 pr-4 py-3 border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent bg-white text-foreground"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-medium text-foreground mb-2">Access Key</label>
                  <div className="relative">
                    <Lock className="absolute left-3 top-3 text-muted" size={20} />
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      minLength={8}
                      placeholder="••••••••••"
                      autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="w-full pl-10 pr-10 py-3 border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent bg-white text-foreground"
                    />
                    <button
                      type="button"
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      onClick={() => setShowPassword((p) => !p)}
                      className="absolute right-3 top-3 text-muted hover:text-foreground"
                    >
                      {showPassword ? <EyeOff size={20} /> : <Eye size={20} />}
                    </button>
                  </div>
                </div>
              </>
            )}

            {/* Remember / Forgot (login only) */}
            {mode === 'login' && (
              <div className="flex items-center justify-between text-sm">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" className="rounded" />
                  <span className="text-foreground">Remember device</span>
                </label>
                <Link href="/forgot-password" className="text-primary hover:underline">
                  Forgot password?
                </Link>
              </div>
            )}

            {/* Submit */}
            <button
              type="submit"
              disabled={isLoading}
              className="w-full bg-primary hover:opacity-90 text-white font-semibold py-3 rounded-lg transition-opacity flex items-center justify-center gap-2 disabled:opacity-70 disabled:cursor-not-allowed"
            >
              {isLoading ? (
                <>
                  <Loader2 className="w-5 h-5 animate-spin" />
                  {loadingLabel}
                </>
              ) : (
                submitLabel
              )}
            </button>

            {/* Mode toggle */}
            <div className="text-center text-sm mt-4">
              {mode === 'otp' ? (
                <button
                  type="button"
                  onClick={() => switchMode('login')}
                  className="text-primary hover:underline font-medium"
                >
                  Back to Login
                </button>
              ) : (
                <>
                  <span className="text-muted">
                    {mode === 'login' ? "Don't have an account?" : 'Already have an account?'}
                  </span>{' '}
                  <button
                    type="button"
                    onClick={() => switchMode(mode === 'login' ? 'register' : 'login')}
                    className="text-primary hover:underline font-medium"
                  >
                    {mode === 'login' ? 'Register here' : 'Sign in here'}
                  </button>
                </>
              )}
            </div>

            {/* Footer */}
            <div className="text-center text-xs text-muted pt-4 border-t border-border mt-6">
              Secure HIPAA compliant access.{' '}
              <Link href="/support" className="text-primary hover:underline">
                Support Center
              </Link>
            </div>
          </form>
        </div>
      </div>

      {/* ── Right – Hero ──────────────────────────────────────────────────── */}
      <div className="hidden md:flex w-1/2 bg-gradient-to-br from-blue-50 to-blue-100 flex-col items-center justify-center px-12 relative overflow-hidden">
        <div className="absolute top-10 right-10 w-24 h-24 bg-white rounded-2xl border border-blue-200 flex items-center justify-center opacity-80 shadow-sm">
          <svg className="w-12 h-12 text-primary" fill="currentColor" viewBox="0 0 24 24">
            <path d="M3 13h2v8H3zm4-8h2v16H7zm4-2h2v18h-2zm4 4h2v14h-2zm4-6h2v20h-2z" />
          </svg>
        </div>
        <div className="text-center z-10">
          <div className="mb-8 flex items-center justify-center">
            <div className="w-20 h-20 bg-white rounded-3xl border-4 border-primary flex items-center justify-center shadow-md">
              <svg className="w-12 h-12 text-primary" fill="currentColor" viewBox="0 0 24 24">
                <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 18c-4.42 0-8-3.58-8-8s3.58-8 8-8 8 3.58 8 8-3.58 8-8 8zm3.5-9c.83 0 1.5-.67 1.5-1.5S16.33 8 15.5 8 14 8.67 14 9.5s.67 1.5 1.5 1.5zm-7 0c.83 0 1.5-.67 1.5-1.5S9.33 8 8.5 8 7 8.67 7 9.5 7.67 11 8.5 11zm3.5 6.5c2.33 0 4.31-1.46 5.11-3.5H6.89c.8 2.04 2.78 3.5 5.11 3.5z" />
              </svg>
            </div>
          </div>
          <h3 className="text-2xl font-bold text-foreground mb-3">Data-Driven Diagnostics</h3>
          <p className="text-gray-600 max-w-xs">
            Empowering healthcare professionals with precise AI analysis for better patient outcomes.
          </p>
          <div className="mt-8 inline-block bg-white rounded-full px-6 py-2 text-sm font-medium text-primary border border-primary shadow-sm">
            ✓ AI Status: Optimized
          </div>
        </div>
      </div>
    </div>
  )
}