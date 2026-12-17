import { defineConfig, type Plugin } from 'vite';

function v3SlashRedirect(): Plugin {
  const applyMiddleware = (middlewares: {
    use: (
      fn: (
        req: { url?: string },
        res: { writeHead: (status: number, headers: Record<string, string>) => void; end: () => void },
        next: () => void,
      ) => void,
    ) => void;
  }): void => {
    middlewares.use((req, res, next) => {
      if (req.url === '/v3') {
        res.writeHead(302, { Location: '/v3/' });
        res.end();
        return;
      }
      next();
    });
  };
  return {
    name: 'v3-slash-redirect',
    configureServer(server) {
      applyMiddleware(server.middlewares);
    },
    configurePreviewServer(server) {
      applyMiddleware(server.middlewares);
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [v3SlashRedirect()],
  server: {
    host: true,
    port: 5173,
    allowedHosts: true,
  },
  preview: {
    host: true,
    port: 4173,
    allowedHosts: true,
  },
  build: {
    target: 'es2022',
    rollupOptions: {
      input: {
        main: new URL('./index.html', import.meta.url).pathname,
        v3: new URL('./v3/index.html', import.meta.url).pathname,
      },
    },
  },
});

