# KetchupKit checks

Pushes and pull requests run five independent checks in [Actions](https://github.com/JikeStardy/ketchupkit/actions/workflows/test.yml).

| Check | What it verifies |
| --- | --- |
| Unit tests and package | Python and Node tests, plus a packaging dry run |
| Skills CLI installation | Installs the checkout into a disposable project, compares installed files and starts and closes both local dashboards. Pushes to upstream main also install the public GitHub source without credentials and verify the lockfile commit. A newer push can supersede this check. |
| Dashboard in Chrome | Runs the JavaScript suite with Playwright and Chrome. Skips fail this job. |
| Scan tracked files for secrets | Checks the current tracked snapshot with detect-secrets, without online credential verification. Reports paths, line numbers and finding types. History and untracked files are outside this check. |
| Skill instructions and dependencies | Checks entry points, local references and shared preference names. This is a static check. |

## Optional model check

A maintainer can set an Actions secret named `OPENAI_API_KEY`, choose **Run workflow** on main and enter an OpenAI model ID supporting Responses API JSON mode. Leave the model blank to run only the regular checks. Pull requests and pushes never invoke this job.

The check sends four synthetic questions with the public skill text and shared rules to OpenAI. API charges may apply. It checks the proposed initial concurrency and dashboard setting for plan-only requests, batching, explicit overrides and replay duration. It grants no tools and does not test actual Codex delegation. Model output can vary. A skipped job gives no evidence of model compliance.
