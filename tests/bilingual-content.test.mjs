import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { brotliDecompressSync } from 'node:zlib';
import { createMarkdownProcessor, parseFrontmatter } from '@astrojs/markdown-remark';
import { rehypeSectionLayouts } from '../src/config/rehype-section-layouts.mjs';

const REPO_PATTERN = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/;
const WOFF2_KNOWN_TAGS = [
  'cmap', 'head', 'hhea', 'hmtx', 'maxp', 'name', 'OS/2', 'post', 'cvt ', 'fpgm',
  'glyf', 'loca', 'prep', 'CFF ', 'VORG', 'EBDT', 'EBLC', 'gasp', 'hdmx', 'kern',
  'LTSH', 'PCLT', 'VDMX', 'vhea', 'vmtx', 'BASE', 'GDEF', 'GPOS', 'GSUB', 'EBSC',
  'JSTF', 'MATH', 'CBDT', 'CBLC', 'COLR', 'CPAL', 'SVG ', 'sbix', 'acnt', 'avar',
  'bdat', 'bloc', 'bsln', 'cvar', 'fdsc', 'feat', 'fmtx', 'fvar', 'gvar', 'hsty',
  'just', 'lcar', 'mort', 'morx', 'opbd', 'prop', 'trak', 'Zapf', 'Silf', 'Glat',
  'Gloc', 'Feat', 'Sill',
];

function readUIntBase128(buf, offset) {
  let accum = 0;
  for (let i = 0; i < 5; i++) {
    const byte = buf[offset++];
    accum = (accum << 7) | (byte & 0x7f);
    if ((byte & 0x80) === 0) return [accum, offset];
  }
  throw new Error('Invalid UIntBase128 in WOFF2 header');
}

function readWoff2Codepoints(buf) {
  const numTables = buf.readUInt16BE(12);
  const totalCompressedSize = buf.readUInt32BE(24);
  let offset = 48;
  let uncompOffset = 0;
  const tables = [];

  for (let i = 0; i < numTables; i++) {
    const flags = buf[offset++];
    const tagIndex = flags & 0x3f;
    const tag = tagIndex === 63
      ? buf.subarray(offset, (offset += 4)).toString('ascii')
      : WOFF2_KNOWN_TAGS[tagIndex];
    const [origLength, nextOffset] = readUIntBase128(buf, offset);
    offset = nextOffset;
    let transformLength = origLength;
    const transformVersion = (flags >> 6) & 3;
    const hasTransformLength = (tag === 'glyf' || tag === 'loca')
      ? transformVersion !== 3
      : transformVersion !== 0;
    if (hasTransformLength) {
      const [len, afterLen] = readUIntBase128(buf, offset);
      offset = afterLen;
      transformLength = len;
    }
    tables.push({ tag, transformLength, uncompOffset });
    uncompOffset += transformLength;
  }

  const stream = brotliDecompressSync(buf.subarray(offset, offset + totalCompressedSize));
  const cmapTable = tables.find((table) => table.tag === 'cmap');
  assert.ok(cmapTable, 'WOFF2 font must contain a cmap table');
  const cmap = stream.subarray(cmapTable.uncompOffset, cmapTable.uncompOffset + cmapTable.transformLength);
  const numSubtables = cmap.readUInt16BE(2);
  const codepoints = new Set();

  for (let i = 0; i < numSubtables; i++) {
    const subOffset = cmap.readUInt32BE(4 + i * 8 + 4);
    const format = cmap.readUInt16BE(subOffset);
    if (format === 4) {
      const segCount = cmap.readUInt16BE(subOffset + 6) / 2;
      const endOffset = subOffset + 14;
      const startOffset = endOffset + segCount * 2 + 2;
      for (let s = 0; s < segCount; s++) {
        const start = cmap.readUInt16BE(startOffset + s * 2);
        const end = cmap.readUInt16BE(endOffset + s * 2);
        if (start === 0xffff) continue;
        for (let cp = start; cp <= end; cp++) codepoints.add(cp);
      }
    } else if (format === 12) {
      const numGroups = cmap.readUInt32BE(subOffset + 12);
      for (let g = 0; g < numGroups; g++) {
        const start = cmap.readUInt32BE(subOffset + 16 + g * 12);
        const end = cmap.readUInt32BE(subOffset + 16 + g * 12 + 4);
        for (let cp = start; cp <= end; cp++) codepoints.add(cp);
      }
    }
  }
  return codepoints;
}

async function readContent(lang, filename) {
  const url = new URL(`../src/content/${lang}/${filename}.md`, import.meta.url);
  return parseFrontmatter(await readFile(url, 'utf8'));
}

