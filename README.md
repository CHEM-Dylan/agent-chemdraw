# agent-chemdraw

[![License: MIT](https://img.shields.io/badge/license-MIT-green.svg)](LICENSE)
[![check](https://github.com/CHEM-Dylan/agent-chemdraw/actions/workflows/check.yml/badge.svg)](https://github.com/CHEM-Dylan/agent-chemdraw/actions/workflows/check.yml)
[![DeepSeek Harness plugin](https://img.shields.io/badge/DeepSeek%20Harness-plugin-0f9d8f)](https://github.com/topics/dsh-plugin)
[![Ketcher](https://img.shields.io/badge/Ketcher-3.21.0-blue)](https://github.com/epam/ketcher)
[![RDKit](https://img.shields.io/badge/RDKit-2026.9.1-orange)](https://www.rdkit.org/)
[![GitHub stars](https://img.shields.io/github/stars/CHEM-Dylan/agent-chemdraw?style=social)](https://github.com/CHEM-Dylan/agent-chemdraw/stargazers)

给 DeepSeek Harness 对话加一块**化学画板**：在独立的系统窗口里用
[Ketcher](https://github.com/epam/ketcher) 画小分子结构/反应式，或用大分子模式编辑
多肽、RNA、DNA（HELM/KET）；一键把 SMILES/HELM 送进对话，并用
[RDKit](https://www.rdkit.org/) 把小分子 2D 结构转成可旋转的 3D 模型。

- 插件类型：DSH bundle（Host + Client）
- 平台：Windows 10/11（系统窗口基于 PowerShell + WinForms + WebView2）
- 许可证：MIT（第三方组件见 [THIRD_PARTY_LICENSES.md](THIRD_PARTY_LICENSES.md)）

## 功能

| 能力 | 说明 |
| --- | --- |
| 独立画板窗口 | 原生系统窗口（最小化/最大化/关闭），不挤占对话布局 |
| Ketcher 编辑器 | 小分子：SMILES / Molfile / 反应式；大分子：HELM / KET（多肽、RNA、DNA、单体序列）；中文界面默认开启 |
| 大分子模式 | 工具栏「大分子模式」按钮切换；纯字母肽/RNA/DNA 序列与 FASTA 自动转 HELM；大分子模式暂不支持 3D 视图与复制图片 |
| 发送到对话 | 把当前结构的 SMILES（大分子模式为 HELM）写入输入框（失败时自动复制到剪贴板） |
| 复制图片 | 直接把结构图以 PNG 放进剪贴板（仅小分子模式） |
| RDKit 3D | 小分子 2D → 3D 嵌入 + MMFF/UFF 优化，3Dmol.js 渲染，球棍/空间填充切换 |
| 保存画板 | 画板快照保存在 `~/.dsh/chem-draw/boards.json`，所有窗口共享 |
| 模型工具 `chem_draw` | 助手可主动绘图：SMILES/Molfile/反应式，或 HELM 与肽/RNA/DNA 序列，自动弹出画板 |

## 环境要求

| 依赖 | 说明 |
| --- | --- |
| DeepSeek Harness | 桌面版（Web UI 亦可，但系统窗口功能需要本机 Windows） |
| Windows 10/11 | 需要 WebView2 Evergreen Runtime（Win11 与新版 Win10 默认自带） |
| Python 3.12 | 优先使用 DSH 运行时内置的 Python；也可用 `DSH_PYTHON` 指定 |
| 磁盘 | 约 195 MB（内含 Ketcher 构建与 RDKit wheel） |

## 安装

三步即可，全程不需要会编程。

### 第 1 步：获取插件

```powershell
git clone https://github.com/CHEM-Dylan/agent-chemdraw.git
```

> 没装 git 的话，在仓库页面点绿色 **Code → Download ZIP** 下载并解压，效果一样。
> 仓库约 195 MB（克隆后工作区；内含 Ketcher 编辑器与 RDKit 运行时），首次下载需要一点时间。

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
| 画板一直显示“正在加载编辑器…” | 到 **设置 → 插件** 把「化学画板」停用再启用一次（v1.4.2 起已修复该启动竞态；若仍出现请到 [Issues](https://github.com/CHEM-Dylan/agent-chemdraw/issues) 报告） |
| 「3D 视图」提示 RDKit 不可用 | 确认 DSH 自带的 Python 运行时完好；或设置环境变量 `DSH_PYTHON` 指向可用的 python.exe 后重启 DSH |
| 大分子模式下没有「3D 视图 / 复制图片」 | 目前 3D 转换与图片复制仅支持小分子模式 |
| 没有弹出独立窗口 | 需要 Windows 10/11 + [WebView2 Runtime](https://developer.microsoft.com/microsoft-edge/webview2/)；Linux/macOS 只能使用应用内窗口 |
| 想卸载 | 插件页删除即可；用户数据在 `~/.dsh/chem-draw/` 与 `C:\Users\Public\chem-draw\`，可一并手动清理 |
| 遇到 Bug 或想提需求 | 到 [Issues](https://github.com/CHEM-Dylan/agent-chemdraw/issues) 提交，安全相关问题按 [SECURITY.md](SECURITY.md) 私下报告 |

## 使用

1. **手动画板**：点输入框左侧的 🧪，画完点「发送到对话」，SMILES 会写进输入框。
2. **大分子**：在画板点工具栏「大分子模式」，输入/粘贴 HELM、KET 或肽/RNA/DNA 单字母序列；
   也可以直接让助手画（如“画一段 ACDEFGHIK 肽链”），它会自动识别并切到大分子模式。
3. **让助手画**：直接说“帮我画一个阿司匹林”，助手会调用 `chem_draw`，
   画板窗口自动弹出并载入结构。
4. **3D 模型**：在画板点「3D 视图」，或在助手绘制的结构窗口点「3D 视图」（小分子）。
5. **保存/复用**：工具栏「保存画板」，下次从「— 已保存画板 —」下拉框打开。

## 第三方组件与合规

完整的版权归属、许可证文本与修改声明见
**[THIRD_PARTY_LICENSES.md](THIRD_PARTY_LICENSES.md)**。摘要：

| 组件 | 版本 | 许可证 | 修改状态 |
| --- | --- | --- | --- |
| Ketcher | 3.21.0 | Apache-2.0 | 源码构建（多语言，含 zh-CN 中文界面）；构建期改动已声明（`THIRD_PARTY_LICENSES.md` §1） |
| RDKit | 2026.9.1 | BSD-3-Clause | 未修改（wheel `RECORD` 逐文件校验 950/950 通过） |
| NumPy | 2.5.4 | BSD-3-Clause | 未修改 |
| Pillow | 13.0.0 | MIT-CMU | 未修改 |
| 3Dmol.js | 随包构建 | BSD-3-Clause | 未修改 |
| jQuery | 3.7.1 | MIT | 未修改 |
| WebView2 | 1.0.4314.35 | Microsoft 再分发许可 | 未修改 |

说明：

- 本项目代码以 MIT 发布；Ketcher（Apache-2.0）与 RDKit（BSD-3-Clause）的许可证全文、
  其他组件的版权归属均收录在 [THIRD_PARTY_LICENSES.md](THIRD_PARTY_LICENSES.md)。
- Ketcher 由官方 `v3.21.0` 源码构建（`example` 工作区，多语言界面，含构建期修复），
  具体修改已在 `THIRD_PARTY_LICENSES.md` §1 按 Apache-2.0 第 4(b) 条声明。

## 安全

- 插件不读取、不存储、不上传任何 API Key、Cookie 或凭据。本地持久化数据仅包括：
  用户主动保存的画板（`~/.dsh/chem-draw/boards.json`）以及加载诊断日志与文库快照
  （`C:\Users\Public\chem-draw\load-report.log`、`library-ket.json`）。
- 所有 `/chem-draw/*` 路由都注册在 DSH 本地 Web 服务上，请求体有大小上限，静态文件
  路径做了归一化并限制在 `assets/` 内。
- 已知边界（如 `C:\Users\Public\chem-draw` 为多用户可写目录）与漏洞报告方式见
  **[SECURITY.md](SECURITY.md)**。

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
