import path from "node:path";

export const PROTECTED_PATH_PATTERNS = [
  ".env",
  "**/.env",
  ".env.*",
  "**/.env.*",
  ".idea/**",
  "**/.idea/**",
  "secrets/**",
  "**/secrets/**",
  ".venv/**",
  "**/.venv/**",
  "dist/**",
  "**/dist/**",
  "node_modules/**",
  "**/node_modules/**",
] as const;

const PROTECTED_EXACT_NAMES = new Set([".env"]);
const PROTECTED_PREFIXES = [".idea", "secrets", ".venv", "dist", "node_modules"];

function toRelativeSegments(targetPath: string, cwd: string): string[] {
  const absolutePath = path.resolve(cwd, targetPath);
  const relativePath = path.relative(cwd, absolutePath);

  if (relativePath === "") {
    return [];
  }

  return relativePath
    .split(path.sep)
    .filter((segment) => segment.length > 0 && segment !== ".");
}

export function isProtectedPath(targetPath: string | undefined, cwd: string): boolean {
  if (!targetPath) {
    return false;
  }

  const segments = toRelativeSegments(targetPath, cwd);

  if (segments.length === 0) {
    return false;
  }

  for (let index = 0; index < segments.length; index += 1) {
    const remainingSegments = segments.slice(index);
    const [currentSegment] = remainingSegments;

    if (!currentSegment) {
      continue;
    }

    if (PROTECTED_EXACT_NAMES.has(currentSegment)) {
      return true;
    }

    if (currentSegment.startsWith(".env.")) {
      return true;
    }

    if (PROTECTED_PREFIXES.includes(currentSegment)) {
      return true;
    }
  }

  return false;
}

export function getProtectedPathError(targetPath: string): string {
  return `Access to protected path is blocked: ${targetPath}`;
}
