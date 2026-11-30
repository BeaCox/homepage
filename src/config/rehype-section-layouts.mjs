const disclosureId = /^(?:CVE-\d{4}-\d{4,}|GHSA-(?:[a-z0-9]{4}-){2}[a-z0-9]{4})$/i;

function collectDisclosureIds(node, ids, groupIds) {
  if (node.type === 'element' && node.tagName === 'a') {
    const label = node.children[0]?.value?.trim();
    if (node.children.length === 1 && label && disclosureId.test(label)) {
      const classes = new Set(node.properties.className ?? []);
      classes.add('disclosure-badge');
      node.properties.className = [...classes];
      const id = label.toUpperCase();
      ids.add(id);
      groupIds?.add(id);
    }
  }
  node.children?.forEach((child) => collectDisclosureIds(child, ids, groupIds));
}

export const rehypeSectionLayouts = () => (tree, file) => {
  const frontmatter = file.data.astro?.frontmatter;
  const kind = frontmatter?.kind;
  if (kind !== 'timeline' && kind !== 'cves') return;

  const isCves = kind === 'cves';
  const groupTag = isCves ? 'h3' : 'h2';
  const entryTag = isCves ? 'h4' : 'h3';
  const rows = [];
  const ids = new Set();
  const groups = [];
  let body = null;
  let group = null;

  for (const node of tree.children) {
    if (node.type === 'element' && node.tagName === groupTag) {
      body = null;
      if (isCves) {
        const headingRow = {
          type: 'element',
          tagName: 'div',
          properties: { className: ['cves-group-heading'] },
          children: [node],
        };
        group = { headingRow, ids: new Set() };
        groups.push(group);
        rows.push(headingRow);
      } else {
        node.properties = {
          ...node.properties,
          className: [...(node.properties?.className ?? []), 'timeline-group-heading'],
        };
        rows.push(node);
      }
    } else if (node.type === 'element' && node.tagName === entryTag) {
      body = {
        type: 'element',
        tagName: 'div',
        properties: { className: [`${kind}-body`] },
        children: [],
      };
      rows.push({
        type: 'element',
        tagName: 'div',
        properties: { className: [`${kind}-entry`] },
        children: [node, body],
      });
    } else {
      (body?.children ?? rows).push(node);
    }

    if (isCves) collectDisclosureIds(node, ids, group?.ids);
  }
  tree.children = rows;

  if (isCves) {
    frontmatter.disclosureCount = ids.size;

    for (const { headingRow, ids: groupIds } of groups) {
      if (groupIds.size > 0) {
        headingRow.children.push({
          type: 'element',
          tagName: 'span',
          properties: { className: ['cves-group-count'] },
          children: [{ type: 'text', value: String(groupIds.size) }],
        });
      }
    }
  }
};
