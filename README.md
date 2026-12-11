# agent-chemdraw

[![License: MIT](https://img.shields.io/badge/license-MIT-green.svg)](LICENSE)
[![check](https://github.com/CHEM-Dylan/agent-chemdraw/actions/workflows/check.yml/badge.svg)](https://github.com/CHEM-Dylan/agent-chemdraw/actions/workflows/check.yml)
[![DeepSeek Harness plugin](https://img.shields.io/badge/DeepSeek%20Harness-plugin-0f9d8f)](https://github.com/topics/dsh-plugin)
[![Ketcher](https://img.shields.io/badge/Ketcher-3.21.0-blue)](https://github.com/epam/ketcher)
[![RDKit](https://img.shields.io/badge/RDKit-2026.9.1-orange)](https://www.rdkit.org/)
[![GitHub stars](https://img.shields.io/github/stars/CHEM-Dylan/agent-chemdraw?style=social)](https://github.com/CHEM-Dylan/agent-chemdraw/stargazers)

给 DeepSeek Harness 对话加一块**化学画板**：在独立的系统窗口里用
[Ketcher](https://github.com/epam/ketcher) 画结构式/反应式，一键把 SMILES
送进对话，或用 [RDKit](https://www.rdkit.org/) 把 2D 结构转成可旋转的 3D 模型。

- 插件类型：DSH bundle（Host + Client）
- 平台：Windows 10/11（系统窗口基于 PowerShell + WinForms + WebView2）
- 许可证：MIT（第三方组件见 [THIRD_PARTY_LICENSES.md](THIRD_PARTY_LICENSES.md)）
- 仓库话题：`dsh-plugin`

## 功能

| 能力 | 说明 |
| --- | --- |
| 独立画板窗口 | 原生系统窗口（最小化/最大化/关闭），不挤占对话布局 |
| Ketcher 编辑器 | SMILES / Molfile / 反应式，中文界面默认开启 |
| 发送到对话 | 把当前结构的 SMILES 写入输入框（失败时自动复制到剪贴板） |
| 复制图片 | 直接把结构图以 PNG 放进剪贴板 |
| RDKit 3D | 2D → 3D 嵌入 + MMFF/UFF 优化，3Dmol.js 渲染，球棍/空间填充切换 |
| 保存画板 | 画板快照保存在 `~/.dsh/chem-draw/boards.json`，所有窗口共享 |
| 模型工具 `chem_draw` | 助手可主动绘图：`chem_draw("c1ccccc1")`，自动弹出画板 |

## 环境要求

| 依赖 | 说明 |
| --- | --- |
| DeepSeek Harness | 桌面版（Web UI 亦可，但系统窗口功能需要本机 Windows） |
| Windows 10/11 | 需要 WebView2 Evergreen Runtime（Win11 与新版 Win10 默认自带） |
| Python 3.12 | 优先使用 DSH 运行时内置的 Python；也可用 `DSH_PYTHON` 指定 |
| 磁盘 | 约 145 MB（内含 Ketcher 构建与 RDKit wheel） |

## 安装（面向用户）

三步即可，全程不需要会编程。

### 第 1 步：获取插件

```powershell
git clone https://github.com/CHEM-Dylan/agent-chemdraw.git
```

> 没装 git 的话，在仓库页面点绿色 **Code → Download ZIP** 下载并解压，效果一样。
> 仓库约 145 MB（内含 Ketcher 编辑器与 RDKit 运行时），首次下载需要一点时间。

### 第 2 步：在 DSH 中安装

打开 DeepSeek Harness → **插件（Plugins）** → **添加插件（Add plugin）** →
选择刚下载的 `agent-chemdraw` 文件夹。

> 或者直接对 DSH 里的助手说：“安装本地插件 `<agent-chemdraw 文件夹的完整路径>`”，
> 授权后它会自动完成安装。

### 第 3 步：验证

- 输入框工具行出现 **🧪 化学画板** 按钮；
- 点击后弹出独立画板窗口（Ketcher 编辑器，右上角 About 显示 v3.21.0）；
- 画一个结构 →「3D 视图」→ 出现可旋转的 3D 模型。

> 安装完成后建议**重启一次 DSH**（或新开一个会话），让助手绘图工具 `chem_draw`
> 完整生效。

### 常见问题（FAQ）

| 现象 | 处理 |
| --- | --- |
| 画板一直显示“正在加载编辑器…” | 到 **设置 → 插件** 把「化学画板」停用再启用一次（v1.4.2 已修复该启动竞态；若仍出现请到 [Issues](https://github.com/CHEM-Dylan/agent-chemdraw/issues) 报告） |
| 「3D 视图」提示 RDKit 不可用 | 确认 DSH 自带的 Python 运行时完好；或设置环境变量 `DSH_PYTHON` 指向可用的 python.exe 后重启 DSH |
| 没有弹出独立窗口 | 需要 Windows 10/11 + [WebView2 Runtime](https://developer.microsoft.com/microsoft-edge/webview2/)；Linux/macOS 只能使用应用内窗口 |
| 想卸载 | 插件页删除即可；用户数据在 `~/.dsh/chem-draw/` 与 `C:\Users\Public\chem-draw\`，可一并手动清理 |
| 遇到 Bug 或想提需求 | 到 [Issues](https://github.com/CHEM-Dylan/agent-chemdraw/issues) 提交，安全相关问题按 [SECURITY.md](SECURITY.md) 私下报告 |

## 使用

1. **手动画板**：点输入框左侧的 🧪，画完点「发送到对话」，SMILES 会写进输入框。
2. **让助手画**：直接说“帮我画一个阿司匹林”，助手会调用 `chem_draw`，
   画板窗口自动弹出并载入结构。
3. **3D 模型**：在画板点「3D 视图」，或在助手绘制的结构窗口点「3D 视图」。
4. **保存/复用**：工具栏「保存画板」，下次从「— 已保存画板 —」下拉框打开。

## 项目结构

```text
agent-chemdraw/
├─ .gitignore                 # 密钥/依赖/构建产物/IDE/本地配置（最先提交）
├─ LICENSE                    # 本项目 MIT 许可证全文
├─ THIRD_PARTY_LICENSES.md    # Ketcher、RDKit 等第三方归属与完整许可证
├─ SECURITY.md                # 漏洞报告方式与安全模型
├─ CONTRIBUTING.md            # 贡献指南（Issue / PR / 自检 / 第三方升级）
├─ CHANGELOG.md               # 更新日志
├─ README.md
├─ package.json               # DSH bundle 清单（入口指向 src/）
├─ .github/                   # Issue/PR 模板与 CI（语法 + 敏感信息检查）
├─ docs/
│  └─ COMPLIANCE.md          # 开源前审计记录（敏感信息、第三方、变更）
└─ src/
   ├─ index.js               # Host：静态服务、路由、RDKit 桥、chem_draw 工具
   ├─ client.js              # Client：输入框入口、浮动窗口、3D/画板 UI
   ├─ bridge.py              # RDKit 2D→3D 常驻桥（JSON lines over stdio）
   ├─ popup.ps1              # WinForms + WebView2 系统窗口启动器
   ├─ cordis.patch.yml       # bundle 安装补丁
   ├─ icon.svg / locale/     # 图标与中英文案
   ├─ assets/                # Ketcher 3.21.0 多语言构建（zh-CN 中文界面）+ 包装页 + 3Dmol/jQuery
   ├─ rdkit/                 # RDKit 2026.9.1 wheel（含 numpy、Pillow）
   └─ wv2/                   # WebView2 托管程序集（Microsoft 可再分发）
```

`src/index.js` 通过自身所在目录解析 `assets/`、`rdkit/`、`bridge.py`、`popup.ps1`，
因此移动/改名时请保持相对布局。

## 第三方组件与合规

完整的版权声明与许可证全文见 **[THIRD_PARTY_LICENSES.md](THIRD_PARTY_LICENSES.md)**，
本次开源前的检查记录见 **[docs/COMPLIANCE.md](docs/COMPLIANCE.md)**。摘要：

| 组件 | 版本 | 许可证 | 修改状态 |
| --- | --- | --- | --- |
| Ketcher | 3.21.0 | Apache-2.0 | 源码构建（多语言，含 zh-CN 中文界面）；构建期改动已声明（`THIRD_PARTY_LICENSES.md` §1） |
| RDKit | 2026.9.1 | BSD-3-Clause | 未修改（wheel `RECORD` 逐文件校验 950/950 通过） |
| NumPy | 2.5.4 | BSD-3-Clause | 未修改 |
| Pillow | 13.0.0 | MIT-CMU | 未修改 |
| 3Dmol.js | 随包构建 | BSD-3-Clause | 未修改 |
| jQuery | 3.7.1 | MIT | 未修改 |
| WebView2 | 1.0.4314.35 | Microsoft 再分发许可 | 未修改 |

合规结论：

- 原插件**没有**项目级 `LICENSE`、`THIRD_PARTY_LICENSES` 或 `SECURITY`；只有在 RDKit
  wheel 内部自带的上游许可证文件。本仓库已补齐。
- Ketcher 构建内没有单独的 LICENSE 文件（npm 包只带 `package.json` 的 license 字段），
  本仓库已按 Apache-2.0 收录全文与 NOTICE。
- 3Dmol.js 原本缺少其 `LICENSE.txt` 引用文件，已补回
  `src/assets/static/js/3Dmol-min.js.LICENSE.txt`。
- Ketcher 构建未发现被注入插件代码的痕迹（构建内不含 `chem-draw` / 画板相关字符串）。
  Ketcher 为**源码构建**：`v3.21.0` 标签 + `KETCHER_MULTI_LANGUAGE_BUILD=true`（含
  zh-CN 中文界面）+ 一处 init 消息补丁，配方与校验记录见 `docs/COMPLIANCE.md` §3.2，
  修改声明见 `THIRD_PARTY_LICENSES.md` §1（满足 Apache-2.0 §4(b)）。

## 安全

- 插件不读取、不存储、不上传任何 API Key、Cookie 或凭据；唯一持久化数据是用户主动
  保存的画板 JSON。
- 所有 `/chem-draw/*` 路由都注册在 DSH 本地 Web 服务上，请求体有大小上限，静态文件
  路径做了归一化并限制在 `assets/` 内。
- 已知边界（如 `C:\Users\Public\chem-draw` 为多用户可写目录）与漏洞报告方式见
  **[SECURITY.md](SECURITY.md)**。

## 开发与自检

```powershell
# JavaScript 语法检查（node 来自 DSH 运行时）
node --check src/index.js
node --check src/client.js

# Python 语法检查
python -m py_compile src/bridge.py

# 敏感信息复扫（应无命中）
Select-String -Path src/*.js,src/*.py,src/*.ps1,src/assets/*.html `
  -Pattern 'sk-[A-Za-z0-9]{10,}|api[_-]?key|password|BEGIN .*PRIVATE KEY|ghp_'
```

替换/重建 Ketcher 时（保持中文界面与完整 Indigo），按以下配方从源码构建：

```powershell
# 1. 获取源码（tag 替换为需要的版本；SHA-256 见 docs/COMPLIANCE.md）
#    https://codeload.github.com/epam/ketcher/tar.gz/refs/tags/v3.21.0
#    用 Python tarfile 解压（Windows 自带 tar 会丢失含 Unicode 文件名的文件），
#    并放到纯 ASCII 路径（如 C:\Users\Public\ketcher-build）
# 2. 安装依赖（Node ≥ 24.20、npm 11；镜像源可选）
npm install
# 3. 源码修复（详见 THIRD_PARTY_LICENSES.md §1 修改声明）：
#    - git-revision 插件：无 git 环境时回退版本号
#    - example/src/utils.ts：改用 ketcher-standalone/dist/binaryWasm
#    - webpack.config.js：恢复 wasm 复制规则（静态目录 + 根目录）
# 4. 构建 example（多语言）
$env:KETCHER_MULTI_LANGUAGE_BUILD='true'; $env:GENERATE_SOURCEMAP='false'
npm run build:example:standalone
```

用构建产物覆盖 `src/assets/` 下的 Ketcher 文件，保留插件自有文件
`board.html` / `agent-popup.html` / `3d.html`、`jquery.min.js`、`3Dmol-min.js`
及其许可证文件；同步更新 README/THIRD_PARTY/COMPLIANCE 的版本号、源码包 SHA-256
与修改声明。

## 仓库话题

建议在 GitHub 仓库设置中添加：

```powershell
gh repo edit CHEM-Dylan/agent-chemdraw `
  --add-topic dsh-plugin `
  --add-topic deepseek-harness `
  --add-topic chemistry `
  --add-topic ketcher `
  --add-topic rdkit
```

## 社区与贡献

欢迎反馈与共建：Bug 与需求请提 [Issues](https://github.com/CHEM-Dylan/agent-chemdraw/issues)，
安全相关问题按 [SECURITY.md](SECURITY.md) 私下报告，代码贡献见
[CONTRIBUTING.md](CONTRIBUTING.md)。版本变更见 [CHANGELOG.md](CHANGELOG.md)。

## 许可证

本项目代码以 **MIT** 发布，见 [LICENSE](LICENSE)。
Ketcher（Apache-2.0）、RDKit（BSD-3-Clause）及其他第三方组件仍归其各自权利人所有，
再分发时请保留 [THIRD_PARTY_LICENSES.md](THIRD_PARTY_LICENSES.md) 与
`src/assets/static/js/*.LICENSE.txt`。

## 致谢

- [EPAM Ketcher](https://github.com/epam/ketcher) — 结构编辑器
- [RDKit](https://www.rdkit.org/) — 化学信息学与 3D 构象生成
- [3Dmol.js](https://github.com/3dmol/3Dmol.js) — 3D 渲染
- [DeepSeek Harness](https://github.com/deepseek-ai) — 插件运行时
