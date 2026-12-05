# Domain Docs

How the engineering skills should consume this repo's domain documentation when exploring the codebase.

## Before exploring, read these

- **`GLOSSARY.md`** at the repo root, or
- **`GLOSSARY-MAP.md`** at the repo root if it exists: it points at one `GLOSSARY.md` per context. Read each one relevant to the topic.
- **`docs/adr/`**: read ADRs that touch the area you're about to work in. In multi-context repos, also check the context's own `docs/adr/` for context-scoped decisions (in this repo: `src/pages/<context>/docs/adr/`).

If any of these files don't exist, **proceed silently**. Don't flag their absence; don't suggest creating them upfront. The `/domain-modeling` skill (reached via `/grill-with-docs` and `/improve-codebase-architecture`) creates them lazily when terms or decisions actually get resolved.

## File structure

This repo is **multi-context**: `GLOSSARY-MAP.md` at the root points at one `GLOSSARY.md` per context. Each context lives in its own folder under `src/pages/`, next to its code.

```
/
├── GLOSSARY-MAP.md                    ← index of contexts + shared rules
├── docs/
│   ├── agents/                        ← how agent skills consume this repo
│   └── adr/                           ← system-wide decisions (created lazily)
└── src/
    ├── App.tsx                        ← router + nav
    └── pages/
        ├── HomePage.tsx, NotFoundPage.tsx   ← shell pages, no context
        ├── circular-flow/             ← context: 循環流量模型 (Circular Flow page)
        │   ├── GLOSSARY.md
        │   ├── docs/
        │   │   ├── spec.md            ← consolidated spec (from issues)
        │   │   ├── architecture-review.md  ← deepening candidates, known issues
        │   │   └── adr/               ← context decisions (created lazily)
        │   ├── index.tsx / .css / .test.tsx  ← entry point: the page itself
        │   └── *.ts                   ← model, validation, tests
        └── transfer-line/             ← context: 移轉線模型 (Transfer Line page)
            ├── GLOSSARY.md
            ├── docs/                  ← created lazily (spec, adr, ...)
            ├── index.tsx              ← entry point: the page itself
            └── *.ts                   ← model, tests
```

Conventions:

- A new model gets its own folder under `src/pages/<context>/` with a `GLOSSARY.md`, and a row in `GLOSSARY-MAP.md`.
- Each context folder's page lives in `index.tsx` (default export is the page; keep the component function named after the page, e.g. `function CircularFlowPage`). Its stylesheet and test follow the same name: `index.css`, `index.test.tsx`. No separate re-export file.
- Code outside the folder (e.g. `App.tsx`) imports the folder (`./pages/<context>`), never its internal files. Tests inside the folder may import internal files directly.
- Context docs go in `src/pages/<context>/docs/`: `spec.md` for the consolidated spec, `architecture-review.md` for review output, `adr/NNNN-<slug>.md` for decisions. Create files only when there is content.
- Shell pages (`HomePage`, `NotFoundPage`) stay flat in `src/pages/` and belong to no context.

## Use the glossary's vocabulary

When your output names a domain concept (in an issue title, a refactor proposal, a hypothesis, a test name), use the term as defined in `GLOSSARY.md`. Don't drift to synonyms the glossary explicitly avoids.

If the concept you need isn't in the glossary yet, that's a signal: either you're inventing language the project doesn't use (reconsider) or there's a real gap (note it for `/domain-modeling`).

## Flag ADR conflicts

If your output contradicts an existing ADR, surface it explicitly rather than silently overriding:

> _Contradicts ADR-0007 (event-sourced orders), but worth reopening because…_
