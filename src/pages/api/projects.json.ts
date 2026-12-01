import type { APIRoute } from 'astro';
import { getCollection } from 'astro:content';
import { fetchProjectMetadata } from '../../config/github-projects';

export const GET: APIRoute = async () => {
  const [zh, en] = await Promise.all([getCollection('zh'), getCollection('en')]);
  const repos = new Set(
    [...zh, ...en]
      .filter(({ data }) => data.kind === 'projects' && !data.draft)
      .flatMap(({ data }) => (data.projects ?? []).map(({ repo }) => repo)),
  );

  const { metadata, count, total } = await fetchProjectMetadata(repos);
  const complete = count === total;
  const unavailable = !complete && count === 0;

  return Response.json(metadata, {
    status: unavailable ? 503 : 200,
    headers: {
      'Cache-Control': unavailable ? 'no-store' : 'public, max-age=60',
      'Vercel-CDN-Cache-Control': complete
        ? 'public, s-maxage=43200, stale-while-revalidate=86400, stale-if-error=604800'
        : unavailable
          ? 'no-store'
          : 'public, s-maxage=60',
    },
  });
};
