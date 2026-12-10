import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { parseEnv } from 'node:util';
import { defineConfig } from 'vite';

const host = '127.0.0.1';
const defaultEnvPath = join(homedir(), 'Documents', 'myproject', 'iflow-agent', '.env');

function localDeepSeek() {
  let allowCredential = false;
  let logger;

  return {
    name: 'local-deepseek',
    apply: 'serve',
    configureServer(server) {
      allowCredential = server.config.server.host === host;
      logger = server.config.logger;
      server.middlewares.use((request, response, next) => {
        if (request.headers.host?.split(':')[0] !== host) {
          response.writeHead(403).end();
          return;
        }
        response.setHeader('Cache-Control', 'no-store');
        response.setHeader('X-Frame-Options', 'DENY');
        next();
      });
    },
    transformIndexHtml() {
      if (!allowCredential) return [];

      let env;
      try {
        env = parseEnv(readFileSync(process.env.IFLOW_AGENT_ENV ?? defaultEnvPath, 'utf8'));
      } catch (error) {
        if (error.code !== 'ENOENT') {
          logger.warn('无法读取本地 DeepSeek 配置，可在页面里手动填写 API Key。');
        }
        return [];
      }

      const deepSeek = env.LLM_BASE_URL?.replace(/\/+$/, '') === 'https://api.deepseek.com';
      if (!deepSeek || !env.LLM_API_KEY?.trim()) return [];

      const config = JSON.stringify({
        key: env.LLM_API_KEY.trim(),
        model: env.LLM_MODEL_ID?.trim() || 'deepseek-flash',
      }).replaceAll('<', '\\u003c');

      return [{
        tag: 'script',
        attrs: { id: 'local-deepseek', type: 'application/json' },
        children: config,
        injectTo: 'head',
      }];
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [localDeepSeek()],
  server: { host, port: 4173, cors: false },
  preview: { host, port: 4174 },
});
