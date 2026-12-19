/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', '-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'Roboto', 'sans-serif'],
        mono: ['JetBrains Mono', 'ui-monospace', 'SFMono-Regular', 'Menlo', 'Monaco', 'Consolas', 'monospace'],
      },
      colors: {
        canvas: '#F8FAFC',
        surface: '#FFFFFF',
        borderline: '#E2E8F0',
        ink: {
          primary: '#0F172A',
          secondary: '#64748B',
          muted: '#94A3B8',
        },
        brand: {
          DEFAULT: '#2563EB',
          hover: '#1D4ED8',
          soft: '#EFF6FF',
          border: '#BFDBFE',
        },
        status: {
          pass: '#10B981',
          'pass-bg': '#ECFDF5',
          'pass-border': '#A7F3D0',
          'pass-text': '#065F46',
          blocker: '#EF4444',
          'blocker-bg': '#FEF2F2',
          'blocker-border': '#FECACA',
          'blocker-text': '#991B1B',
          unknown: '#F59E0B',
          'unknown-bg': '#FFFBEB',
          'unknown-border': '#FDE68A',
          'unknown-text': '#92400E',
          na: '#64748B',
          'na-bg': '#F1F5F9',
          'na-border': '#CBD5E1',
          'na-text': '#475569',
        },
      },
      boxShadow: {
        xs: '0 1px 2px 0 rgba(15, 23, 42, 0.04)',
        card: '0 1px 3px 0 rgba(15, 23, 42, 0.05), 0 1px 2px -1px rgba(15, 23, 42, 0.03)',
        panel: '0 4px 16px -4px rgba(15, 23, 42, 0.08), 0 2px 4px -2px rgba(15, 23, 42, 0.04)',
        floating: '0 10px 28px -6px rgba(15, 23, 42, 0.14), 0 4px 10px -4px rgba(15, 23, 42, 0.06)',
      },
      animation: {
        'scan-line': 'scanLine 2.4s ease-in-out infinite',
        'pulse-ring': 'pulseRing 2s cubic-bezier(0.4, 0, 0.6, 1) infinite',
        'fade-in': 'fadeIn 0.2s ease-out',
        'slide-up': 'slideUp 0.25s cubic-bezier(0.16, 1, 0.3, 1)',
      },
      keyframes: {
        scanLine: {
          '0%': { transform: 'translateY(0%)', opacity: '0.15' },
          '10%': { opacity: '0.9' },
          '50%': { transform: 'translateY(100%)', opacity: '0.9' },
          '90%': { opacity: '0.9' },
          '100%': { transform: 'translateY(0%)', opacity: '0.15' },
        },
        pulseRing: {
          '0%, 100%': { opacity: '1', transform: 'scale(1)' },
          '50%': { opacity: '0.45', transform: 'scale(1.18)' },
        },
        fadeIn: {
          '0%': { opacity: '0' },
          '100%': { opacity: '1' },
        },
        slideUp: {
          '0%': { opacity: '0', transform: 'translateY(8px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
      },
    },
  },
  plugins: [],
};
