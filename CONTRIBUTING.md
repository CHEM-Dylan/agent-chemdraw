# 贡献指南 / Contributing

感谢你对 agent-chemdraw 的关注！这是一个 DeepSeek Harness（DSH）插件，
用 Ketcher 画化学结构、用 RDKit 做 2D→3D 转换。

## 提 Issue

- **Bug 报告**请使用 Bug 模板，并尽量附上：DSH 版本、Windows 版本、复现步骤、
  现象截图。如果画板窗口打不开，请附上 `C:\Users\Public\chem-draw\init-error.log`
  或 `load-report.log`（若存在）与 DSH 设置 → 插件页里该插件的状态。
- **功能建议**请说明使用场景；涉及化学/结构编辑的请给出示例 SMILES。
- **安全问题**请勿公开披露，按 [SECURITY.md](SECURITY.md) 私下报告。

## 提 Pull Request

1. 先开 Issue 说明要做什么，避免重复劳动。
2. Fork 仓库，在 `main` 基础上创建分支。
3. 运行自检（见下），保持代码风格与现有文件一致。
4. 提交信息清晰；一个 PR 只做一件事。
5. 涉及 Ketcher/RDKit 版本变更的 PR，必须同步更新
   [THIRD_PARTY_LICENSES.md](THIRD_PARTY_LICENSES.md) 与
   [docs/COMPLIANCE.md](docs/COMPLIANCE.md) 的版本与校验记录。

## 本地自检

```powershell
# JavaScript 语法（node ≥ 22）
node --check src/index.js
node --check src/client.js

# Python 语法
python -m py_compile src/bridge.py

# 敏感信息复扫（应无命中）
Select-String -Path src/index.js,src/client.js,src/bridge.py,src/popup.ps1,src/assets/board.html,src/assets/agent-popup.html,src/assets/3d.html `
  -Pattern 'sk-[A-Za-z0-9]{10,}|ghp_|AKIA[0-9A-Z]{16}|BEGIN .*PRIVATE KEY'
```

## 架构速览

- `src/index.js`（Host）：本地 Web 路由、RDKit 常驻桥、`chem_draw` 工具。
  通过 `export const inject = ['webServer', 'tools']` 声明服务依赖——请勿删除，
  否则启动竞态会复发（见 `docs/COMPLIANCE.md` §5.1）。
- `src/client.js`（Client）：输入框入口、浮动窗口、3D/画板 UI。
- `src/bridge.py`：RDKit 2D→3D 转换（JSON lines over stdio）。
- `src/popup.ps1`：WinForms + WebView2 独立系统窗口。
- `src/assets/`：Ketcher 3.21.0 多语言源码构建（`example` 工作区，含 zh-CN）+ 包装页 + 3Dmol/jQuery。
- `src/rdkit/`、`src/wv2/`：预编译运行时，请勿手工修改；升级见下文。

## 升级第三方组件

- **Ketcher**：不要使用官方 release zip（仅英文、无中文界面）。按
  `docs/COMPLIANCE.md` §3.2 的配方从 `epam/ketcher` 的对应 tag 源码构建
  `example` 工作区（`KETCHER_MULTI_LANGUAGE_BUILD=true`，含 git-revision 回退、
  `binaryWasm`、wasm 复制规则三处构建修复）；用构建产物替换 `src/assets/` 下
  Ketcher 文件，保留 `board.html` / `agent-popup.html` / `3d.html` 与
  `jquery.min.js`、`3Dmol-min.js`（含其 LICENSE 文件）。
- **RDKit**：`pip download rdkit==<ver> --only-binary :all:` 后解包替换
  `src/rdkit/`，并重新生成 `RECORD` 校验结果写入 COMPLIANCE。
- 版本变更必须更新 README 徽章、THIRD_PARTY_LICENSES（含修改声明）与 COMPLIANCE。

## 许可证

本项目以 MIT 发布（见 [LICENSE](LICENSE)）；第三方组件的许可与修改状态见
[THIRD_PARTY_LICENSES.md](THIRD_PARTY_LICENSES.md)。提交即表示你同意按 MIT
许可贡献你的代码。
