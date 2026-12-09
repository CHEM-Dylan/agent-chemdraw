# 开源前合规审计记录

- 审计对象：`chem-draw` 插件（版本 1.4.2，DSH 本地 bundle）
- 审计时间：2026-12-08
- 审计范围：插件自有源码、随包静态资源、RDKit wheel、打包清单
- 结论：**未发现敏感信息**；第三方声明原先缺失，已在 `agent-chemdraw` 仓库中补齐；
  RDKit 未修改（哈希校验通过），Ketcher 为原样预构建产物（结构性核查）。

---

## 1. 敏感信息扫描

### 1.1 扫描对象

| 类别 | 文件 |
| --- | --- |
| 自有源码 | `src/index.js`、`src/client.js`、`src/bridge.py`、`src/popup.ps1`、`package.json`、`src/cordis.patch.yml` |
| 包装页 | `src/assets/board.html`、`agent-popup.html`、`3d.html`、`index.html` |
| 资源 | `src/locale/*.json`、`src/icon.svg` |
| 构建产物 | `src/assets/static/**`（含 jQuery、3Dmol、Ketcher chunk） |
| 运行时 | `src/rdkit/**`、`src/wv2/**` |

### 1.2 扫描模式

```text
sk-[A-Za-z0-9]{10,} | api[_-]?key | apikey | secret | password | passwd
token | credential | BEGIN (RSA|OPENSSH|PRIVATE) | ghp_ | github_pat_
AKIA[0-9A-Z]{16} | B earer | Authorization | smtp | @<domain>
C:\Users\<用户名> | AppData | <本机用户名>
```

### 1.3 结果

| 检查项 | 结果 |
| --- | --- |
| 硬编码 API Key / Token / 密码 | 未发现（0 命中） |
| 私钥 / 证书 | 未发现 |
| `.env`、`.credentials*`、`secrets.*`、`*.pem`、`*.key` | 仓库内不存在 |
| 个人绝对路径 | 未发现；仅有固定系统路径 `C:\Users\Public\chem-draw`（非用户名路径） |
| 邮箱 / 个人身份信息 | 未发现 |
| 带凭据的 URL | 未发现 |
| 构建产物中残留构建机路径 | 未发现 |
| 本机绝对路径 | 仅 pip 安装时生成的 `src/rdkit/bin/*.exe` 内嵌 Python 解释器路径（含用户名）；已删除，见 §4 |
| 运行时数据（boards.json、日志、附件、会话） | 未纳入仓库 |

> 说明：源码中出现的 `token` 仅是 `src/bridge.py` 协议注释里的 `<token>` 占位符，
> 表示请求 id，不是凭据。

### 1.4 运行时数据边界

