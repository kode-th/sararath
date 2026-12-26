import { beforeEach, expect, it, vi } from 'vitest';

import app from '@api/index';

const mocks = vi.hoisted(() => {
  const store = new Map<string, Response>();
  // Hoisted above the app import: the cache middleware looks for `caches` once, at load.
  vi.stubGlobal('caches', {
    open: async () => ({
      match: async (key: string) => store.get(key)?.clone(),
      put: async (key: string, res: Response) => void store.set(key, res),
    }),
  });
  return { store, listSources: vi.fn(), health: vi.fn() };
});

vi.mock('@api/db/client', () => ({ getDb: () => ({}) }));
vi.mock('@api/db/queries/sources', () => ({ listSources: mocks.listSources }));
vi.mock('@api/db/queries/health', () => ({ health: mocks.health }));

const env = { DATABASE_URL: 'postgresql://u:p@host/db', CORS_ORIGINS: '*' };
const ctx = { waitUntil: () => {}, passThroughOnException: () => {}, props: {} };
const get = (path: string) => app.request(path, undefined, env, ctx);

beforeEach(() => {
  vi.clearAllMocks();
  mocks.store.clear();
});

it('answers a repeat request without the database', async () => {
  mocks.listSources.mockResolvedValue([]);
  const first = await get('/v1/sources');
  const second = await get('/v1/sources');
  expect(mocks.listSources).toHaveBeenCalledTimes(1);
  expect(first.headers.get('cache-control')).toBe('s-maxage=3600');
  expect(await second.json()).toEqual(await first.json());
  expect(second.headers.get('access-control-allow-origin')).toBe('*');
});

it('does not cache an error', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  mocks.listSources.mockRejectedValueOnce(new Error('db down')).mockResolvedValue([]);
  expect((await get('/v1/sources')).status).toBe(500);
  expect((await get('/v1/sources')).status).toBe(200);
});

it('never caches health', async () => {
  mocks.health.mockResolvedValue({ db: 'ok', sources: [] });
  await get('/v1/health');
  await get('/v1/health');
  expect(mocks.health).toHaveBeenCalledTimes(2);
});
