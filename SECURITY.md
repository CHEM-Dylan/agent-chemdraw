# 安全策略 / Security Policy

## 支持的版本

| 版本 | 支持状态 |
| --- | --- |
| 1.4.x | 接受安全报告 |
| < 1.4 | 不再维护 |

## 报告漏洞

请**不要**通过公开 issue 披露安全漏洞。

推荐方式：在 GitHub 仓库页面进入 **Security → Advisories → Report a vulnerability**
（GitHub Security Advisories），该渠道仅维护者可见。

如果仓库未启用私密报告，请先开一个**不含漏洞细节**的 issue，说明“需要私下联系渠道”，
维护者会回复一个私密渠道。报告时请尽量包含：

- 受影响版本与操作系统；
- 复现步骤或最小复现；
- 影响评估（如本地权限提升、路径穿越、XSS、任意代码执行）；
- 你希望公开的时间线。

## 响应流程

- 确认收到：7 天内；
- 初步评估与修复计划：14 天内；
- 修复发布后，经你同意在发布说明中致谢。

## 安全模型与已知边界

agent-chemdraw 是运行在用户本机的 DeepSeek Harness 插件，默认假设：

1. **本机单用户可信**。插件通过 DSH 自带的本地 Web 服务提供 `/chem-draw/*` 路由，
   不额外做身份认证；请勿把 DSH Web 端口暴露到不可信网络。
2. **不处理任何密钥**。插件不读取、不写入、不上传 API Key、Cookie 或凭据；
   本地持久化数据仅包括用户主动保存的画板（`~/.dsh/chem-draw/boards.json`）
   与加载诊断日志/文库快照（`C:\Users\Public\chem-draw\load-report.log`、
   `library-ket.json`）。
3. **Windows 专用**。系统窗口依赖 PowerShell 5.1、WinForms 与 WebView2
   Evergreen Runtime；插件会把启动脚本与 WebView2 托管程序集镜像到
   `C:\Users\Public\chem-draw\`，以规避 CJK 路径在 .NET Framework 下的加载问题。

### 已知风险（不在漏洞赏金范围，但会评估修复）

- `C:\Users\Public\chem-draw\` 是多用户可写目录。同一台机器上的其他本地用户
  理论上可替换其中的 `popup.ps1` 或 WebView2 DLL，从而以当前用户身份执行代码。
  在共享/多用户主机上运行时请留意；后续版本计划改用按用户隔离的 ASCII 路径并做
  完整性校验。
- `killStaleBridges()` 会结束命令行中包含 `bridge.py` 的 `python.exe` 进程，
  以清理重装遗留的桥接进程；若你同时运行其他同名脚本，可能被误杀。
- 3D 页面接受父窗口通过 `postMessage` 推送的 molfile，未校验消息来源；该页面
  仅由本插件在本地窗口中加载。

## 依赖安全

第三方组件与版本见 `THIRD_PARTY_LICENSES.md`。仓库中包含 Ketcher 静态资源
（源码构建）与 RDKit wheel（约 195 MB）；升级这些依赖时请同步更新版本记录与校验值。
