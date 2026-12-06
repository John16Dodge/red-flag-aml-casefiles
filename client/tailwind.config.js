/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        noir: {
          bg: '#0b0e14',
          panel: '#121722',
          card: '#182030',
          border: '#263147'
        }
      }
    }
  },
  plugins: []
};
