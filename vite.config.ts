import { existsSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { defineConfig, type Plugin } from 'vite';
// Build helpers run in Node, not in the browser application.
import { prepareData, TOKEN_FILE } from './tools/lib/build-data.mjs';

const root = import.meta.dirname;
// Every folder under concepts/ with an index.html is a concept Home page.
const concepts = readdirSync(join(root, 'concepts'), { withFileTypes: true })
  .filter(entry => entry.isDirectory() && existsSync(join(root, 'concepts', entry.name, 'index.html')))
  .map(entry => `concepts/${entry.name}/index.html`).sort();
const pages = ['index.html', 'deck/index.html', 'concepts/index.html', ...concepts, 'brandkit/index.html'];

function projectData(): Plugin {
  return {
    name: 'project-data',
    buildStart() { prepareData(); },
    configureServer(server) {
      prepareData();
      server.watcher.add(TOKEN_FILE);
    },
    handleHotUpdate({ file, server, timestamp }) {
      if (file !== TOKEN_FILE) return;
      prepareData();
      for (const generated of ['tokens.css', 'icons.ts']) {
        for (const module of server.moduleGraph.getModulesByFile(join(root, 'src/generated', generated)) || []) {
          server.moduleGraph.invalidateModule(module, undefined, timestamp, true);
        }
      }
      server.ws.send({ type: 'full-reload' });
      return [];
    },
  };
}

// The preview build is the public deck: remove speaker notes from the shipped HTML.
// Hiding them in the UI is not enough, the text would still be in view-source.
function stripSpeakerNotes(): Plugin {
  return {
    name: 'strip-speaker-notes',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler: html => html.replace(/<aside\b[^>]*\bclass="deck-notes"[^>]*>[\s\S]*?<\/aside>/g, ''),
    },
  };
}

export default defineConfig(({ mode }) => ({
  appType: 'mpa',
  plugins: mode === 'preview' ? [projectData(), stripSpeakerNotes()] : [projectData()],
  server: { host: '127.0.0.1', port: 5180, strictPort: true, open: '/deck/' },
  preview: { host: '127.0.0.1', port: 4173, strictPort: true },
  build: {
    outDir: 'dist',
    rolldownOptions: {
      input: (mode === 'preview' ? ['index.html', 'deck/index.html'] : pages)
        .map(page => resolve(root, page)),
    },
  },
}));