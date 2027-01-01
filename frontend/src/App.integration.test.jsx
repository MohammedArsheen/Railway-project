// @vitest-environment jsdom
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { test, expect, vi } from 'vitest';
import App from './App.jsx';

const base = process.env.RAILVISION_TEST_BASE;
test.runIf(Boolean(base))('React dashboard receives real local API telemetry, changes modes and handles disconnected/recovered requests', async () => {
  const originalFetch = globalThis.fetch;
  let unavailable = false;
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  vi.stubGlobal('fetch', (resource, options) => {
    if (unavailable) return Promise.reject(new Error('Controlled connection loss'));
    return originalFetch(new URL(resource, base), options);
  });
  const mount = document.createElement('div');
  document.body.appendChild(mount);
  const root = createRoot(mount);
  const node = id => mount.querySelector('[data-testid="' + id + '"]');
  const text = id => node(id)?.textContent || '';
  async function waitUntil(predicate, ms = 10000) {
    const limit = Date.now() + ms;
    while (Date.now() < limit) {
      if (predicate()) return;
      await act(async () => { await new Promise(resolve => setTimeout(resolve, 80)); });
    }
    throw new Error('Timed out; current telemetry: ' + text('telemetry-status') + ' / ' + text('coach-occupancy'));
  }
  async function click(label) {
    const b = [...mount.querySelectorAll('button')].find(e => e.textContent.trim() === label);
    expect(b).toBeDefined();
    await act(async () => b.click());
  }
  async function post(count) {
    const r = await originalFetch(new URL('/api/train/12635/coach/GS1?occupancy='+count+'&passenger_count='+count+'&source=synthetic', base), {method:'POST'});
    expect(r.status).toBe(200);
  }
  try {
    await act(async () => root.render(<App />));
    await waitUntil(()=>text('telemetry-status').includes('API connected') && mount.querySelectorAll('.schematic-coach-btn').length === 13);
    await waitUntil(()=>text('coach-occupancy') === '—');
    await post(65);
    await waitUntil(()=>text('coach-occupancy') === '65%');
    expect(text('coach-count')).toBe('65 / 100');
    expect(text('coach-source')).toContain('Synthetic test');
    await act(async () => {
      const select = mount.querySelector('.platform-select-dropdown');
      select.value='p1';
      select.dispatchEvent(new Event('change', {bubbles:true}));
    });
    expect(mount.querySelectorAll('.admin-track-row').length).toBe(1);
    await click('Illustrative demo');
    expect(text('telemetry-status')).toContain('DEMO MODE');
    await click('Demo peak');
    expect(text('coach-occupancy')).toBe('90%');
    await click('API telemetry');
    await waitUntil(()=>text('coach-occupancy') === '65%');
    unavailable = true;
    await waitUntil(()=>text('telemetry-status').includes('API offline'));
    expect(text('coach-occupancy')).toBe('—');
    unavailable=false;
    await post(42);
    await waitUntil(()=>text('coach-occupancy') === '42%');
    expect(text('telemetry-status')).toContain('API connected');
  } finally {
    await act(async () => root.unmount());
    mount.remove();
    vi.unstubAllGlobals();
    delete globalThis.IS_REACT_ACT_ENVIRONMENT;
  }
}, 35000);
