'use client'

import Link from 'next/link'
import { ArrowRight, BarChart3, Shield, Zap, Users, Brain, CheckCircle } from 'lucide-react'

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-gradient-to-b from-white to-slate-50">
      {/* Header */}
      <header className="border-b border-border">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-3">
            <div className="w-10 h-10 bg-primary rounded-lg flex items-center justify-center text-white font-bold text-lg">
              📊
            </div>
            <div>
              <h1 className="text-xl font-bold text-foreground">Clinora AI</h1>
              <p className="text-xs text-muted">Clinical Precision</p>
            </div>
          </Link>
          <nav className="hidden md:flex items-center gap-8">
            <a href="#features" className="text-foreground hover:text-primary transition">Features</a>
            <a href="#about" className="text-foreground hover:text-primary transition">About</a>
            <a href="#contact" className="text-foreground hover:text-primary transition">Contact</a>
            <Link href="/login" className="bg-primary hover:bg-blue-700 text-white px-6 py-2 rounded-lg transition">
              Sign In
            </Link>
          </nav>
          <div className="md:hidden">
            <Link href="/login" className="text-primary hover:underline font-medium">Sign In</Link>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-20 md:py-32">
        <div className="grid md:grid-cols-2 gap-12 items-center">
          <div>
            <h2 className="text-5xl md:text-6xl font-bold text-foreground mb-6 leading-tight">
              AI-Powered Clinical Decision Support
            </h2>
            <p className="text-xl text-muted mb-8 leading-relaxed">
              Clinora AI delivers precise, data-driven diagnostics to healthcare professionals, enabling better patient outcomes through intelligent analysis of clinical data.
            </p>
            <div className="flex flex-col sm:flex-row gap-4">
              <Link href="/login" className="bg-primary hover:bg-blue-700 text-white px-8 py-4 rounded-lg font-semibold flex items-center justify-center gap-2 transition">
                Get Started
                <ArrowRight size={20} />
              </Link>
              <button className="border-2 border-primary text-primary hover:bg-blue-50 px-8 py-4 rounded-lg font-semibold transition">
                Watch Demo
              </button>
            </div>
            <div className="mt-12 flex items-center gap-8 text-sm">
              <div className="flex items-center gap-2">
                <CheckCircle size={20} className="text-green-600" />
                <span className="text-foreground">HIPAA Compliant</span>
              </div>
              <div className="flex items-center gap-2">
                <CheckCircle size={20} className="text-green-600" />
                <span className="text-foreground">24/7 Support</span>
              </div>
            </div>
          </div>
          <div className="relative">
            <div className="w-full aspect-square bg-gradient-to-br from-blue-100 to-blue-50 rounded-2xl flex items-center justify-center">
              <BarChart3 size={120} className="text-primary opacity-30" />
            </div>
          </div>
        </div>
      </section>

      {/* Features Section */}
      <section id="features" className="bg-white py-20 border-t border-border">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-16">
            <h3 className="text-4xl font-bold text-foreground mb-4">Powerful Features</h3>
            <p className="text-xl text-muted max-w-2xl mx-auto">
              Comprehensive tools designed for modern healthcare professionals
            </p>
          </div>

          <div className="grid md:grid-cols-3 gap-8">
            {/* Feature 1 */}
            <div className="p-8 rounded-xl border border-border hover:border-primary hover:shadow-lg transition">
              <div className="w-12 h-12 bg-blue-100 rounded-lg flex items-center justify-center mb-4">
                <Brain size={24} className="text-primary" />
              </div>
              <h4 className="text-xl font-semibold text-foreground mb-3">AI Analysis</h4>
              <p className="text-muted">
                Advanced AI algorithms analyze patient data to provide intelligent clinical insights and recommendations.
              </p>
            </div>

            {/* Feature 2 */}
            <div className="p-8 rounded-xl border border-border hover:border-primary hover:shadow-lg transition">
              <div className="w-12 h-12 bg-green-100 rounded-lg flex items-center justify-center mb-4">
                <Shield size={24} className="text-green-600" />
              </div>
              <h4 className="text-xl font-semibold text-foreground mb-3">Secure & Compliant</h4>
              <p className="text-muted">
                Full HIPAA compliance with enterprise-grade security ensuring patient data privacy and protection.
              </p>
            </div>

            {/* Feature 3 */}
            <div className="p-8 rounded-xl border border-border hover:border-primary hover:shadow-lg transition">
              <div className="w-12 h-12 bg-orange-100 rounded-lg flex items-center justify-center mb-4">
                <Zap size={24} className="text-orange-600" />
              </div>
              <h4 className="text-xl font-semibold text-foreground mb-3">Real-time Monitoring</h4>
              <p className="text-muted">
                Continuous monitoring of patient health metrics with instant alerts for critical changes.
              </p>
            </div>

            {/* Feature 4 */}
            <div className="p-8 rounded-xl border border-border hover:border-primary hover:shadow-lg transition">
              <div className="w-12 h-12 bg-purple-100 rounded-lg flex items-center justify-center mb-4">
                <BarChart3 size={24} className="text-purple-600" />
              </div>
              <h4 className="text-xl font-semibold text-foreground mb-3">Advanced Analytics</h4>
              <p className="text-muted">
                Comprehensive reporting and trend analysis to support clinical decision making.
              </p>
            </div>

            {/* Feature 5 */}
            <div className="p-8 rounded-xl border border-border hover:border-primary hover:shadow-lg transition">
              <div className="w-12 h-12 bg-red-100 rounded-lg flex items-center justify-center mb-4">
                <Users size={24} className="text-red-600" />
              </div>
              <h4 className="text-xl font-semibold text-foreground mb-3">Collaboration Tools</h4>
              <p className="text-muted">
                Built-in tools for team communication and patient data sharing across departments.
              </p>
            </div>

            {/* Feature 6 */}
            <div className="p-8 rounded-xl border border-border hover:border-primary hover:shadow-lg transition">
              <div className="w-12 h-12 bg-cyan-100 rounded-lg flex items-center justify-center mb-4">
                <CheckCircle size={24} className="text-cyan-600" />
              </div>
              <h4 className="text-xl font-semibold text-foreground mb-3">Quality Assurance</h4>
              <p className="text-muted">
                Audit logs and compliance tracking for complete transparency and regulatory adherence.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Stats Section */}
      <section className="bg-primary py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid md:grid-cols-3 gap-8 text-center text-white">
            <div>
              <div className="text-4xl font-bold mb-2">1,284</div>
              <p className="text-blue-100">Active Patients</p>
            </div>
            <div>
              <div className="text-4xl font-bold mb-2">99.8%</div>
              <p className="text-blue-100">System Uptime</p>
            </div>
            <div>
              <div className="text-4xl font-bold mb-2">24/7</div>
              <p className="text-blue-100">Professional Support</p>
            </div>
          </div>
        </div>
      </section>

      {/* CTA Section */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-20">
        <div className="bg-gradient-to-r from-blue-50 to-slate-50 rounded-2xl p-12 text-center border border-border">
          <h3 className="text-4xl font-bold text-foreground mb-4">Ready to transform your practice?</h3>
          <p className="text-xl text-muted mb-8 max-w-2xl mx-auto">
            Join healthcare professionals using Clinora AI for smarter patient care decisions.
          </p>
          <Link href="/login" className="bg-primary hover:bg-blue-700 text-white px-8 py-4 rounded-lg font-semibold inline-flex items-center gap-2 transition">
            Start Free Trial
            <ArrowRight size={20} />
          </Link>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-border mt-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
          <div className="grid md:grid-cols-4 gap-8 mb-8">
            <div>
              <Link href="/" className="flex items-center gap-3 mb-4">
                <div className="w-10 h-10 bg-primary rounded-lg flex items-center justify-center text-white font-bold">
                  📊
                </div>
                <h4 className="font-bold text-foreground">Clinora AI</h4>
              </Link>
              <p className="text-muted text-sm">Clinical Precision. AI Driven.</p>
            </div>
            <div>
              <h5 className="font-semibold text-foreground mb-4">Product</h5>
              <ul className="space-y-2 text-sm text-muted">
                <li><a href="#" className="hover:text-primary">Features</a></li>
                <li><a href="#" className="hover:text-primary">Pricing</a></li>
                <li><a href="#" className="hover:text-primary">Security</a></li>
              </ul>
            </div>
            <div>
              <h5 className="font-semibold text-foreground mb-4">Company</h5>
              <ul className="space-y-2 text-sm text-muted">
                <li><a href="#" className="hover:text-primary">About</a></li>
                <li><a href="#" className="hover:text-primary">Blog</a></li>
                <li><a href="#" className="hover:text-primary">Careers</a></li>
              </ul>
            </div>
            <div>
              <h5 className="font-semibold text-foreground mb-4">Legal</h5>
              <ul className="space-y-2 text-sm text-muted">
                <li><a href="#" className="hover:text-primary">Privacy</a></li>
                <li><a href="#" className="hover:text-primary">Terms</a></li>
                <li><a href="#" className="hover:text-primary">Support</a></li>
              </ul>
            </div>
          </div>
          <div className="border-t border-border pt-8 text-center text-sm text-muted">
            <p>&copy; 2024 Clinora AI. All rights reserved.</p>
          </div>
        </div>
      </footer>
    </div>
  )
}
