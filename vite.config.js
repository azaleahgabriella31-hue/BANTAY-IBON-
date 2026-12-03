import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { defineConfig } from 'vite';
import dotenv from 'dotenv';

dotenv.config({ override: true });

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function collectHtmlInputs() {
  const inputs = {
    main: path.resolve(__dirname, 'index.html'),
  };

  const groups = ['src/pages', 'src/admin'];
  for (const group of groups) {
    const groupDir = path.resolve(__dirname, group);
    if (!fs.existsSync(groupDir)) continue;
    for (const folder of fs.readdirSync(groupDir)) {
      const htmlPath = path.resolve(groupDir, folder, `${folder}.html`);
      if (fs.existsSync(htmlPath)) {
        inputs[`${group.replace('/', '_')}_${folder}`] = htmlPath;
      }
    }
  }
  return inputs;
}

export default defineConfig(() => {
  const env = dotenv.config({ override: true }).parsed || {};
  const supabaseUrl = process.env.VITE_SUPABASE_URL || env.VITE_SUPABASE_URL || 'https://odaddguibuviddwgwdqy.supabase.co';
  const supabaseAnonKey = process.env.VITE_SUPABASE_ANON_KEY || env.VITE_SUPABASE_ANON_KEY || '';

  return {
    appType: 'mpa',
    define: {
      'import.meta.env.VITE_SUPABASE_URL': JSON.stringify(supabaseUrl),
      'import.meta.env.VITE_SUPABASE_ANON_KEY': JSON.stringify(supabaseAnonKey),
    },
    plugins: [
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error) {
          if (error) return;
          const distDir = path.resolve(__dirname, 'dist');
          const srcAssets = path.resolve(__dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, { recursive: true, force: true });
          }
          const sharedAssets = path.resolve(__dirname, 'src/shared/assets');
          const distSharedAssets = path.resolve(distDir, 'src/shared/assets');
          if (fs.existsSync(distDir) && fs.existsSync(sharedAssets)) {
            fs.cpSync(sharedAssets, distSharedAssets, { recursive: true, force: true });
          }
        },
      },
    ],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    build: {
      rollupOptions: {
        input: collectHtmlInputs(),
      },
    },
    server: {
      allowedHosts: true,
      hmr: process.env.DISABLE_HMR !== 'true',
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