test('sections match in filenames, order, kind, draft, and subsections across languages', async () => {
  const [zhFiles, enFiles] = await Promise.all(
    ['zh', 'en'].map(async (lang) =>
      (await readdir(new URL(`../src/content/${lang}/`, import.meta.url)))
        .filter((name) => name.endsWith('.md'))
        .sort(),
    ),
  );
  assert.deepEqual(zhFiles, enFiles);

  for (const file of zhFiles) {
    const slug = file.replace(/\.md$/, '');
    const [zh, en] = await Promise.all([readContent('zh', slug), readContent('en', slug)]);
    assert.equal(zh.frontmatter.order, en.frontmatter.order, `${file}: order mismatch`);
    assert.equal(zh.frontmatter.kind, en.frontmatter.kind, `${file}: kind mismatch`);
    assert.equal(Boolean(zh.frontmatter.draft), Boolean(en.frontmatter.draft), `${file}: draft mismatch`);
    assert.deepEqual(
      (zh.frontmatter.subsections ?? []).map(({ id }) => id),
      (en.frontmatter.subsections ?? []).map(({ id }) => id),
      `${file}: subsection IDs mismatch`,
    );
  }
});

test('project metadata, repo format, and order match across languages', async () => {
  const [zh, en] = await Promise.all(['zh', 'en'].map((lang) => readContent(lang, 'projects')));
  for (const project of zh.frontmatter.projects) {
    assert.match(project.repo, REPO_PATTERN, `Invalid repo format: ${project.repo}`);
  }
  const sharedProjects = ({ frontmatter }) =>
    frontmatter.projects.map(({ description, ...project }) => project);
  assert.deepEqual(sharedProjects(zh), sharedProjects(en));
});

test('wenkai-homepage font covers all non-ASCII characters in zh about and section titles', async () => {
  const fontUrl = new URL('../src/assets/fonts/wenkai-homepage.woff2', import.meta.url);
  const codepoints = readWoff2Codepoints(await readFile(fontUrl));

  const zhFiles = (await readdir(new URL('../src/content/zh/', import.meta.url)))
    .filter((name) => name.endsWith('.md'));
  const parsed = await Promise.all(
    zhFiles.map((file) => readContent('zh', file.replace(/\.md$/, ''))),
  );

  const about = await readContent('zh', 'about');
  const serifText = [
    about.content.replace(/https?:\/\/\S+/g, ''),
    ...parsed.filter(({ frontmatter }) => !frontmatter.draft).map(({ frontmatter }) => frontmatter.title),
  ].join('');

  const missing = [...new Set([...serifText])]
    .filter((ch) => ch.codePointAt(0) > 0x7f && !codepoints.has(ch.codePointAt(0)));
  assert.deepEqual(missing, [], `Missing glyphs from wenkai-homepage.woff2: ${missing.join('')}`);
});

function* disclosureLinks(node) {
  if (node.tagName === 'a' && node.properties.className?.includes('disclosure-badge')) {
    yield [node.children[0].value, node.properties.href];
  }
  for (const child of node.children ?? []) yield* disclosureLinks(child);
}

test('disclosure links and order match across languages', async () => {
  const markdown = await createMarkdownProcessor({
    syntaxHighlight: false,
    rehypePlugins: [
      rehypeSectionLayouts,
      () => (tree, file) => {
        file.data.astro.frontmatter.links = [...disclosureLinks(tree)];
      },
    ],
  });
  const [zh, en] = await Promise.all(['zh', 'en'].map(async (lang) => {
    const { content, frontmatter } = await readContent(lang, 'cves');
    const { metadata } = await markdown.render(content, { frontmatter });
    return metadata.frontmatter.links;
  }));

  assert.ok(zh.length > 0);
  assert.deepEqual(zh, en);
});

test('disclosure group anchor stays the same when its count changes', async () => {
  const markdown = await createMarkdownProcessor({
    syntaxHighlight: false,
    rehypePlugins: [rehypeSectionLayouts],
  });
  const content = '### Open-Source Software\n\n#### Vendor\n\n- [CVE-2000-0001](/one)\n';
  const render = (source) => markdown.render(source, { frontmatter: { kind: 'cves' } });
  const before = await render(content);
  const after = await render(`${content}- [CVE-2000-0002](/two)\n`);

  assert.equal(before.metadata.frontmatter.disclosureCount, 1);
  assert.equal(after.metadata.frontmatter.disclosureCount, 2);
  assert.deepEqual(before.metadata.headings, after.metadata.headings);
  assert.deepEqual(after.metadata.headings.map(({ depth, slug }) => [depth, slug]), [
    [3, 'open-source-software'],
    [4, 'vendor'],
  ]);
});
