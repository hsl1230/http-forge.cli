import type { Collection, TestSuite } from '@http-forge/core';

export const mapCollectionItems = (
  items: Collection['items'],
  parentPath = '',
): Array<Record<string, unknown>> =>
  items.map((item) => {
    if (item.type === 'folder') {
      const folderPath = parentPath ? `${parentPath}/${item.name}` : item.name;
      return {
        type: 'folder',
        id: item.id,
        name: item.name,
        path: folderPath,
        children: mapCollectionItems(item.items ?? [], folderPath),
      };
    }
    return {
      type: 'request',
      id: item.id,
      name: item.name,
      method: item.method,
      url: item.url,
      folderPath: parentPath,
      requestType: (item as { requestType?: string }).requestType,
      websocketProtocol: (item as { websocket?: { protocol?: string } }).websocket?.protocol,
    };
  });

export const buildSuiteTree = (suites: TestSuite[]) => {
  const root: Array<Record<string, unknown>> = [];
  for (const suite of suites) {
    if (suite.isTemporary) continue;
    const parts = (suite.folderPath ?? '').split('/').filter(Boolean);
    let level = root;
    let accumulated = '';
    for (const part of parts) {
      accumulated = accumulated ? `${accumulated}/${part}` : part;
      let folder = level.find((node) => node.type === 'suite-folder' && node.path === accumulated);
      if (!folder) {
        folder = { type: 'suite-folder', name: part, path: accumulated, children: [] };
        level.push(folder);
      }
      level = folder.children as Array<Record<string, unknown>>;
    }
    level.push({
      type: 'suite',
      id: suite.id,
      name: suite.name,
      folderPath: suite.folderPath ?? '',
      nodeCount: suite.nodes?.length ?? 0,
    });
  }
  const sortTree = (nodes: Array<Record<string, unknown>>) => {
    nodes.sort((a, b) => String(a.name).localeCompare(String(b.name)));
    for (const node of nodes) {
      if (Array.isArray(node.children)) sortTree(node.children as Array<Record<string, unknown>>);
    }
  };
  sortTree(root);
  return root;
};
