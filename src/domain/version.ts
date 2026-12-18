// Versões publicadas: a tag é "v0.1.N", onde N é o número do build no GitHub Actions.

export function buildFromTag(tag: string): number | null {
  const match = /^v\d+\.\d+\.(\d+)$/.exec(tag.trim());
  return match ? Number(match[1]) : null;
}

export function isNewer(remoteTag: string, currentBuild: number): boolean {
  const remote = buildFromTag(remoteTag);
  return remote !== null && currentBuild > 0 && remote > currentBuild;
}

export function versionLabel(build: number): string {
  return build > 0 ? `0.1.${build}` : 'desenvolvimento';
}
