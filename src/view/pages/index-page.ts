import { escapeHtml } from '../common/html-utils';
import { brandSvg } from '../common/icons';

export interface ViewerIndexCollection {
  id: string;
  name: string;
  description?: string;
  requestCount: number;
}

export function renderViewerIndexPage(collections: ViewerIndexCollection[]): string {
  const rows = collections
    .map((collection) => `
      <tr>
        <td><a href="collections/${encodeURIComponent(collection.id)}/index.html">${escapeHtml(collection.name)}</a></td>
        <td>${collection.requestCount}</td>
        <td>${escapeHtml(collection.description ?? '')}</td>
      </tr>`)
    .join('');

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>HTTP Forge — Collections</title>
  <link rel="icon" type="image/svg+xml" href="/favicon.svg">
  <style>
    body{font-family:system-ui,sans-serif;margin:0;line-height:1.5}
    header,main,footer{max-width:1100px;margin:0 auto;padding:1rem 1.5rem}
    header{border-bottom:1px solid #8884}h1{font-size:1.5rem;overflow-wrap:anywhere}
    .brand{display:flex;align-items:center;gap:.5rem;font-weight:700;margin-bottom:.35rem}
    table{border-collapse:collapse;width:100%;margin:1rem 0}
    th,td{border:1px solid #8884;padding:.45rem .6rem;text-align:left;vertical-align:top}
    code{overflow-wrap:anywhere}
    footer{color:#777;font-size:.85rem;border-top:1px solid #8884;margin-top:2rem}
  </style>
</head>
<body>
  <header>
    <div class="brand">${brandSvg(28, 'index-brand')} HTTP Forge</div>
    <h1>Collections</h1>
    <p>${collections.length} collection${collections.length === 1 ? '' : 's'}</p>
  </header>
  <main>
    <table>
      <thead><tr><th>Name</th><th>Requests</th><th>Description</th></tr></thead>
      <tbody>${rows}</tbody>
    </table>
  </main>
  <footer></footer>
</body>
</html>`;
}
