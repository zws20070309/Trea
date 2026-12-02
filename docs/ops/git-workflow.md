# Git 工作流

## 远端

`git@github.com:zws20070309/Trea.git`（SSH + 仓库级 Deploy Key）。
**全程不使用明文 token**：不写入 `.git/config`、脚本、文档或 URL。

## 分支与回滚

- 单人仓库，线性提交在 `main`，不设 develop。
- 里程碑可打 tag；回滚使用 `git reset --hard <tag>`。

## 提交规范

```
<type>(<scope>): <中文摘要>

<正文：为什么改，而不是改了什么>
```

`type` ∈ `feat | fix | refactor | test | docs | chore | perf | build`。
`scope` ∈ `core | data | csv | models | validation | verdict | ui | charts | export | docs | repo`。

每个逻辑变更一次提交，提交后立即 push。

## 脱敏

启用钩子：

```bash
git config core.hooksPath .githooks
```

`.githooks/pre-commit` 会拦截：

- `ghp_` / `github_pat_` / `sk-` / `AKIA` / `xoxb-` 开头的密钥
- 私钥头
- `password` / `passwd` / `secret` 赋值
- `.env*`、`*.pem`、`*.key`、`*.p12`
- 11 位手机号、18 位身份证号

说明：个人邮箱会出现在 commit 元数据中（Git 固有行为，不属于凭证）；但参赛帖与文档正文不得出现手机号、学号、身份证号。截图前隐藏书签栏。

## 忽略规则

`.gitignore` 明确排除：

```
dist-single/
coverage/
web-audit/
.trae/
docs/submission/
```

`web-audit/` 是本机安全审计与复现证据，`.trae/` 与 `docs/submission/` 是内部计划与参赛材料，均不进入公开仓库；历史中也已通过 `git filter-repo` 移除这些路径。
