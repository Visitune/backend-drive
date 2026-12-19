import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  // Chemins relatifs : marche à la racine OU dans un sous-dossier (https://<user>.github.io/<repo>/)
  base: './',
  plugins: [react(), tailwindcss()],
});
