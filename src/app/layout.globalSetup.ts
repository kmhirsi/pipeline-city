// Starts the dev server and the Chrome of the `browser` project once (vite.config.ts), and stops them at the end. Without T44_BROWSER=1
// nothing starts, and the tests that need them are skipped. One server is warm after the first page: each file does not compile the game again.
import { GATE, killTree, serveChrome, startServer } from './layout.servers';

/** The address of the page and of the Chrome, for the tests; null when the gate is shut. */
interface Stage {
  url: string;
  chrome: string;
}

declare module 'vitest' {
  interface ProvidedContext {
    stage: Stage | null;
  }
}

/** The part of vitest's `TestProject` that this file uses (`vitest/node` brings the types of Node into the project). */
interface Project {
  provide: (key: 'stage', value: Stage | null) => void;
}

let stop: (() => Promise<void>) | null = null;

export async function setup(project: Project): Promise<void> {
  if (!GATE) {
    project.provide('stage', null);
    return;
  }
  const dev = await startServer();
  const chrome = await serveChrome();
  stop = async () => {
    await chrome.close();
    killTree(dev.child);
  };
  project.provide('stage', { url: dev.url, chrome: chrome.wsEndpoint() });
}

export async function teardown(): Promise<void> {
  await stop?.();
}