插件唯一持久化写入是 `~/.dsh/chem-draw/boards.json`（用户主动保存的画板）与
`C:\Users\Public\chem-draw\`（窗口启动脚本、WebView2 DLL、临时 WebView2 profile）。
两者都不包含密钥，且不在仓库中。

---

## 2. 第三方声明：审计前的状态

| 项目 | 审计前 | 是否合规 |
| --- | --- | --- |
| 项目级 `LICENSE` | 不存在 | ✗ 无许可证声明 |
| `package.json` 的 `license` 字段 | 不存在（且 `private: true`） | ✗ |
| `THIRD_PARTY_LICENSES` / `NOTICE` | 不存在 | ✗ |
| Ketcher 许可证 | 构建目录内没有 Apache-2.0 全文；npm 包仅 `package.json` 标注 `license: "Apache-2.0"` | ✗ 缺少随附副本 |
| Ketcher NOTICE | 未随包 | ✗ |
| RDKit 许可证 | wheel 内 `rdkit/rdkit/license.txt`（BSD-3）、`rdkit-2026.9.1.dist-info/LICENSE.md`（MIT）存在 | ✓（但无项目级汇总） |
| 3Dmol.js 许可证 | `3Dmol-min.js` 引用 `3Dmol-min.js.LICENSE.txt`，该文件**缺失** | ✗ |
| jQuery 许可证 | 文件头保留 MIT 声明 | ✓ |
| WebView2 | Microsoft 再分发程序集，无随附条款 | △ 需在 NOTICE 中说明 |

**结论**：审计前只有 RDKit 上游包内自带许可证，缺少项目级许可证与第三方汇总，
不满足 Apache-2.0 / BSD-3-Clause 的再分发要求。

### 2.1 本次补齐

1. `LICENSE`：本项目 MIT 全文。
2. `THIRD_PARTY_LICENSES.md`：Ketcher（Apache-2.0 全文 + NOTICE）、RDKit（BSD-3 全文）、
   rdkit-pypi（MIT）、NumPy（BSD-3）、Pillow（MIT-CMU）、3Dmol.js（BSD-3 全文）、
   jQuery（MIT）、WebView2 说明、Miew/Three.js/Lodash/React/crc32.js 声明。
3. `src/assets/static/js/3Dmol-min.js.LICENSE.txt`：按上游补回缺失的许可证文件。
4. `package.json`：`license: "MIT"`，移除 `private`。

---

## 3. 第三方源码是否被修改

### 3.1 RDKit —— 未修改（可验证）

- wheel：`rdkit 2026.9.1`（Windows x64，CPython 3.12）
- 校验方法：读取 `rdkit-2026.9.1.dist-info/RECORD`，对 950 条带
  `sha256=<urlsafe-base64>` 的记录逐文件重算 SHA-256。
- 结果：**950 条全部匹配，0 条不匹配，0 条缺失**。
- 附带依赖：`numpy 2.5.4`、`Pillow 13.0.0`，同为 wheel 原样内容。
- 结论：RDKit 及其依赖的二进制/绑定未做任何改动；插件只通过 `bridge.py`
  调用公开 Python API（`Chem.MolFromSmiles`、`ETKDGv3`、`MMFFOptimizeMolecule` 等）。
- 例外（仓库整理，非 wheel 内容）：pip 安装时在 `src/rdkit/bin/` 生成的两个入口
  脚本 `f2py.exe`、`numpy-config.exe` 内嵌了本机 Python 绝对路径（含用户名），
  已从开源副本删除。它们不在 wheel 的 `RECORD` 清单中，不影响上述 950/950 校验，
  也不是插件运行所需。

### 3.2 Ketcher —— 源码构建（多语言，含 zh-CN 中文界面）

> 2026-12-09 修订：此前随包的是官方 release 预构建产物（仅英文），导致中文界面
> 回归消失。现已改为**从源码构建多语言版本**，恢复 zh-CN 简体中文界面。

- 版本：3.21.0（[epam/ketcher](https://github.com/epam/ketcher) 的 `v3.21.0` 标签）
- 源码包：`https://codeload.github.com/epam/ketcher/tar.gz/refs/tags/v3.21.0`
  （SHA-256：`E9903472A017AD284FAEE23020B883409FA44E86FFDE01C91A473184898B4CFB`）
- 构建：demo 应用（`demo/` 工作区），Node ≥ 24.20（实际 24.21），npm 11；
  `KETCHER_MULTI_LANGUAGE_BUILD=true`（ketcher-react/ketcher-macromolecules
  打包全部语言，本仓库语言集为 en + zh-CN）；`PUBLIC_URL=.` 生成相对资源路径
  （插件在 `/chem-draw/` 前缀下服务，必须相对）；`GENERATE_SOURCEMAP=false`。
- **源码修改（1 处）**：`demo/src/App.tsx` 的 `onInit` 增加约 8 行——初始化完成后
  向父窗口发送 `{eventType:'init'}` 消息（旧版构建的同款行为，包装页借此即时载入
  结构；无此消息时包装页自动降级为每秒轮询，不影响功能）。已在
  `THIRD_PARTY_LICENSES.md` §1 以「修改声明」显著注明，满足 Apache-2.0 §4(b)。
- **验证**：
  - zh-CN 资源已打包：构建产物中 `\u64a4`(撤)=1、`\u6e05`(清)=3、`\u4fdd`(保)=16、
    `zh-CN`=2 —— 与旧 3.21.0-rc.1 构建**逐项一致**；
  - `ketcher-language` 存储键读取逻辑仍在；包装页默认写入 `zh-CN` → 界面默认中文；
  - `window.ketcher`（`globalThis.ketcher=…`）与 `{eventType:'init'}` 消息均已确认在产物中；
  - 产物 5 个 bundle 全部通过 `node --check`；
  - 构建产物内无 `chem-draw` / 画板相关字符串（插件逻辑未注入）。
- 兼容性核查：`setMolecule` / `getSmiles` / `getMolfile` / `generateImage` /
  `clear` 等公开方法均在；包装页代码无需改动。
- 历史记录：3.21.0-rc.1（官方产物）→ 3.21.0（官方产物，32/32 字节一致）→
  3.21.0（源码构建，多语言中文界面，本次）。

