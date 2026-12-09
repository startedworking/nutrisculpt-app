# Working on NutriSculpt

- Read [development state](docs/development-state.md) first. Use the [roadmap](docs/development-roadmap.md) to distinguish authorized work from proposals.
- Preserve accumulated working-tree changes and prior evidence. Keep edits local unless the owner explicitly authorizes staging, commit, push, or deployment. A commit approval does not authorize a release. Follow the [controlled release checklist](docs/controlled-release-checklist.md) for release-specific decisions.
- Reuse the [design system](docs/design-system.md), shared calculation helpers and documented [scientific standards](docs/scientific-standards.md). Preserve the [privacy boundaries](docs/privacy-and-data-handling.md).
- Use fabricated assessments and enquiries for evidence. Never put credentials, environment values, real contact details, or real health information in logs or artifacts.
- Run the relevant Node suites, lint, one consolidated production build, and the focused Playwright specs against that build. Keep existing meaningful assertions. Record any access or browser limitations. Avoid touching unrelated local processes.
- Update the development state after each checkpoint with the branch, evidence, verification status and smallest next action.
