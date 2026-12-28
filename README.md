# Codex-free-api

这个 Magpie / OpenCode 插件通过 OpenAI Responses API 调用模型。本分支补充了 GPT-6.3 Astra、GPT-6.2 Astra 和 GPT-6.2 Sol 的模型信息。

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

Install with `magpie plugin add github:yiechen233-art/Codex-free-api`. Enable only one version of this provider. Sign in through **Plugins → Installed → Codex-free-api** using your own OpenAI API key. The account label, Organization ID and Project ID are optional. Pick this provider's model for Codex in Magpie. Account storage, multiple keys and proxy settings remain managed by Magpie.

This plugin adapts the original request sanitizer into a native provider using OpenAI Responses. It forwards directly to the official OpenAI API, removes top-level client attribution, and preserves prompts, tools and streaming responses. It shares the OpenAI account's billing and credit pool; it does not grant credits, guarantee free usage, or report remaining promotional balance. Unlike the community `openai-decisions` provider for Decisions / System One classification, this provider serves Responses conversations and tool calls. Only account-visible models with bundled capability metadata are listed.

## 贡献者与许可证

- **YiyuZh**：Magpie 插件二次开发与维护。
- **tdragon6**：原项目作者、请求清理逻辑贡献者。
- **magpie-community**：OpenCode 2.x 兼容入口。
- **yiechen233-art**：本分支的 GPT-6.3 与 GPT-6.2 模型清单更新和回归测试。

详见 [CONTRIBUTORS.md](CONTRIBUTORS.md)、[NOTICE](NOTICE) 和 [PROVENANCE.json](PROVENANCE.json)。插件采用 MIT 许可证；原项目代码和社区兼容入口保留各自的版权声明与许可证。
