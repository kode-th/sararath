import { Hono } from 'hono';
import { cache } from 'hono/cache';

import type { Env } from '@api/env';

import { articlesRoute } from './articles';
import { categoriesRoute } from './categories';
import { healthRoute } from './health';
import { runsRoute } from './runs';
import { sourcesRoute } from './sources';
import { suggestRoute } from './suggest';

// Each sub-app is mounted at its resource prefix; `index.ts` owns the `/v1` base.
export const routes = new Hono<{ Bindings: Env }>()
  // Mounted before the cache so it always reports the live database.
  .route('/health', healthRoute)
  // Each database query keeps Neon awake and spends its monthly compute allowance.
  // `s-maxage` leaves browsers out, so a reload is at most one hour behind.
  .use(
    cache({ cacheName: 'sararath-api', cacheControl: 's-maxage=3600', onCacheNotAvailable: false }),
  )
  .route('/articles', articlesRoute)
  .route('/categories', categoriesRoute)
  .route('/suggest', suggestRoute)
  .route('/runs', runsRoute)
  .route('/sources', sourcesRoute);
