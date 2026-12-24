/**
 * docs command — generate a static HTML documentation bundle for a collection.
 *
 *   http-forge docs --collection "Payments API"
 *   http-forge docs --collection payments --out ./public/docs
 *
 * The HTML generation lives in @http-forge/core; this module only resolves the
 * collection and writes the returned files.
 */

import {
  createNodeContainer,
  generateCollectionDocs,
  resolveCollectionRef,
} from '@http-forge/core';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { fileStateOf, previewHashOf } from '../output/preview-hash';
import { findOverwrites } from '../output/write-safety';

interface DocsArgs {
  collectionRef?: string;
  workspace: string;
  out?: string;
  title?: string;
  generatedAt?: string;
  check: boolean;
  json: boolean;
  dryRun: boolean;
  previewHash?: string;
}

function parseArgs(args: string[]): DocsArgs {
  const parsed: DocsArgs = {
    workspace: process.env.HTTP_FORGE_WORKSPACE ?? process.cwd(),
    check: false,
    json: false,
    dryRun: false,
  };

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if ((arg === '--collection' || arg === '-c') && i + 1 < args.length) {
      parsed.collectionRef = args[++i];
    } else if ((arg === '--out' || arg === '-o') && i + 1 < args.length) {
      parsed.out = args[++i];
    } else if (arg === '--workspace' && i + 1 < args.length) {
      parsed.workspace = args[++i];
    } else if ((arg === '--title' || arg === '-t') && i + 1 < args.length) {
      parsed.title = args[++i];
    } else if (arg === '--generated-at' && i + 1 < args.length) {
      parsed.generatedAt = args[++i];
    } else if (arg === '--check') {
      parsed.check = true;
    } else if (arg === '--json') {
      parsed.json = true;
    } else if (arg === '--dry-run') {
      parsed.dryRun = true;
    } else if (arg === '--preview-hash' && i + 1 < args.length) {
      parsed.previewHash = args[++i];
    }
  }

  return parsed;
}

function slug(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    || 'collection';
}

export async function handleDocs(args: string[]): Promise<void> {
  if (args[0] === '--help' || args[0] === '-h') {
    printUsage();
    return;
  }

  const parsed = parseArgs(args);
  if (!parsed.collectionRef) {
    console.error('Error: --collection <ref> is required');
    printUsage();
    process.exit(2);
  }

  const container = createNodeContainer(parsed.workspace);
  try {
    const collections = container.collection.getAllCollections();
    const { collection } = resolveCollectionRef(collections, parsed.collectionRef);
    const bundle = generateCollectionDocs(collection, {
      title: parsed.title,
      generatedAt: parsed.generatedAt,
    });

    const outDir = path.resolve(
      process.cwd(),
      parsed.out ?? path.join('.http-forge', 'docs', slug(collection.name)),
    );
    const planned = bundle.files.map((file) => ({ path: path.join(outDir, file.path), content: file.content }));
    // Bind the preview to the files it replaces as well as the generated content.
    const previewHash = previewHashOf({
      command: 'docs',
      outDir,
      files: bundle.files.map((file) => ({ path: file.path, content: file.content })),
      existing: fileStateOf(planned.map((file) => file.path)),
    });
    if (parsed.previewHash && parsed.previewHash !== previewHash) {
      console.error('Error: preview hash is stale; the generated docs changed since the preview. Request a new preview.');
      process.exit(3);
    }

    if (parsed.check) {
      const stale: string[] = [];
      for (const file of bundle.files) {
        const target = path.join(outDir, file.path);
        if (!fs.existsSync(target)) {
          stale.push(`missing: ${target}`);
          continue;
        }
        if (fs.readFileSync(target, 'utf-8') !== file.content) {
          stale.push(`out of date: ${target}`);
        }
      }
      if (stale.length > 0) {
        if (parsed.json) {
          process.stdout.write(JSON.stringify({
            ok: false,
            collection: collection.name,
            outDir,
            stale,
          }, null, 2) + '\n');
        } else {
          for (const entry of stale) console.error(entry);
          console.error(`Docs check failed: ${stale.length} file(s) need regeneration. Run without --check.`);
        }
        process.exitCode = 3;
      } else if (parsed.json) {
        process.stdout.write(JSON.stringify({
          ok: true,
          collection: collection.name,
          outDir,
          stale: [],
        }, null, 2) + '\n');
      } else {
        console.log(`Docs are up to date: ${outDir}`);
      }
      return;
    }

    if (parsed.dryRun) {
      if (parsed.json) {
        process.stdout.write(JSON.stringify({
          preview: true,
          dryRun: true,
          collection: collection.name,
          outDir,
          files: bundle.files.map((file) => file.path),
          replaces: findOverwrites(planned),
          previewHash,
        }, null, 2) + '\n');
      } else {
        console.log(`[dry-run] Would write ${bundle.files.length} file(s) to ${outDir} (${findOverwrites(planned).length} replace existing files)`);
        console.log(`  previewHash: ${previewHash}`);
      }
      return;
    }

    for (const file of bundle.files) {
      const target = path.join(outDir, file.path);
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.writeFileSync(target, file.content, 'utf-8');
    }

    if (parsed.json) {
      process.stdout.write(JSON.stringify({
        documented: bundle.files.length - 1,
        collection: collection.name,
        outDir,
        files: bundle.files.map((file) => file.path),
        previewHash,
      }, null, 2) + '\n');
    } else {
      console.log(`Documented ${bundle.files.length - 1} request(s) to ${outDir}`);
      console.log(`Open ${path.join(outDir, 'index.html')}`);
    }
  } catch (error) {
    console.error('Error:', (error as Error).message);
    process.exitCode = 1;
  } finally {
    container.dispose();
  }
}

function printUsage(): void {
  process.stdout.write(`
Usage: http-forge docs --collection <ref> [options]

(Also available as: http-forge generate docs --collection <ref>)

Generate static HTML documentation for a collection.

Options:
  -c, --collection <ref> Collection id, slug, or name (required)
  -o, --out <dir>        Output directory (default: .http-forge/docs/<collection>)
  -t, --title <title>    Page title (default: collection name)
  --generated-at <iso>  Optional generation timestamp shown in the footer
  --check               Verify generated docs are current without writing (CI; exit 3 if stale)
  --dry-run             Preview the generated docs and print previewHash without writing
  --preview-hash <hash> Apply only if the generated docs and the files they replace still match the preview
  --json                Emit a machine-readable summary
  --workspace <path>    Workspace folder (default: \$HTTP_FORGE_WORKSPACE or cwd)
  -h, --help            Show this help

Examples:
  http-forge docs --collection "Payments API"
  http-forge docs --collection payments --out ./public/docs
  http-forge docs --collection payments --out ./public/docs --check

`);
}
