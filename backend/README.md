# Nexora Backend (`backend/`)

This directory houses Nexora's backend domain algorithms, adaptive intelligence pipelines, and service modules, isolated from the Next.js frontend (`app/`, `components/`, `lib/`).

## Directory & Isolation Convention

- **One system or algorithm per subfolder or file:** Each backend subsystem lives in its own dedicated directory (e.g., `backend/aei/`) or isolated module file, with clear boundaries and zero hidden cross-module state.
- **Component subfolders:** Multi-part architectures (such as AEI) separate each component into its own subfolder (e.g., `backend/aei/intelligence-interface/`, `backend/aei/context-manager/`) communicating strictly through typed contracts.
- **Zero-dependency, Node-native TypeScript:**
  - All backend TypeScript modules target **Node.js native TypeScript execution (type stripping)** with `"allowImportingTsExtensions": true`, `"verbatimModuleSyntax": true`, and `"noEmit": true` in [tsconfig.json](file:///C:/Users/user/.gemini/antigravity/worktrees/aa25f3ee-5e96-4751-b212-0e9db0753e05/swarm-interface-arch-95f401a6/backend/tsconfig.json).
  - Always use `import type` / `export type` for type-only imports and exports.
  - Never use TypeScript `enum`, `namespace`, or constructor parameter properties (`constructor(private x: ...)`). Prefer `const ... as const` unions and explicit class fields.
  - Always include explicit `.ts` extensions in relative imports (e.g., `import { clampUnit } from './protocol.ts'`).
- **Co-located tests:** Each module includes `*.test.ts` tests runnable directly via `node --test`.

## Verification

```bash
npx tsc --noEmit -p backend/tsconfig.json
node --test backend/**/*.test.ts
```
