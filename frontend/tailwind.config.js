/** @type {import('tailwindcss').Config} */
module.exports = {
  darkMode: ["class"],
  content: [
    './src/**/*.{js,jsx,ts,tsx}',
  ],
  theme: {
    extend: {
      colors: {
        background: '#050505',
        foreground: '#E0E0E0',
        primary: {
          DEFAULT: '#00F0FF',
          foreground: '#000000'
        },
        secondary: {
          DEFAULT: '#BD00FF',
          foreground: '#FFFFFF'
        },
        accent: {
          DEFAULT: '#00FF94',
          foreground: '#000000'
        },
        destructive: {
          DEFAULT: '#FF2A6D',
          foreground: '#FFFFFF'
        },
        muted: {
          DEFAULT: '#1A1A1A',
          foreground: '#888888'
        },
        border: '#333333',
        input: '#111111',
        ring: '#00F0FF',
        card: {
          DEFAULT: '#0A0A0A',
          foreground: '#E0E0E0'
        },
        popover: {
          DEFAULT: '#0A0A0A',
          foreground: '#E0E0E0'
        }
      },
      fontFamily: {
        heading: ['Rajdhani', 'sans-serif'],
        body: ['Chakra Petch', 'sans-serif'],
        mono: ['JetBrains Mono', 'monospace']
      },
      borderRadius: {
        lg: '0.75rem',
        md: '0.5rem',
        sm: '0.125rem'
      },
      boxShadow: {
        'neon-primary': '0 0 15px rgba(0, 240, 255, 0.5)',
        'neon-secondary': '0 0 15px rgba(189, 0, 255, 0.5)',
        'neon-accent': '0 0 15px rgba(0, 255, 148, 0.5)'
      },
      keyframes: {
        pulse: {
          '0%, 100%': { opacity: 1 },
          '50%': { opacity: 0.5 }
        },
        shimmer: {
          '0%': { backgroundPosition: '-1000px 0' },
          '100%': { backgroundPosition: '1000px 0' }
        }
      },
      animation: {
        pulse: 'pulse 2s cubic-bezier(0.4, 0, 0.6, 1) infinite',
        shimmer: 'shimmer 2s infinite linear'
      }
    }
  },
  plugins: [require("tailwindcss-animate")]
}