### 3.3 WebView2 —— 未修改

`src/wv2/` 为 Microsoft WebView2 SDK 1.0.4314.35 的托管程序集与 Loader，
原样再分发，未加壳、未改签名。

---

## 4. 本次为开源所做的改动

| 改动 | 文件 |
| --- | --- |
| 包名 `@local/chem-draw` → `agent-chemdraw` | `package.json`、`src/cordis.patch.yml`、`src/client.js` |
| 入口移到 `src/`（`exports` 与 bundle patch 同步） | `package.json` |
| 增加 `license`、`keywords`、`files` | `package.json` |
| 新增项目许可证与第三方声明 | `LICENSE`、`THIRD_PARTY_LICENSES.md` |
| 新增安全策略 | `SECURITY.md` |
| 新增忽略规则（密钥/依赖/构建产物/IDE/本地配置） | `.gitignore` |
| 补回 3Dmol 许可证文件 | `src/assets/static/js/3Dmol-min.js.LICENSE.txt` |
| 删除 pip 生成的入口脚本（内嵌本机路径） | `src/rdkit/bin/f2py.exe`、`src/rdkit/bin/numpy-config.exe` |
| 清除 Python 字节码缓存（其中记录了编译时本机路径） | 全部 `__pycache__/` |
| Ketcher 3.21.0-rc.1 → 3.21.0（官方 release 构建，32/32 字节一致） | `src/assets/`（Ketcher 文件）、`src/index.js`（包装页改名引用） |
| Ketcher 改为源码构建多语言版（恢复 zh-CN 中文界面；`App.tsx` 补 init 消息） | `src/assets/`（Ketcher 构建产物） |
| 版本号 1.4.2 → 1.4.3（中文界面回归修复） | `package.json` |
| 声明 cordis 服务依赖 `inject: ['webServer','tools']`，修复启动时序竞态导致的“行 active 但路由未注册”问题 | `src/index.js` |
| 为关键代码补充注释 | `src/index.js`、`src/client.js`、`src/bridge.py`、三个包装页 |
| 审计记录 | `docs/COMPLIANCE.md`（本文件） |

> 本机已安装副本（`...\deepseek-harness\default-workspace\chem-draw`）已随以上改动同步更新；
> 以上改动同样存在于新仓库 `agent-chemdraw`（本仓库）。

---

## 5. 遗留风险与建议

### 5.1 已修复：启动竞态（2026-12-08）

现象：DSH 重启后插件行显示「启用/active」，但 `/chem-draw/*` 路由全部 404、
`chem_draw` 工具未注册；停用再启用插件即恢复。

根因：插件 `apply()` 里用 `ctx.get('webServer')` 一次性读取服务。Cordis 的
`ctx.get` 是 strict 读取——只有提供该服务的 fiber 已进入 active 状态时才返回
服务，否则返回 `undefined`；启动过程中 Web 服务器 fiber 尚未就绪时，插件代码
走到 `if (webServer !== undefined)` 分支就静默跳过路由注册，而 `apply()` 本身
正常返回，于是行显示 active 却没有路由。是否触发取决于启动时序，因此是随机
复现。

修复：为插件声明 cordis 依赖 `export const inject = ['webServer', 'tools']`。
Cordis 会等两个服务都可用后才执行 `apply()`，服务晚到会自动重试，服务重载会
自动重新应用（`ctx.effect` 已保证注册可清理）。此修复同时惠及从本仓库安装的
所有用户。

### 5.2 遗留风险

| 风险 | 说明 | 建议 |
| --- | --- | --- |
| 共享目录 | `C:\Users\Public\chem-draw` 多用户可写，存在本地 DLL/脚本替换风险 | 改用按用户隔离的 ASCII 路径并校验文件哈希 |
| 进程清理 | `killStaleBridges()` 按命令行匹配 `bridge.py` 结束 python | 改为记录 PID/端口，避免误杀 |
| postMessage 来源 | `3d.html` 未校验 `event.origin` | 增加来源校验（同源） |
| 仓库体积 | 约 144 MB（Ketcher 构建 + RDKit wheel） | 如需瘦身，把 `src/rdkit`、`src/wv2` 移到 Release 资产并加安装脚本 |
| 无 CI | 仓库只有手工自检命令 | 增加 GitHub Actions：语法检查、敏感信息扫描、许可证检查 |
| 未发布 npm | `package.json` 已可发布，但含 144 MB 运行时会触发体积限制 | 发布前拆分运行时分发 |
