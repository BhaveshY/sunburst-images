# Sunburst Images for Codex

A portable Codex skill for generating and editing images through the OpenAI GPT Image 2.6 Sunburst API. Requires Node.js 22 or newer; no npm dependencies or shared server.

- Default: **2560 × 1440**, maximum quality, PNG.
- Optional **3840 × 2160 (4K)** with `--4k`. Resolutions above 2560 × 1440 are experimental.
- Generate images or edit with one or more input images.
- Each user supplies their own project key. Existing outputs are never overwritten.
- Every output includes a JSON record with prompt, dimensions, timing and usage.
- No automatic retries of paid image requests.

Generation and editing prefer `gpt-image-2.6-sunburst`. If the project lists only `gpt-image-2.5-sunburst`, the runner uses that version. The `check` command reports the selected model in `modelAvailable`. Offline dry runs show the preferred model without checking access.

## Install

Clone or download this repository. In its folder, run:

```sh
node install.mjs YOUR_PROJECT_ID
```

Replace `YOUR_PROJECT_ID` with your assigned OpenAI `proj_...` identifier. The installer copies this skill into `~/.codex/skills/sunburst-images` (or `$CODEX_HOME/skills/sunburst-images`) and configures `~/Documents/Codex Images/profile.json`. It does not create a key or overwrite an existing skill installation.

Set `CODEX_IMAGES_HOME` before installation to use a different private data folder. This is useful with redirected Documents folders. Runner commands also accept `--home PATH`.

## Set up your key

Use the OpenAI Developers plugin's secure key setup in Codex when available. Select the same organization/project you configured and confirm `<data-folder>/.env.local` as the destination for `OPENAI_API_KEY`.

If secure setup is unavailable, create a key in your OpenAI project and save it locally using a trusted editor. Never paste real keys into chat, issues, source code or shared folders. This is a separate API credential for image generation; do not replace your Codex sign-in with it. API credit is separate from a ChatGPT/Codex subscription.

From this repository or installed skill folder:

```sh
node scripts/images.mjs check
```

Confirm `authenticated: true`, your configured project and Sunburst availability. Then open a new Codex task or restart Codex if the skill is not discovered.

## Use in Codex

> Use sunburst-images to generate an architectural courtyard visualization at maximum quality.

> Use sunburst-images to edit this image: change only the lighting to blue hour. Output 4K.

You can explicitly reference the installed SKILL.md if needed.

## Commands

Run from the repository or installed skill directory. Prompt files are UTF-8.

```sh
node scripts/images.mjs generate --prompt-file brief.txt
node scripts/images.mjs generate --prompt-file brief.txt --4k
node scripts/images.mjs edit --image original.png --prompt-file changes.txt --4k
node scripts/images.mjs edit --image original.png --image reference.png --prompt-file changes.txt
node scripts/images.mjs generate --prompt-file brief.txt --quality high --out output/new-image.png
node scripts/images.mjs generate --prompt-file brief.txt --size 2160x3840 --experimental
node scripts/images.mjs generate --prompt-file brief.txt --dry-run
```

Quality options: `low`, `medium`, `high`, `xhigh`, `max`, `auto`. The default is `max`. Use `--prompt` for short text or `--prompt-file` for longer prompts. Repeat `--image` for multiple edit inputs. This version does not expose masks.

Outputs default to `<data-folder>/output/`. The JSON sidecar includes the prompt and input paths: review it before sharing. Editing sends the input images to OpenAI. `--4k` explicitly selects experimental 3840x2160; do not combine it with `--size`.

## Team setup and budgets

Assign one OpenAI project per person, invite them only to their assigned project, and configure project spending controls in Platform. Each person installs the same skill with their own project ID and key. Never distribute a shared key.

The runner supplies the configured project header but does not administer invitations or budgets. OpenAI hard caps reset monthly and may slightly overshoot because enforcement is delayed. Caps do not add prepaid credit. Organization owners retain administrative access.

## Verification

```sh
node --test scripts/images.test.mjs
```

Offline tests use mock API responses and incur no charges. They cover dimension boundaries, credential parsing, PNG dimensions, project binding, generation/edit requests, overwrite prevention and avoiding automatic retries.

Live Windows tests on September 15, 2026 succeeded at maximum quality for 2560x1440 generation, 3840x2160 generation and a 2560x1440 edit. Dimensions were verified and results visually inspected. These are individual successful runs, not a reliability guarantee. 4K editing and live macOS/Linux use were not independently tested. CI runs offline tests on Windows, macOS and Linux.

## Troubleshooting

- Missing profile: run `node scripts/images.mjs configure --project YOUR_PROJECT_ID`.
- Authentication/project error: verify the key belongs to the configured project.
- Spend/credit error: review project caps and organization credit.
- Missing model: review model permissions and account access.
- Timeout: the request may still have been billed; no automatic retry is performed.

For updates, review changes and replace only the installed skill files. Preserve the private data folder.

[OpenAI image documentation](https://developers.openai.com/api/docs/guides/image-generation)
