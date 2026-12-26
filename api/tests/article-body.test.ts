import { expect, it, vi } from 'vitest';

import { getDb } from '@api/db/client';
import { getArticleRow, listArticleRows } from '@api/db/queries/articles';

it('reads the full body for one article and only an excerpt for a list', async () => {
  const sent: string[] = [];
  vi.stubGlobal('fetch', async (_url: string, init: { body: string }) => {
    sent.push(init.body);
    return Response.json({ fields: [], rows: [], rowCount: 0, command: 'SELECT' });
  });
  const db = getDb({ DATABASE_URL: 'postgresql://u:p@host.example/db' });

  await getArticleRow(db, '11111111-1111-1111-1111-111111111111');
  await listArticleRows(db, {}, null, 1);

  const excerpt = JSON.stringify('left("articles"."body_text", 600)').slice(1, -1);
  expect(sent).toHaveLength(2);
  expect(sent[0]).not.toContain(excerpt);
  expect(sent[1]).toContain(excerpt);
});
