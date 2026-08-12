import { execFile, spawn } from 'node:child_process';
import { once } from 'node:events';
import { access } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { chromium } from '@playwright/test';

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const portableDirectory = resolve(projectRoot, 'dist-portable', 'critical-facilities-lab');
const port = 8000;
const address = `http://127.0.0.1:${port}/`;

async function waitForServer() {
  for (let attempt = 0; attempt < 50; attempt += 1) {
    try {
      const response = await fetch(address);
      if (response.ok) return;
    } catch {
      // The foreground static server may still be binding its loopback socket.
    }
    await new Promise((resolvePromise) => setTimeout(resolvePromise, 100));
  }
  throw new Error('The staged portable static server did not start on port 8000.');
}

async function stopServer(server) {
  if (server.exitCode !== null) return;
  if (process.platform === 'win32') {
    await new Promise((resolvePromise, rejectPromise) => {
      execFile('taskkill.exe', ['/PID', String(server.pid), '/T', '/F'], (error) => {
        if (error === null) resolvePromise();
        else rejectPromise(error);
      });
    });
  } else {
    server.kill();
  }
  await Promise.race([
    once(server, 'exit'),
    new Promise((resolvePromise) => setTimeout(resolvePromise, 5_000)),
  ]);
  if (server.exitCode === null) {
    throw new Error('The staged portable static server did not stop.');
  }
}

await Promise.all([
  access(resolve(portableDirectory, 'local_server.py')),
  access(resolve(portableDirectory, 'www', 'index.html')),
  access(resolve(portableDirectory, 'www', 'sw.js')),
]);

const python = process.platform === 'win32' ? 'python' : 'python3';
const server = spawn(python, ['-u', 'local_server.py'], {
  cwd: portableDirectory,
  stdio: 'ignore',
  windowsHide: true,
});
let browser;
try {
  await waitForServer();
  browser = await chromium.launch();
  const context = await browser.newContext();
  const page = await context.newPage();
  const requests = [];
  page.on('request', (request) => {
    if (new URL(request.url()).origin !== 'http://127.0.0.1:8000') {
      requests.push(request.url());
    }
  });

  await page.goto(address, { waitUntil: 'networkidle' });
  await page.waitForFunction(async () => {
    if (!('serviceWorker' in navigator)) return false;
    await navigator.serviceWorker.ready;
    return true;
  });
  await page.evaluate(async () => {
    const registrations = await navigator.serviceWorker.getRegistrations();
    await Promise.all(registrations.map((registration) => registration.unregister()));
    await Promise.all(
      (await globalThis.caches.keys()).map((cacheName) => globalThis.caches.delete(cacheName)),
    );
  });
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForFunction(
    async () => (await navigator.serviceWorker.getRegistration())?.active?.state === 'activated',
  );
  await context.setOffline(true);
  await page.reload();

  const currentHmi = await page
    .locator('[data-build-marker="phase-5-integrated-scenario"]')
    .count();
  const embraMark = await page.getByTestId('embra-mark').count();
  const pageTitle = await page.title();
  if (currentHmi !== 1 || embraMark !== 1 || pageTitle !== 'EMBRA' || requests.length !== 0) {
    throw new Error(
      'The staged portable HMI did not pass EMBRA branding, current-shell, or offline-request checks.',
    );
  }
  console.log(`Verified portable offline reload at ${address}`);
} finally {
  await browser?.close();
  await stopServer(server);
}
