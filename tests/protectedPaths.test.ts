import { describe, expect, it } from "vitest";

import { isProtectedPath } from "../src/protectedPaths";

const cwd = "/repo";

describe("isProtectedPath", () => {
  it("blocks secret and dependency paths anywhere in the tree", () => {
    expect(isProtectedPath("./node_modules/pkg/index.js", cwd)).toBe(true);
    expect(isProtectedPath("src/node_modules/pkg/index.js", cwd)).toBe(true);
    expect(isProtectedPath("./dist/output.js", cwd)).toBe(true);
    expect(isProtectedPath("nested/.venv/bin/python", cwd)).toBe(true);
    expect(isProtectedPath(".idea/workspace.xml", cwd)).toBe(true);
    expect(isProtectedPath("config/secrets/dev.txt", cwd)).toBe(true);
  });

  it("blocks dotenv files anywhere in the tree", () => {
    expect(isProtectedPath(".env", cwd)).toBe(true);
    expect(isProtectedPath(".env.local", cwd)).toBe(true);
    expect(isProtectedPath("apps/api/.env", cwd)).toBe(true);
    expect(isProtectedPath("apps/api/.env.production", cwd)).toBe(true);
  });

  it("allows normal source paths", () => {
    expect(isProtectedPath("src/index.ts", cwd)).toBe(false);
    expect(isProtectedPath("examples/vulnerable-app/app.py", cwd)).toBe(false);
    expect(isProtectedPath(undefined, cwd)).toBe(false);
  });
});
