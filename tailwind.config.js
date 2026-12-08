/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        ink: '#05070F',
        brand: {
          DEFAULT: '#7c3aed',
          light: '#c084fc',
          dark: '#4f46e5',
        },
      },
    },
  },
  plugins: [],
};
