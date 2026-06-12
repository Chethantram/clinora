import type { Config } from "tailwindcss"

const config = {
  darkMode: ["class"],
  content: [
    './pages/**/*.{ts,tsx}',
    './components/**/*.{ts,tsx}',
    './app/**/*.{ts,tsx}',
    './src/**/*.{ts,tsx}',
  ],
  theme: {
    extend: {
      colors: {
        background: '#f9f9ff',
        foreground: '#191b23',
        primary: '#0058be',
        'primary-dark': '#004395',
        'primary-light': '#2170e4',
        secondary: '#585f6c',
        tertiary: '#924700',
        'tertiary-dark': '#723600',
        'tertiary-light': '#b75b00',
        success: '#10b981',
        warning: '#f59e0b',
        danger: '#ef4444',
        error: '#ba1a1a',
        border: '#e5e7eb',
        card: '#ffffff',
        'card-hover': '#f9f9ff',
        muted: '#6b7280',
        'surface-dim': '#d8d9e3',
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
      },
      fontSize: {
        'label-sm': ['12px', { lineHeight: '1', letterSpacing: '0.05em', fontWeight: '600' }],
        'caption': ['12px', { lineHeight: '1.4', fontWeight: '400' }],
        'body-md': ['14px', { lineHeight: '1.5', fontWeight: '400' }],
        'body-lg': ['16px', { lineHeight: '1.6', fontWeight: '400' }],
      },
      borderRadius: {
        sm: '0.125rem',
        DEFAULT: '0.25rem',
        md: '0.375rem',
        lg: '0.5rem',
        xl: '0.75rem',
        full: '9999px',
      },
      spacing: {
        'xs': '4px',
        'sm': '8px',
        'md': '16px',
        'lg': '24px',
        'xl': '32px',
      },
      boxShadow: {
        'sm': '0 1px 2px 0 rgba(0, 0, 0, 0.05)',
        'md': '0 4px 6px -1px rgba(0, 0, 0, 0.1), 0 2px 4px -1px rgba(0, 0, 0, 0.06)',
        'lg': '0 10px 15px -3px rgba(0, 0, 0, 0.1), 0 4px 6px -2px rgba(0, 0, 0, 0.05)',
        'elevation-1': '0 4px 4px rgba(0, 0, 0, 0.05)',
        'elevation-2': '0 12px 12px rgba(0, 0, 0, 0.10)',
      },
    },
  },
  plugins: [require("tailwindcss-animate")],
} satisfies Config

export default config
