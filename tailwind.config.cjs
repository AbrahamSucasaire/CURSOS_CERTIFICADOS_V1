/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    './app/**/*.{js,ts,jsx,tsx}',
    './components/**/*.{js,ts,jsx,tsx}',
    './pages/**/*.{js,ts,jsx,tsx}',
  ],
  safelist: [
    // Palette background classes used by courses (add more if you extend the palette)
    'bg-2563eb', // fallback if someone stores hex without # (not common)
    'bg-blue-600',
    'bg-emerald-500',
    'bg-orange-500',
    'bg-red-500',
    'bg-indigo-500',
    'bg-violet-500',
    'bg-cyan-500',
    'bg-amber-500',
    'bg-blue-500',
    'bg-lime-500',
    'bg-pink-500',
    'bg-sky-400',
    'bg-purple-600',
    'bg-green-500',
    // Common utility classes used alongside dynamic backgrounds
    'text-white',
  ],
  theme: {
    extend: {},
  },
  plugins: [],
}
