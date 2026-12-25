export function buildSourceZip(): Promise<{
  zipPath: string;
  zipBytes: number;
  fileCount: number;
  updatedAt: string;
}>;
