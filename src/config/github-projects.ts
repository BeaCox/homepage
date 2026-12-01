import { z } from 'astro:content';

export interface ProjectLiveMetadata {
  stars: number;
  language: string | null;
  topics: string[];
}

const repoSchema = z.object({
  visibility: z.literal('public'),
  stargazers_count: z.number().int().nonnegative(),
  language: z.string().nullable(),
  topics: z.array(z.string()),
});

export async function fetchProjectMetadata(
  repos: Iterable<string>,
  timeoutMs = 4000,
): Promise<{ metadata: Record<string, ProjectLiveMetadata>; count: number; total: number }> {
  const uniqueRepos = [...new Set(repos)];
  const headers = new Headers({
    Accept: 'application/vnd.github+json',
    'User-Agent': 'BeaCox-homepage',
    'X-GitHub-Api-Version': '2026-03-10',
  });
  const token = process.env.GITHUB_TOKEN?.trim();
  if (token) headers.set('Authorization', `Bearer ${token}`);

  const results = await Promise.allSettled(
    uniqueRepos.map(async (repo) => {
      const response = await fetch(`https://api.github.com/repos/${repo}`, {
        headers,
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (!response.ok) throw new Error(`${repo}: HTTP ${response.status}`);
      const data = repoSchema.parse(await response.json());
      return [
        repo,
        {
          stars: data.stargazers_count,
          language: data.language,
          topics: data.topics.slice(0, 4),
        },
      ] as const;
    }),
  );

  const entries = results.flatMap((result) =>
    result.status === 'fulfilled' ? [result.value] : [],
  );

  return {
    metadata: Object.fromEntries(entries),
    count: entries.length,
    total: uniqueRepos.length,
  };
}

const initialMetadataCache = new Map<string, Promise<Record<string, ProjectLiveMetadata>>>();

/** Memoizes a single build-time GitHub metadata fetch per unique repo set across locales. */
export function getInitialProjectMetadata(
  repos: Iterable<string>,
): Promise<Record<string, ProjectLiveMetadata>> {
  const uniqueRepos = [...new Set(repos)].sort();
  if (uniqueRepos.length === 0) return Promise.resolve({});

  const cacheKey = uniqueRepos.join('\n');
  let pending = initialMetadataCache.get(cacheKey);
  if (!pending) {
    pending = fetchProjectMetadata(uniqueRepos, 3000)
      .then(({ metadata }) => metadata)
      .catch(() => ({}));
    initialMetadataCache.set(cacheKey, pending);
  }
  return pending;
}
