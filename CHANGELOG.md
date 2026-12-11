# 更新日志 / Changelog

本项目的所有重要变更都会记录在此文件中。格式参考 [Keep a Changelog](https://keepachangelog.com/zh-CN/1.1.0/)，
版本号遵循 [语义化版本](https://semver.org/lang/zh-CN/)。

## [1.4.6] - 2026-12-12

### 变更
- **Ketcher 改为官方 `example` 工作区源码构建**（此前为 `demo` 工作区）：
  - 调试面板（Terminal / 设置抽屉）在源码层面根除——官方 `example` 构建本来就没有
    这些 demo 调试 UI，不再需要运行时隐藏（布局修复脚本保留为无害兜底）；
  - 修复 `git-revision` 插件在无 git 环境下的构建崩溃（回退版本号 `3.21.0`）；
  - `example/src/utils.ts` 改用 `ketcher-standalone/dist/binaryWasm`，
    Indigo 以完整 `.wasm` 分发（渲染 11.38MB + 无渲染 7.28MB）；
  - `webpack.config.js` 恢复 wasm 复制规则（静态目录 + 根目录双保险）；
  - 仍为 `KETCHER_MULTI_LANGUAGE_BUILD=true` 多语言构建，zh-CN 中文界面保留；
  - `example` 原生发送 `{eventType:'init'}`，不再需要 App.tsx 补丁。

### 新增
- 纯字母序列自动转 HELM：肽字母序列 → `PEPTIDE1{...}$$$$V2.0`，RNA / DNA 字母 →
  `RNA1{...}` / `DNA1{...}`，FASTA 直接交给编辑器解析（`toHelmSequence`）。
- 新增 `/chem-draw/load-report` 诊断路由（仅写本机 `C:\Users\Public\chem-draw\`），
  便于排查画板加载失败问题。

### 修复
- 弹窗/画板的大分子加载改用 `addFragment`（回退 `setHelm` / `setMolecule`），
  提升大分子结构载入的成功率。

## [1.4.5] - 2026-12-10

### 修复
- **启动时不再自动调出开发者调试面板**：Ketcher 示例应用右侧的「Terminal」调试面板
  与设置抽屉现在会在创建瞬间被隐藏（系统窗口由 WebView2 的
  `AddScriptToExecuteOnDocumentCreated` 注入修复脚本，应用内窗口由包装页的
  `fixKetcherLayout()` 轮询兜底），编辑器画布自动占满全宽。
- 画板系统窗口打开时会主动置前（TopMost 切换 + BringToForeground），不再躲在
  DSH 主窗口后面。

### 新增
- 应用内回退窗口（WebView2 不可用时的兜底）同样支持大分子模式：按 `mode` 切换
  编辑器并按 HELM 载入结构，与系统窗口行为一致。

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
