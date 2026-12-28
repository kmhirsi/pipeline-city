// What every gated browser test needs once: a dev server on a free port and a Chrome. `layout.globalSetup.ts` starts both for the whole
// `browser` project, and `layout.harness.ts` hands them to the tests. Not a test file. The node modules are typed in `layout.node.ts`.
import * as playwright from 'playwright-core';
import * as node from './layout.node';

export const GATE = node.isSet(node.env('T44_BROWSER'));
export const ROOT: string = node.nodeUrl.fileURLToPath(new URL('../../', import.meta.url));

/** A free port on this machine (never a fixed one: another session may hold it). */
export const freePort = async (): Promise<number> =>
  new Promise((resolve, reject) => {
    const s = node.net.createServer();
    s.once('error', reject);
    s.listen(0, () => {
      const p = s.address().port;
      s.close(() => {
        resolve(p);
      });
    });
  });
export const sleep = async (ms: number): Promise<void> =>
  new Promise<void>((resolve) => {
    setTimeout(resolve, ms);
  });
export const answers = async (url: string): Promise<boolean> => {
  try {
    const response = await fetch(url);
    return response.ok;
  } catch {
    return false;
  }
};

/** Stops a child and its children: on Windows `kill` stops only the child, and the dev server's helpers would stay. */
export function killTree(child: Pick<node.ChildProcess, 'pid' | 'exitCode' | 'kill'> | undefined): void {
  if (child?.pid === undefined || child.exitCode !== null) {
    return;
  }
  if (node.nodeProcess.platform === 'win32') {
    node.childProcess.spawnSync('taskkill', ['/pid', String(child.pid), '/T', '/F'], { stdio: 'ignore' });
  } else {
    child.kill();
  }
}

interface Dev {
  child: node.ChildProcess;
  url: string;
  exited: () => number | null;
}

/** Polls `dev` until its address answers: fails when the server exits, or after 100 tries. */
async function waitForServer(dev: Dev, tries = 0): Promise<void> {
  if (await answers(dev.url)) {
    return;
  }
  const code = dev.exited();
  if (code !== null) {
    throw new Error(`the dev server exited with ${code}`);
  }
  if (tries > 100) {
    killTree(dev.child);
    throw new Error('the dev server did not start');
  }
  await sleep(300);
  await waitForServer(dev, tries + 1);
}

export async function startServer(): Promise<Dev> {
  const port = await freePort();
  const url = `http://localhost:${port}/`;
  const child = node.childProcess.spawn(
    node.nodeProcess.execPath,
    [node.viteBin, '--port', String(port), '--strictPort'],
    { cwd: ROOT, stdio: 'ignore' },
  );
  let code: number | null = null;
  child.on('exit', (c) => {
    code = c ?? -1;
  });
  const dev: Dev = { child, url, exited: () => code };
  await waitForServer(dev);
  return dev;
}

/** Chrome on the real GPU, headless too (as tools/shot.mjs): software GL is several times slower at 1920 x 1080. */
const chromeOptions = (): playwright.LaunchOptions => {
  const path = node.env('CHROME_PATH');
  return {
    headless: true,
    ...(node.isSet(path) ? { executablePath: path } : { channel: 'chrome' }),
    args: [
      ...(node.isSet(node.env('SOFTWARE'))
        ? ['--use-gl=swiftshader', '--enable-unsafe-swiftshader']
        : ['--enable-gpu', '--use-angle=d3d11', '--enable-gpu-rasterization']),
      '--ignore-gpu-blocklist',
    ],
  };
};

/** The one Chrome of a run. Its tests connect to it: the shaders that the first page compiled are there for the next ones. */
export const serveChrome = async (): Promise<playwright.BrowserServer> =>
  playwright.chromium.launchServer(chromeOptions());

/** The Chrome of the run, or a fresh one when that has died: one crash then fails one test, not all that follow. */
export async function reachChrome(endpoint: string): Promise<playwright.Browser> {
  try {
    return await playwright.chromium.connect(endpoint);
  } catch {
    return playwright.chromium.launch(chromeOptions());
  }
}
