import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv, type Plugin } from 'vite';
import { handleJobsApiRequest } from './server/jobsProxy.ts';

function jobsProxyPlugin(): Plugin {
  const mount = (middlewares: {
    use: (
      path: string,
      handler: (
        req: import('node:http').IncomingMessage,
        res: import('node:http').ServerResponse,
      ) => void,
    ) => void;
  }) => {
    middlewares.use('/api/jobs', (req, res) => {
      void handleJobsApiRequest(req, res, { isProd: false });
    });
  };

  return {
    name: 'jobs-server-proxy',
    configureServer(server) {
      mount(server.middlewares);
    },
    configurePreviewServer(server) {
      mount(server.middlewares);
    },
  };
}

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  // Load server-only env vars (without VITE_ prefix) into Node process.env ONLY.
  // Vite still only exposes VITE_* variables to client browser bundles.
  const serverEnv = loadEnv(mode, process.cwd(), '');
  for (const key of [
    'GOOGLE_SHEET_ID',
    'GOOGLE_SHEET_CSV_URL',
    'GOOGLE_SHEET_TAB',
    'MAX_JOB_AGE_DAYS',
    'SYNC_INCLUDE_FIT_NOTES',
  ]) {
    if (!process.env[key] && serverEnv[key]) {
      process.env[key] = serverEnv[key];
    }
  }

  return {
    plugins: [react(), jobsProxyPlugin()],
  };
});
