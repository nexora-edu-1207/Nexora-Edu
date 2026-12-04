/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    './app/**/*.{js,ts,jsx,tsx,mdx}',
    './pages/**/*.{js,ts,jsx,tsx,mdx}',
    './components/**/*.{js,ts,jsx,tsx,mdx}',
    './styles/**/*.css',
  ],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        background: '#050907',
        foreground: '#F4F7F5',
        forest: {
          950: '#050907', // Pitch Black Forest (Primary Base)
          900: '#0A120E', // Canopy Card Base
          850: '#0F1A14', // Deep Pine Panel
          800: '#15241C', // Elevated Interactive Surface
          700: '#1D3227', // Structural Forest Hairline Border
          600: '#284536', // Muted Pine Accent
          400: '#7C9285', // Moss Secondary Label
          300: '#BAC9C0', // Sage Body Secondary
        },
        cloud: {
          DEFAULT: '#F4F7F5', // Cloud White (Secondary Brand Color)
          bright: '#FFFFFF',
          soft: '#DCE4DF',
          deep: '#C6D2CB',
        },
        surface: {
          DEFAULT: '#0A120E',
          card: 'rgba(10, 18, 14, 0.92)',
          hover: 'rgba(21, 36, 28, 0.96)',
        },
        cyber: {
          cyan: '#F4F7F5',
          blue: '#DCE4DF',
          violet: '#F4F7F5',
          pink: '#E2E8E4',
          magenta: '#F4F7F5',
          amber: '#F59E0B',
          emerald: '#34D399',
        },
      },
      fontFamily: {
        title: ["'Qurova'", 'var(--font-urbanist)', 'sans-serif'],
        display: ["'Clash Display'", 'var(--font-urbanist)', 'sans-serif'],
        sans: ['var(--font-urbanist)', 'system-ui', 'sans-serif'],
        mono: ['var(--font-urbanist)', 'monospace'],
      },
      animation: {
        'pulse-glow': 'pulseGlow 3s cubic-bezier(0.4, 0, 0.6, 1) infinite',
        'spin-slow': 'spin 8s linear infinite',
        'float': 'float 4s ease-in-out infinite',
        'shimmer': 'shimmer 2.5s linear infinite',
      },
      keyframes: {
        pulseGlow: {
          '0%, 100%': { opacity: '0.5', transform: 'scale(1)' },
          '50%': { opacity: '0.85', transform: 'scale(1.02)' },
        },
        float: {
          '0%, 100%': { transform: 'translateY(0px)' },
          '50%': { transform: 'translateY(-5px)' },
        },
        shimmer: {
          '0%': { backgroundPosition: '-200% 0' },
          '100%': { backgroundPosition: '200% 0' },
        },
      },
      backgroundImage: {
        'gradient-radial': 'radial-gradient(var(--tw-gradient-stops))',
        'cyber-mesh':
          'radial-gradient(at 0% 0%, rgba(29, 50, 39, 0.25) 0px, transparent 50%), radial-gradient(at 100% 100%, rgba(15, 26, 20, 0.3) 0px, transparent 55%)',
      },
    },
  },
  plugins: [],
};
