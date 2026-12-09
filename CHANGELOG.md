# 更新日志 / Changelog

本项目的所有重要变更都会记录在此文件中。格式参考 [Keep a Changelog](https://keepachangelog.com/zh-CN/1.1.0/)，
版本号遵循 [语义化版本](https://semver.org/lang/zh-CN/)。

## [1.4.4] - 2026-12-09

### 新增
- **大分子模式（HELM / 肽 / RNA / DNA）**：
  - `chem_draw` 工具新增 `mode` 参数（`auto` / `molecule` / `macromolecule`），
    输入 HELM 字符串（如 `PEPTIDE1{A.R}$$$$V2.0`）时自动切换到大分子编辑器；
  - 画板工具栏新增「大分子模式」切换按钮，载入时自动识别 HELM 并切换；
  - 大分子模式下「发送到对话 / 复制」输出 HELM 字符串；
  - 大分子模式下「3D 视图 / 复制图片」暂不支持（界面提示）。

### 修复
- 助手无法通过 `chem_draw` 正常打开大分子结构的问题。

## [1.4.3] - 2026-12-09

### 修复
- **恢复 zh-CN 简体中文界面**：Ketcher 从官方 release 构建（仅英文）改为
  源码构建（`KETCHER_MULTI_LANGUAGE_BUILD=true`），中文资源计数与旧版一致。
  构建配方与修改声明见 `docs/COMPLIANCE.md` §3.2 与 `THIRD_PARTY_LICENSES.md` §1。

## [1.4.2] - 2026-12-08

### 新增
- 项目正式开源（MIT 许可证），补齐 `README` 安装指南与 FAQ、`THIRD_PARTY_LICENSES.md`、
  `SECURITY.md`、`.gitignore`、`CONTRIBUTING.md`、Issue/PR 模板与 CI 检查。

### 变更
- Ketcher 升级至 **3.21.0** 正式版（内嵌 Indigo 1.49.0）；
- 包名 `@local/chem-draw` → `agent-chemdraw`，入口移至 `src/`。

### 修复
- 启动竞态：声明 cordis 服务依赖（`inject: ['webServer', 'tools']`），
  修复“插件显示已启用但路由 404 / 画板一直加载”的问题。
