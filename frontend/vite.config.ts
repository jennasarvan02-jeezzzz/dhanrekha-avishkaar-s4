import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vite';

const proxy = {
  '/api': {
    target: 'http://127.0.0.1:8000',
    changeOrigin: true,
  },
};

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@': decodeURIComponent(new URL('./src', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')),
    },
  },
  server: { proxy },
  preview: { proxy },
  build: {
    rolldownOptions: {
      onwarn(warning, defaultHandler) {
        // The runtime is already compiled. Its opt-out is a React Compiler source directive.
        if (warning.code === 'MODULE_LEVEL_DIRECTIVE' && warning.message.includes('react-compiler-runtime/dist/index.js')) return;
        defaultHandler(warning);
      },
      output: {
        codeSplitting: {
          groups: [{ name: 'three-core', test: /[\\/]three[\\/]build[\\/]three\.core\.js$/ }],
        },
      },
    },
  },
});
