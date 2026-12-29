# Codex-free-api

这个 Magpie / OpenCode 插件通过 OpenAI Responses API 调用模型。本分支补充了 GPT-6.3 Astra、GPT-6.2 Astra 和 GPT-6.2 Sol，并提供可选的 Codex 同目录工作接续功能。

本仓库 Fork 自 [YiyuZh/Codex-free-api](https://github.com/YiyuZh/Codex-free-api)。[YiyuZh](https://github.com/YiyuZh) 开发了 Magpie 插件并接入原生账号管理。请求清理逻辑来自原项目作者 [tdragon6](https://github.com/tdragon6) 的 [Codex-free-api-quota](https://github.com/tdragon6/Codex-free-api-quota)。感谢两位作者和 [Magpie 社区](https://github.com/magpie-community/plugins) 的工作。

使用自己的 OpenAI API Key，模型权限和费用由对应的 API 账号决定。请勿将密钥写入代码、提交到仓库或粘贴到 Issue。

## 新增模型

Magpie 只显示当前账号的 `/v1/models` 返回的型号。

| 模型 | Magpie 模型 ID |
| --- | --- |
| GPT-6.3 Astra | `codex-free-api-quota/gpt-6.3-astra` |
| GPT-6.2 Astra | `codex-free-api-quota/gpt-6.2-astra` |
| GPT-6.2 Sol | `codex-free-api-quota/gpt-6.2-sol` |

## 安装

从 GitHub 安装本分支。

```sh
magpie plugin add github:yiechen233-art/Codex-free-api
```

也可以下载源码，在含有 `package.json` 的目录中用 PowerShell 加载本地版。Magpie 会直接引用该目录，请保留它。

```powershell
magpie plugin add (Get-Location).Path
```

各版本共用供应商 ID `codex-free-api-quota`。请只启用一个版本，已有账号可直接从第 3 步开始。

1. 在 Magpie 的 **插件 → 已安装** 中找到 **Codex-free-api**，点击登录。
2. 填写自己的 **OpenAI 官方 API Key**。账号名称、Organization ID、Project ID 均可留空。
3. 在服务商页面选择该账号与模型，需要代理时使用 Magpie 原有的账号代理设置。
4. 在 Magpie 的 Codex 设置中选择本插件的模型，再由 Codex 发起请求。

Key 由 Magpie 的原生账号存储管理。插件不另存 Key，也不启动或连接第三方中转服务；请求经 Magpie 直接发往 `https://api.openai.com/v1`。多个 Key、账号切换和代理沿用 Magpie 的设置。

## Codex 新聊天自动接续（可选）

在同一台电脑上用同一个 `CODEX_HOME`，换账号、模型或服务商后，从原来的**工作目录**新建 Codex 聊天，发送“继续上次的工作”。Codex 会随首轮请求带上最近的进度。切换后的服务商可以不经过 Magpie。

### 安装与检查

1. 准备 Node.js 22.13+（推荐 24 LTS 或更高）和支持 [SessionStart 的 Codex](https://learn.chatgpt.com/docs/hooks)。下载本分支，在含有 `package.json` 的源码目录运行 `npm run context:enable`。只安装 Magpie 服务商不会自动开启此功能。
2. 在 Codex 桌面版的 **设置 → Hooks** 或 Codex CLI 的 `/hooks` 里，核对用户级 `SessionStart` 命令、脚本与目录，再信任 **Codex-free-api · 读取同目录工作进度**。如未刷新，重新打开 Codex。未信任时 Codex 会跳过钩子。
3. 用原来的工作目录新建聊天。继续旧会话、分叉、清空和压缩上下文时不重复注入。项目以 Codex 的实际 `cwd` 区分，父目录、子目录、其他盘符和同名目录各自独立。在聊天中提到一个路径不会更改工作目录。

在源码目录可用以下命令检查和管理。

| 命令 | 作用 |
| --- | --- |
| `npm run context:status` | 检查本版脚本与钩子注册情况。信任状态以 Codex 的 Hooks 页面为准 |
| `npm run context:check -- "项目绝对路径"` | 模拟该目录的新聊天，只显示是否匹配和字节数，不输出历史或调用模型 |
| `npm run context:disable` | 移除本功能的注册，保留其他钩子和原有历史 |

安装器向用户的 `$CODEX_HOME/hooks.json` 增加一条 `^startup$` 规则，并将按内容哈希命名的独立脚本放在 `$CODEX_HOME/codex-free-api/`。默认主目录是 `~/.codex`。升级后重新启用并核对脚本，禁用后脚本留在本机但不再注册。可在某个项目目录创建空文件 `.codex-no-context` 跳过该目录，或在启动 Codex 前设置环境变量 `CODEX_FREE_API_NO_CONTEXT=1` 暂停接续。

### 数据与边界

- **启用后适用于该 Codex 主目录下的所有项目。** 当前选择的模型服务商会收到同一工作目录最近一次普通用户聊天的精简记录，即使前后账号不同。同一目录内的不同任务共用这项匹配规则。跨组织、敏感项目或需要全新对话时，请先停用或选择跳过。
- 只读查询本机 Codex 的 `state_*.sqlite` 会话索引，核对本地会话文件和目录后，从 `thread_history_*.sqlite` 或兼容的 JSONL 事件提取最近至多 3 轮用户请求、已完成答复和至多 6 个目录内改动文件名。未完成的请求会标记为未完成。整个附加上下文最多 8000 个 UTF-8 字节。
- 只使用可见文本。排除归档、子任务、工具输出、补丁正文、推理和图片。按规则丢弃常见密钥、口令、带参数的链接、邮箱及围栏代码块，**不能保证识别所有敏感信息**。请勿在聊天中粘贴凭据。历史只用于核对工作进度，不沿用旧授权。
- 脚本不联网、不另存聊天、不复制会话、不修改模型配置或原有对话，也不单独调用模型。附加文本占用当前请求的上下文与输入额度。不会恢复旧服务商的会话 ID、缓存或运行中的进程。
- 适用于本机 Codex 客户端。其他聊天应用不会自动运行这个钩子。不同电脑、不同 `CODEX_HOME`、没有可用历史、数据库被锁或本机存储格式不兼容时，正常从空白聊天开始。本地历史格式可能随 Codex 版本变化。

## 请求行为

- 使用 OpenAI Responses 协议，保留流式输出、工具调用和推理字段。
- 沿用原项目的顶层字段清理规则，移除 `metadata`、`client_metadata`、`prompt_cache_key`、`safety_identifier`、`user` 及匹配 Codex / ChatGPT / session 等标识的顶层字段；消息正文与工具定义保持原样。
- 重建上游请求头，仅发送当前账号的 Key、可选 Organization / Project 和协议必需头。只允许官方 OpenAI 域名与已支持路由，拒绝跳转。
- 模型列表取当前账号 `/v1/models` 与随包公开能力快照的交集，也接受已知模型的日期版本。新模型需要更新快照。
- 上游错误按原样返回。插件没有赠送额度查询接口，不把模型标记为免费，不创建或增加额度；是否使用赠送额度、余额与计费结果由 OpenAI 账号及适用规则决定。

与直接使用普通 OpenAI 服务商相比，本插件增加原项目的请求清理步骤。它与社区的 `openai-decisions` 使用同一类 OpenAI API Key，但提供 Codex 所需的 Responses 对话与工具调用；`openai-decisions` 面向 Decisions / System One 分类，两者不是额外的独立额度池。

## 选项

在 Magpie 的插件选项中配置 JSON，默认值为：

```json
{ "timeoutMs": 600000, "maxBodyMB": 32 }
```

`timeoutMs` 为请求超时（1,000–3,600,000 毫秒）；`maxBodyMB` 为 JSON 请求体上限（1–512 MiB）。模型发现最多等待 20 秒。

## Development

```sh
npm test
```

No runtime dependencies or build step. Magpie / OpenCode 1.x use `main` (`opencode.mjs`); OpenCode 2.x uses the canonical community adapter in `exports["."]` (`opencode2.mjs`). Tests use synthetic credentials and mocked transport.

## English

This fork of [YiyuZh/Codex-free-api](https://github.com/YiyuZh/Codex-free-api) adds GPT-6.3 Astra, GPT-6.2 Astra and GPT-6.2 Sol to the model catalog. The request sanitizer comes from [tdragon6/Codex-free-api-quota](https://github.com/tdragon6/Codex-free-api-quota).

Optional local Codex handoff requires Node.js 22.13+ and Codex hooks. Run `npm run context:enable` in this checkout, then review and trust the user-level SessionStart hook in Codex. New chats can send limited excerpts from the last chat in the exact same working directory to the selected provider, **including across accounts** under the same Codex home. Filtering cannot detect every secret. Use `.codex-no-context` in a directory to opt out or `npm run context:disable` to unregister. The provider alone never installs the hook.

Install with `magpie plugin add github:yiechen233-art/Codex-free-api`. Enable only one version of this provider. Sign in through **Plugins → Installed → Codex-free-api** using your own OpenAI API key. The account label, Organization ID and Project ID are optional. Pick this provider's model for Codex in Magpie. Account storage, multiple keys and proxy settings remain managed by Magpie.

This plugin adapts the original request sanitizer into a native provider using OpenAI Responses. It forwards directly to the official OpenAI API, removes top-level client attribution, and preserves prompts, tools and streaming responses. It shares the OpenAI account's billing and credit pool; it does not grant credits, guarantee free usage, or report remaining promotional balance. Unlike the community `openai-decisions` provider for Decisions / System One classification, this provider serves Responses conversations and tool calls. Only account-visible models with bundled capability metadata are listed.

## 贡献者与许可证

- **YiyuZh**：Magpie 插件二次开发与维护。
- **tdragon6**：原项目作者、请求清理逻辑贡献者。
- **magpie-community**：OpenCode 2.x 兼容入口。
- **yiechen233-art**：本分支的 GPT-6.3 与 GPT-6.2 模型清单、Codex 同目录工作接续和回归测试。

详见 [CONTRIBUTORS.md](CONTRIBUTORS.md)、[NOTICE](NOTICE) 和 [PROVENANCE.json](PROVENANCE.json)。插件采用 MIT 许可证；原项目代码和社区兼容入口保留各自的版权声明与许可证。
