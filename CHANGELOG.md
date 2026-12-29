# Changelog

## 0.3.0

- Register a single Codex SessionStart hook when Magpie loads the enabled provider. New installations use Magpie's bundled Bun with no npm setup. Review the hook in Codex before it can run.
- Reuse an existing working command and script without rewriting the user's trust settings. Honor disabled installations, isolate setup failures from model access and skip automatic setup in OpenCode.
- Add installation, recovery, upgrade, opt-out and command execution tests.

## 0.2.1

- Recognize paginated Codex chats that have saved a user prompt and reply while the older user-event flag remains unset. Keep empty chats out of the selection.

## 0.2.0

- Add an opt-in Codex SessionStart hook for new chats in the same working directory across account, model and provider changes.
- Read local history without a second chat store or a network call. Bound and filter the excerpts, skip unrelated sessions and support per-directory opt-out.
- Add install, status, check and disable commands plus regression tests. Review and trust the installed hook in Codex before use.

## 0.1.2-local.1

- Add GPT-6.3 Astra, GPT-6.2 Astra and GPT-6.2 Sol to the bundled catalog for Magpie and OpenCode. Account discovery still requires the API to list each model.

## 0.1.1

- Publish as Codex-free-api with native Magpie API-key configuration.
- Preserve the provider ID and existing account compatibility.
- Add the canonical OpenCode 2.x entry alongside the Magpie / OpenCode 1.x entry.
- Credit YiyuZh for the plugin adaptation and tdragon6 for the upstream project.
- Bound model-discovery responses and keep transport errors free of credential details.

## 0.1.0

- Initial local Magpie provider adaptation of Codex-free-api-quota.
