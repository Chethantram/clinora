'use client'

import Link from 'next/link'
import { useState, useEffect } from 'react'
import { Plus, ChevronLeft, ChevronRight, Eye, X, Loader2, UserPlus } from 'lucide-react'
import axios from 'axios'
import { useRouter } from 'next/navigation'

const getToken = (): string | null => {
  const match = document.cookie.match(/(?:^|;\s*)auth_token=([^;]+)/)
  return match ? decodeURIComponent(match[1]) : null
}

interface Patient {
  id: string
  first_name: string
  last_name: string
  age: number
  gender: string
  email: string
  contact: string
  created_at: string
}

export default function PatientsPage() {
  const [patients, setPatients] = useState<Patient[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [isModalOpen, setIsModalOpen] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState('')
  const router = useRouter();
  // Form State
  const [formData, setFormData] = useState({
    first_name: '',
    last_name: '',
    age: '',
    gender: 'Male',
    email: '',
    contact: ''
  })

  useEffect(() => {
    fetchPatients()
  }, [])

  // fetchPatients
  const fetchPatients = async () => {
    try {
      setIsLoading(true)
      const token = getToken()
      if (!token) { router.replace('/login'); return }

      const response = await axios.get(`${process.env.NEXT_PUBLIC_API_URL}/api/patients`, {
        headers: { Authorization: `Bearer ${token}` }
      })
      setPatients(response.data)
    } catch (err: any) {
      setError(err.response?.data?.message || 'Failed to load patients.')
    } finally {
      setIsLoading(false)
    }
  }

  const handleAddPatient = async (e: React.FormEvent) => {
    e.preventDefault()
    setIsSubmitting(true)
    setError('')

    try {
      const token = getToken()
      if (!token) { router.replace('/login'); return }

      const response = await axios.post(
        `${process.env.NEXT_PUBLIC_API_URL}/api/patients`,
        formData,
        { headers: { Authorization: `Bearer ${token}` } }
      )
      setPatients([response.data, ...patients])
      setIsModalOpen(false)
      setFormData({ first_name: '', last_name: '', age: '', gender: 'Male', email: '', contact: '' })
    } catch (err: any) {
      setError(err.response?.data?.message || 'Failed to add patient.')
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div className="p-8">
      {/* Header */}
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-foreground mb-2">Patient Registry</h1>
        <p className="text-base text-muted mb-6">Manage and monitor clinical patient data with precision.</p>

        <div className="flex flex-col md:flex-row gap-4 items-start md:items-center justify-between mb-6">
          <div className="flex flex-col sm:flex-row gap-3 flex-1">
            <div className="relative flex-1 max-w-md">
              <input
                type="text"
                placeholder="Search by name or email..."
                className="w-full pl-4 pr-4 py-2 border border-border rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-primary"
              />
            </div>
          </div>

          <button
            onClick={() => setIsModalOpen(true)}
            className="bg-primary hover:bg-blue-700 text-white font-semibold py-2.5 px-6 rounded-lg transition-colors flex items-center gap-2 shadow-sm"
          >
            <UserPlus size={18} />
            Add Patient
          </button>
        </div>
      </div>

      {/* Error Message */}
      {error && (
        <div className="mb-6 p-4 bg-red-50 border border-red-200 text-red-600 rounded-lg text-sm flex items-center justify-between">
          <div className="flex items-center gap-2">
            <X size={16} />
            {error}
          </div>
          <button onClick={() => setError('')} className="text-red-400 hover:text-red-600">Close</button>
        </div>
      )}

      {/* Table */}
      <div className="bg-white border border-border rounded-xl overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border bg-gray-50/50">
                <th className="px-6 py-4 text-left font-semibold text-foreground">Patient Name</th>
                <th className="px-6 py-4 text-left font-semibold text-foreground">Age</th>
                <th className="px-6 py-4 text-left font-semibold text-foreground">Gender</th>
                <th className="px-6 py-4 text-left font-semibold text-foreground">Contact</th>
                <th className="px-6 py-4 text-left font-semibold text-foreground">Action</th>
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                <tr>
                  <td colSpan={5} className="px-6 py-16 text-center text-muted">
                    <Loader2 className="w-8 h-8 animate-spin mx-auto mb-4 text-primary" />
                    Syncing with Clinical Database...
                  </td>
                </tr>
              ) : patients.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-6 py-16 text-center text-muted">
                    <div className="max-w-xs mx-auto">
                      <p className="text-lg font-semibold text-foreground mb-1">No patients found</p>
                      <p className="text-sm mb-4">Start by adding your first clinical patient to the registry.</p>
                      <button onClick={() => setIsModalOpen(true)} className="text-primary font-bold hover:underline">Add Patient Now</button>
                    </div>
                  </td>
                </tr>
              ) : (
                patients.map((patient) => (
                  <tr key={patient.id} className="border-b border-border hover:bg-gray-50/50 transition-colors">
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 bg-gradient-to-br from-blue-50 to-blue-100 rounded-lg flex items-center justify-center font-bold text-primary text-xs border border-blue-200">
                          {patient.first_name.charAt(0)}{patient.last_name?.charAt(0) || ''}
                        </div>
                        <div>
                          <p className="font-semibold text-foreground">{patient.first_name} {patient.last_name}</p>
                          <p className="text-xs text-muted">{patient.email || 'No email provided'}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-6 py-4 text-foreground font-medium">{patient.age}</td>
                    <td className="px-6 py-4">
                      <span className={`px-2 py-1 rounded-md text-xs font-semibold ${patient.gender === 'Male' ? 'bg-blue-50 text-blue-700' : 'bg-pink-50 text-pink-700'
                        }`}>
                        {patient.gender}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-foreground">{patient?.contact || 'No contact'}</td>
                    <td className="px-6 py-4">
                      <Link href={`/patients/${patient.id}`} className="text-primary hover:text-blue-700 font-bold text-sm flex items-center gap-1 transition-colors">
                        <Eye size={16} />
                        View Profile
                      </Link>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Placeholder */}
        <div className="px-6 py-4 border-t border-border flex items-center justify-between bg-gray-50/30">
          <p className="text-sm text-muted">
            {patients.length > 0 ? `Total: ${patients.length} active patients` : 'No data'}
          </p>
        </div>
      </div>

      {/* Add Patient Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl overflow-hidden animate-in fade-in zoom-in duration-200">
            <div className="p-6 border-b border-border flex items-center justify-between bg-gray-50">
              <div>
                <h2 className="text-xl font-bold text-foreground">Register New Patient</h2>
                <p className="text-xs text-muted">Enter clinical details to create a new patient record.</p>
              </div>
              <button onClick={() => setIsModalOpen(false)} className="p-2 hover:bg-gray-200 rounded-full transition-colors">
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleAddPatient} className="p-8">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div>
                  <label className="block text-xs font-bold text-muted uppercase mb-1">First Name</label>
                  <input
                    type="text"
                    required
                    value={formData.first_name}
                    onChange={(e) => setFormData({ ...formData, first_name: e.target.value })}
                    className="w-full px-4 py-2.5 border border-border rounded-lg focus:ring-2 focus:ring-primary focus:outline-none transition-all"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-muted uppercase mb-1">Last Name</label>
                  <input
                    type="text"
                    required
                    value={formData.last_name}
                    onChange={(e) => setFormData({ ...formData, last_name: e.target.value })}
                    className="w-full px-4 py-2.5 border border-border rounded-lg focus:ring-2 focus:ring-primary focus:outline-none transition-all"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-muted uppercase mb-1">Age</label>
                  <input
                    type="number"
                    required
                    value={formData.age}
                    onChange={(e) => setFormData({ ...formData, age: e.target.value })}
                    className="w-full px-4 py-2.5 border border-border rounded-lg focus:ring-2 focus:ring-primary focus:outline-none transition-all"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-muted uppercase mb-1">Gender</label>
                  <select
                    value={formData.gender}
                    onChange={(e) => setFormData({ ...formData, gender: e.target.value })}
                    className="w-full px-4 py-2.5 border border-border rounded-lg focus:ring-2 focus:ring-primary focus:outline-none transition-all"
                  >
                    <option value="Male">Male</option>
                    <option value="Female">Female</option>
                    <option value="Other">Other</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-muted uppercase mb-1">Email Address</label>
                  <input
                    type="email"
                    value={formData.email}
                    onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                    className="w-full px-4 py-2.5 border border-border rounded-lg focus:ring-2 focus:ring-primary focus:outline-none transition-all"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-muted uppercase mb-1">Contact Number</label>
                  <input
                    type="text"
                    value={formData.contact}
                    onChange={(e) => setFormData({ ...formData, contact: e.target.value })}
                    className="w-full px-4 py-2.5 border border-border rounded-lg focus:ring-2 focus:ring-primary focus:outline-none transition-all"
                  />
                </div>
              </div>

              <div className="mt-10 flex gap-4">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="flex-1 px-6 py-3 border border-border rounded-xl font-bold text-foreground hover:bg-gray-50 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="flex-1 bg-primary hover:bg-blue-700 text-white font-bold py-3 rounded-xl transition-all shadow-lg flex items-center justify-center gap-2 disabled:opacity-70"
                >
                  {isSubmitting ? <Loader2 className="w-5 h-5 animate-spin" /> : 'Register Patient'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
