import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { createMarkdownProcessor, parseFrontmatter } from '@astrojs/markdown-remark';
import { rehypeSectionLayouts } from '../src/config/rehype-section-layouts.mjs';

async function readContent(lang, filename) {
  const url = new URL(`../src/content/${lang}/${filename}.md`, import.meta.url);
  return parseFrontmatter(await readFile(url, 'utf8'));
}

test('project metadata and order match across languages', async () => {
  const [zh, en] = await Promise.all(['zh', 'en'].map((lang) => readContent(lang, 'projects')));
  const sharedProjects = ({ frontmatter }) =>
    frontmatter.projects.map(({ description, ...project }) => project);
  assert.deepEqual(sharedProjects(zh), sharedProjects(en));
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
