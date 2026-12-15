---
name: sunburst-images
description: Generate and edit images through the OpenAI GPT Image 2.6 Sunburst API using the user's own project key. Use for explicit Sunburst API requests, including maximum-quality 2560x1440 output and opt-in experimental 4K.
---

# Sunburst Images

Check the selected model with `check`. The runner prefers Sunburst 2.6 and falls back to 2.5 only when 2.6 is absent from the project model list.

Run the bundled `scripts/images.mjs` using Node 22 or later. Resolve its path relative to this SKILL.md. This runner is separate from the bundled system imagegen runner. Use it when the user chooses Sunburst API generation.

Credentials and project configuration live in `~/Documents/Codex Images` by default. Use `--home` or `CODEX_IMAGES_HOME` if the user's Documents location differs. The runner reads `.env.local` and `profile.json` there, not arbitrary workspace credentials. Never print or copy the key into chat, prompts, logs, source code, or a shared package.

For initial setup, follow README.md. Use the secure OpenAI Platform key flow if available, target the person's assigned project, and confirm the local secret destination. Never reuse another person's key. If the user has already authorized this key and project for the image workflow, do not ask them again on every image request.

Run `node <skill-folder>/scripts/images.mjs check` before initial use. Default generation is Sunburst at 2560x1440 and max quality. For user-requested 4K, add `--4k` to generate or edit (3840x2160, experimental). Custom larger dimensions require `--experimental`. Do not call experimental 4K stable.

Write the user's prompt into a UTF-8 text file, then run:

    node <skill-folder>/scripts/images.mjs generate --prompt-file <absolute-prompt-path>

For edits, inspect the original image first. Describe exactly what changes and what remains unchanged, then run:

    node <skill-folder>/scripts/images.mjs edit --image <absolute-input-path> --prompt-file <absolute-prompt-path>

Multiple `--image` options are supported. The prompt must identify each input's role. No mask interface is included in this version. Output is PNG, saved non-destructively alongside a JSON record with the prompt, dimensions, timing, and API usage. Inspect the generated image and report its path and verified dimensions. A successful generation does not establish edit quality or broader reliability.

Requests go directly to api.openai.com and are charged to the configured project. Paid requests are not retried automatically. On a timeout, explain that the request may still have been billed. Budget controls are enforced by OpenAI project settings, not this local script; they reset monthly and may slightly overshoot because enforcement is delayed.
