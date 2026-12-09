/**
 * view command — thin CLI adapter for the local HTTP Forge viewer.
 *
 * Argument parsing/usage lives in `view-args.ts`; the Node HTTP server and
 * route table live in `viewer-server.ts`.
 */

import { parseViewArgs, printViewUsage } from '../view/common/view-args';
import { startViewer } from '../view/server/viewer-server';

export async function handleView(args: string[]): Promise<void> {
  if (args[0] === '--help' || args[0] === '-h') {
    printViewUsage();
    return;
  }

  const parsed = parseViewArgs(args);
  if (!parsed.collectionRef) {
    console.error('Error: --collection <ref> is required');
    printViewUsage();
    process.exit(2);
  }

  await startViewer(parsed);
}
