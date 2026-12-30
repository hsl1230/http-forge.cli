/** Shared contracts for the local HTTP Forge viewer. */

export interface ViewArgs {
  collectionRef?: string;
  workspace: string;
  host: string;
  port: number;
  open: boolean;
  openApp?: boolean;
  environment?: string;
  json?: boolean;
}

export interface RunnerRequest {
  id: string;
  name: string;
  method: string;
  url: string;
  folderPath: string;
}

export interface ViewerWorkspace {
  collectionId: string;
  collectionName: string;
  collections: Array<{ id: string; name: string; requestCount: number }>;
  environments: string[];
  selectedEnvironment?: string;
}
