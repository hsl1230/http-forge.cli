/**
 * Barrel re-export — all CLI command handlers.
 *
 * Implementation files live in:
 *   src/commands/mcp.ts   — MCP server management
 *   src/commands/run.ts   — run-request, run-collection, run-folder, run-suite, copy-as, run group
 *   src/commands/list.ts  — list collections / suites / environments / requests
 *   src/commands/env.ts   — env list / get / set / unset / select
 *   src/output/format.ts  — ParsedArgs, parseArgs, outputResult, finalizeCiReports, ...
 */

export { handleEnv, handleEnvImport } from './commands/env';
export { handleDiscover } from './commands/discover';
export { handleDocs } from './commands/docs';
export { handleInventory } from './commands/inventory';
export { handleView } from './commands/view';
export { handleArchitect } from './commands/architect';
export { handleCapture } from './commands/capture';
export { handleGenerateSuite } from './commands/generate-suite';
export { handleGenerateWorkflow } from './commands/generate-workflow';
export { handleDrift } from './commands/drift';
export { handleDiagnose } from './commands/diagnose';
export { handleValidateResponse } from './commands/validate-response';
export { handleMaintain } from './commands/maintain';
export { handleQa } from './commands/qa';
export { handleRefreshAgentsMd } from './commands/refresh-agents-md';
export { handleGenerateAiAgent } from './commands/generate-ai-agent';
export { handleGenerateAiConfig } from './commands/generate-ai-config';
export { handleReview } from './commands/review';
export { handleGenerate } from './commands/generate';
export { handleGenerateCollection, handleGenerateCollectionFromDiscovery } from './commands/generate-collection';
export { handleLaunch } from './commands/launch';
export { handleList } from './commands/list';
export { handleReleaseNotes } from './commands/release-notes';
export { handleMcpGroup, handleMcpServer } from './commands/mcp';
export {
    handleCopyAs,
    handleRunCollection,
    handleRunFolder,
    handleRunGroup,
    handleRunRequest,
    handleRunSuite
} from './commands/run';
export { handleSchedule } from './commands/schedule';
export { handleSuggestEnv } from './commands/suggest-env';
export { handleSkills } from './commands/skills';
export { handleMockServer } from './commands/mock-server';
export { handleGenerateFromHar } from './commands/generate-from-har';
export { handleInit } from './commands/init';
export { handleCompletion } from './commands/completion';
export { handleMetrics } from './commands/metrics';
export { handleProposals } from './commands/proposals';

