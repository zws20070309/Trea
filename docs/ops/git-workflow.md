# Git 工作流

## 远端

`git@github.com:zws20070309/Trea.git`（SSH + 仓库级 Deploy Key）。
**全程不使用明文 token**：不写入 `.git/config`、脚本、文档或 URL。

## 分支与回滚

- 单人私有仓库，线性提交在 `main`，不设 develop。
- 里程碑打 tag：`m0-scaffold`、`m1-data`、`m2-core`、`m3-validation`、`m4-verdict`、`m5-ui`、`m6-export`、`m7-submission`。
- 回滚：`git reset --hard <tag>`。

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

`.gitignore` 追加：

```
dist-single/
coverage/
.trae/*
!.trae/documents/
```

即计划文档入库，其余 `.trae` 内容不入库。
