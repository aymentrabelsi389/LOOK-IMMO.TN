/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./*.{js,ts,jsx,tsx}",
    "./components/**/*.{js,ts,jsx,tsx}",
    "./features/**/*.{js,ts,jsx,tsx}",
    "./pages/**/*.{js,ts,jsx,tsx}",
    "./context/**/*.{js,ts,jsx,tsx}",
    "./hooks/**/*.{js,ts,jsx,tsx}",
    "./stores/**/*.{js,ts,jsx,tsx}",
    "./utils/**/*.{js,ts,jsx,tsx}"
  ],
  theme: {
    extend: {
      colors: {
        brand: {
          dark: '#0C1F32',    // New Dark Navy
          primary: '#1E3A8A', // Standard Blue fallback
          teal: '#00A9C7',    // New Teal Blue Accent
          // Same hue, deep enough for white text / text on white (4.7:1, WCAG AA);
          // #00A9C7 is only 2.8:1, so keep it for icons, borders and highlights.
          'teal-dark': '#007F99',
          grey: '#64748B',    // Metallic Grey
          light: '#F8FAFC',   // Light Background
        }
      },
      fontFamily: {
        sans: ['Inter', 'sans-serif'],
        serif: ['Playfair Display', 'serif'],
        luxury: ['Cormorant Garamond', 'serif'],
      },
      boxShadow: {
        'soft': '0 10px 40px -10px rgba(0,0,0,0.08)',
        'glow': '0 0 20px rgba(0, 169, 199, 0.3)',
      }
    },
  },
  plugins: [],
}
