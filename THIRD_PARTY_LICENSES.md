# 第三方软件归属与许可证 / Third-Party Notices

agent-chemdraw 自身以 MIT 许可证发布（见 `LICENSE`）。本文件给出随仓库分发的
第三方组件的版权归属、许可证与修改状态；其中 **Ketcher 与 RDKit 的许可证全文
完整收录于本文件**，以满足 Apache-2.0 第 4 条与 BSD-3-Clause 第 2 条的再分发要求。

## 0. 汇总

| 组件 | 版本 | 许可证 | 版权归属 | 仓库内位置 | 是否修改 |
|---|---|---|---|---|---|
| Ketcher（example 应用，源码构建） | 3.21.0 | Apache-2.0 | Copyright (C) 2018 EPAM Systems | `src/assets/` | 有修改：多语言构建标志 + 3 处构建修复（见 §1 修改声明） |
| RDKit（Python wheel） | 2026.9.1 | BSD-3-Clause | Rational Discovery LLC, Greg Landrum, and others | `src/rdkit/` | 未修改（RECORD 校验 950/950 通过） |
| rdkit-pypi wheel 打包 | 2026.9.1 | MIT | Copyright (c) 2022 Christopher Kuenneth | `src/rdkit/rdkit-2026.9.1.dist-info/` | 未修改 |
| NumPy | 2.5.4 | BSD-3-Clause | Copyright (c) 2005-2026, NumPy Developers | `src/rdkit/numpy/` | 未修改 |
| Pillow | 13.0.0 | MIT-CMU (HPND) | Copyright (c) 2010 Jeffrey A. Clark and contributors | `src/rdkit/PIL/` | 未修改 |
| 3Dmol.js | 随包构建 | BSD-3-Clause | Copyright (c) 2014, University of Pittsburgh and contributors | `src/assets/static/js/3Dmol-min.js` | 未修改 |
| jQuery | 3.7.1 | MIT | OpenJS Foundation and other contributors | `src/assets/static/js/jquery.min.js` | 未修改 |
| Microsoft Edge WebView2 | 1.0.4314.35 | Microsoft 再分发许可 | Copyright (c) Microsoft Corporation | `src/wv2/` | 未修改 |
| Miew（Ketcher 构建内含） | 0.11.1 | MIT | Copyright (c) 2015-2025 EPAM Systems, Inc. | `src/assets/static/js/127.79e62b30.chunk.js` | 未修改 |
| Three.js（Miew/Ketcher 内含） | 构建内含 | MIT | Copyright 2010-2023 Three.js Authors | 同上 | 未修改 |
| Indigo（Ketcher 构建内含） | 1.49.0 | Apache-2.0 | Copyright (C) EPAM Systems | `src/assets/indigo-ketcher-1.49.0.wasm`（渲染）与 `-norender-`（无渲染） | 未修改 |
| Lodash / React / crc32.js（Ketcher 构建内含） | 构建内含 | MIT / MIT / Apache-2.0 | 见 `main.8843afcd.js.LICENSE.txt` | `src/assets/static/js/` | 未修改 |

> 说明：仓库内的 Ketcher 静态应用**由源码构建**，而非官方 release 产物：源码取自
> [epam/ketcher](https://github.com/epam/ketcher) 的 `v3.21.0` 标签（源码包 SHA-256
> `E9903472A017AD284FAEE23020B883409FA44E86FFDE01C91A473184898B4CFB`），构建目标是
> `example` 工作区（官方示例应用，本身不含 demo 的调试面板），以
> `KETCHER_MULTI_LANGUAGE_BUILD=true` 构建从而**包含 zh-CN 简体中文界面**；Indigo
> 1.49.0 以独立 `.wasm` 文件分发（`indigo-ketcher-1.49.0.wasm` 等）。插件的 UI 定制
> 都在同目录的 `board.html` / `agent-popup.html` / `3d.html` 包装页中，通过 Ketcher
> 公开 JS API 完成。

---

## 1. Ketcher

- 项目：Ketcher — web-based chemical structure editor
- 上游：https://github.com/epam/ketcher
- 版本：3.21.0（demo 应用源码构建；内嵌 Indigo 1.49.0）
- 许可证：Apache License 2.0
- 版权：Copyright (C) 2018 EPAM Systems
- 本仓库内路径：`src/assets/`（`index.html`、`static/`、`js/ketcherFunctions.js`）

**修改声明（Apache-2.0 第 4(b) 条）**：本仓库随附的 Ketcher 构建产物不是官方
release 二进制，而是在 `v3.21.0` 源码基础上做以下构建期修改后生成的：

1. 以构建标志 `KETCHER_MULTI_LANGUAGE_BUILD=true` 构建，使构建包含 zh-CN
   （简体中文）等界面语言——官方 release 构建默认仅英文。
2. 构建目标为 `example` 工作区（官方示例应用）；官方 `example` 构建本身不包含
   `demo` 工作区的调试面板（Terminal / 设置抽屉），面板问题在源码层面根除。
3. 修复无 git 环境下 `git-revision` 插件崩溃：无法读取版本号时回退为 `3.21.0`。
4. `example/src/utils.ts` 改用 `ketcher-standalone/dist/binaryWasm`（加载完整
   Indigo 引擎的 wasm 分发）。
5. `webpack.config.js` 恢复 wasm 复制规则（静态目录 + 根目录双保险），确保
   `indigo-ketcher-1.49.0.wasm` 等文件随构建产物分发。

除此之外未改动任何 Ketcher 源码。原始源码与完整构建配方记录于
`docs/COMPLIANCE.md`（§3.2）。

### 1.1 Ketcher NOTICE（原文）

 Ketcher
 Copyright (C) 2018 EPAM Systems
 This product includes software developed at EPAM Systems, Inc.

 In addition, this product contains dependencies on files licensed under:

 The FreeBSD Documentation License https://www.freebsd.org/copyright/freebsd-doc-license.html
 The MIT License https://opensource.org/licenses/MIT
 X11 License http://www.xfree86.org/3.3.6/COPYRIGHT2.html
 Academic Free License https://opensource.org/licenses/AFL-3.0
 Apache License, Version 1.0 http://www.apache.org/licenses/LICENSE-1.0
 Apache License, Version 2.0 http://www.apache.org/licenses/LICENSE-2.0
 The 2-Clause BSD License https://opensource.org/licenses/BSD-2-Clause
 The 3-Clause BSD License https://opensource.org/licenses/BSD-3-Clause
 ISC License (ISC) https://opensource.org/licenses/ISC
 GNU Lesser General Public License version 2.1 https://opensource.org/licenses/LGPL-2.1
 The Mozilla Public License https://opensource.org/licenses/MPL-1.0
 Public Domain https://wiki.creativecommons.org/wiki/Public_domain
 Unlicense http://unlicense.org/


### 1.2 Apache License 2.0（全文）

                                 Apache License
                           Version 2.0, January 2004
                        http://www.apache.org/licenses/

   TERMS AND CONDITIONS FOR USE, REPRODUCTION, AND DISTRIBUTION

   1. Definitions.

      "License" shall mean the terms and conditions for use, reproduction,
      and distribution as defined by Sections 1 through 9 of this document.

      "Licensor" shall mean the copyright owner or entity authorized by
      the copyright owner that is granting the License.

      "Legal Entity" shall mean the union of the acting entity and all
      other entities that control, are controlled by, or are under common
      control with that entity. For the purposes of this definition,
      "control" means (i) the power, direct or indirect, to cause the
      direction or management of such entity, whether by contract or
      otherwise, or (ii) ownership of fifty percent (50%) or more of the
      outstanding shares, or (iii) beneficial ownership of such entity.

      "You" (or "Your") shall mean an individual or Legal Entity
      exercising permissions granted by this License.

      "Source" form shall mean the preferred form for making modifications,
      including but not limited to software source code, documentation
      source, and configuration files.

      "Object" form shall mean any form resulting from mechanical
      transformation or translation of a Source form, including but
      not limited to compiled object code, generated documentation,
      and conversions to other media types.

      "Work" shall mean the work of authorship, whether in Source or
      Object form, made available under the License, as indicated by a
      copyright notice that is included in or attached to the work
      (an example is provided in the Appendix below).

      "Derivative Works" shall mean any work, whether in Source or Object
      form, that is based on (or derived from) the Work and for which the
      editorial revisions, annotations, elaborations, or other modifications
      represent, as a whole, an original work of authorship. For the purposes
      of this License, Derivative Works shall not include works that remain
      separable from, or merely link (or bind by name) to the interfaces of,
      the Work and Derivative Works thereof.

      "Contribution" shall mean any work of authorship, including
      the original version of the Work and any modifications or additions
      to that Work or Derivative Works thereof, that is intentionally
      submitted to Licensor for inclusion in the Work by the copyright owner
      or by an individual or Legal Entity authorized to submit on behalf of
      the copyright owner. For the purposes of this definition, "submitted"
      means any form of electronic, verbal, or written communication sent
      to the Licensor or its representatives, including but not limited to
      communication on electronic mailing lists, source code control systems,
      and issue tracking systems that are managed by, or on behalf of, the
      Licensor for the purpose of discussing and improving the Work, but
      excluding communication that is conspicuously marked or otherwise
      designated in writing by the copyright owner as "Not a Contribution."

      "Contributor" shall mean Licensor and any individual or Legal Entity
      on behalf of whom a Contribution has been received by Licensor and
      subsequently incorporated within the Work.

   2. Grant of Copyright License. Subject to the terms and conditions of
      this License, each Contributor hereby grants to You a perpetual,
      worldwide, non-exclusive, no-charge, royalty-free, irrevocable
      copyright license to reproduce, prepare Derivative Works of,
      publicly display, publicly perform, sublicense, and distribute the
      Work and such Derivative Works in Source or Object form.

   3. Grant of Patent License. Subject to the terms and conditions of
      this License, each Contributor hereby grants to You a perpetual,
      worldwide, non-exclusive, no-charge, royalty-free, irrevocable
      (except as stated in this section) patent license to make, have made,
      use, offer to sell, sell, import, and otherwise transfer the Work,
      where such license applies only to those patent claims licensable
      by such Contributor that are necessarily infringed by their
      Contribution(s) alone or by combination of their Contribution(s)
      with the Work to which such Contribution(s) was submitted. If You
      institute patent litigation against any entity (including a
      cross-claim or counterclaim in a lawsuit) alleging that the Work
      or a Contribution incorporated within the Work constitutes direct
      or contributory patent infringement, then any patent licenses
      granted to You under this License for that Work shall terminate
      as of the date such litigation is filed.

   4. Redistribution. You may reproduce and distribute copies of the
      Work or Derivative Works thereof in any medium, with or without
      modifications, and in Source or Object form, provided that You
      meet the following conditions:

      (a) You must give any other recipients of the Work or
          Derivative Works a copy of this License; and

      (b) You must cause any modified files to carry prominent notices
          stating that You changed the files; and

      (c) You must retain, in the Source form of any Derivative Works
          that You distribute, all copyright, patent, trademark, and
          attribution notices from the Source form of the Work,
          excluding those notices that do not pertain to any part of
          the Derivative Works; and

      (d) If the Work includes a "NOTICE" text file as part of its
          distribution, then any Derivative Works that You distribute must
          include a readable copy of the attribution notices contained
          within such NOTICE file, excluding those notices that do not
          pertain to any part of the Derivative Works, in at least one
          of the following places: within a NOTICE text file distributed
          as part of the Derivative Works; within the Source form or
          documentation, if provided along with the Derivative Works; or,
          within a display generated by the Derivative Works, if and
          wherever such third-party notices normally appear. The contents
          of the NOTICE file are for informational purposes only and
          do not modify the License. You may add Your own attribution
          notices within Derivative Works that You distribute, alongside
          or as an addendum to the NOTICE text from the Work, provided
          that such additional attribution notices cannot be construed
          as modifying the License.

      You may add Your own copyright statement to Your modifications and
      may provide additional or different license terms and conditions
      for use, reproduction, or distribution of Your modifications, or
      for any such Derivative Works as a whole, provided Your use,
      reproduction, and distribution of the Work otherwise complies with
      the conditions stated in this License.

   5. Submission of Contributions. Unless You explicitly state otherwise,
      any Contribution intentionally submitted for inclusion in the Work
      by You to the Licensor shall be under the terms and conditions of
      this License, without any additional terms or conditions.
      Notwithstanding the above, nothing herein shall supersede or modify
      the terms of any separate license agreement you may have executed
      with Licensor regarding such Contributions.

   6. Trademarks. This License does not grant permission to use the trade
      names, trademarks, service marks, or product names of the Licensor,
      except as required for reasonable and customary use in describing the
      origin of the Work and reproducing the content of the NOTICE file.

   7. Disclaimer of Warranty. Unless required by applicable law or
      agreed to in writing, Licensor provides the Work (and each
      Contributor provides its Contributions) on an "AS IS" BASIS,
      WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or
      implied, including, without limitation, any warranties or conditions
      of TITLE, NON-INFRINGEMENT, MERCHANTABILITY, or FITNESS FOR A
      PARTICULAR PURPOSE. You are solely responsible for determining the
      appropriateness of using or redistributing the Work and assume any
      risks associated with Your exercise of permissions under this License.

   8. Limitation of Liability. In no event and under no legal theory,
      whether in tort (including negligence), contract, or otherwise,
      unless required by applicable law (such as deliberate and grossly
      negligent acts) or agreed to in writing, shall any Contributor be
      liable to You for damages, including any direct, indirect, special,
      incidental, or consequential damages of any character arising as a
      result of this License or out of the use or inability to use the
      Work (including but not limited to damages for loss of goodwill,
      work stoppage, computer failure or malfunction, or any and all
      other commercial damages or losses), even if such Contributor
      has been advised of the possibility of such damages.

   9. Accepting Warranty or Additional Liability. While redistributing
      the Work or Derivative Works thereof, You may choose to offer,
      and charge a fee for, acceptance of support, warranty, indemnity,
      or other liability obligations and/or rights consistent with this
      License. However, in accepting such obligations, You may act only
      on Your own behalf and on Your sole responsibility, not on behalf
      of any other Contributor, and only if You agree to indemnify,
      defend, and hold each Contributor harmless for any liability
      incurred by, or claims asserted against, such Contributor by reason
      of your accepting any such warranty or additional liability.

   END OF TERMS AND CONDITIONS

   APPENDIX: How to apply the Apache License to your work.

      To apply the Apache License to your work, attach the following
      boilerplate notice, with the fields enclosed by brackets "[]"
      replaced with your own identifying information. (Don't include
      the brackets!)  The text should be enclosed in the appropriate
      comment syntax for the file format. We also recommend that a
      file or class name and description of purpose be included on the
      same "printed page" as the copyright notice for easier
      identification within third-party archives.

   Copyright 2021 EPAM Systems

   Licensed under the Apache License, Version 2.0 (the "License");
   you may not use this file except in compliance with the License.
   You may obtain a copy of the License at

       http://www.apache.org/licenses/LICENSE-2.0

   Unless required by applicable law or agreed to in writing, software
   distributed under the License is distributed on an "AS IS" BASIS,
   WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
   See the License for the specific language governing permissions and
   limitations under the License.


---

## 2. RDKit

- 项目：RDKit — Open-Source Cheminformatics Software
- 上游：https://github.com/rdkit/rdkit ／ https://www.rdkit.org/
- 版本：2026.9.1（PyPI `rdkit` wheel，Windows x64 / CPython 3.12）
- 许可证：BSD 3-Clause
- 版权：Copyright (c) 2006-2015, Rational Discovery LLC, Greg Landrum, and Julie Penzotti and others
- 本仓库内路径：`src/rdkit/`（预编译 wheel 解包内容，含 DLL 与 Python 绑定）

**修改状态**：未修改。仓库内保留了 wheel 的 `RECORD`，并逐文件校验了 950 个带
SHA-256 记录的条目，全部与 `RECORD` 一致（0 处不匹配、0 个缺失）。插件只通过
`bridge.py` 调用 RDKit 的公开 Python API，未改动任何 RDKit 文件。

仓库整理说明：`src/rdkit/bin/` 下由 pip 安装生成的 `f2py.exe` 与 `numpy-config.exe`
内嵌了打包机器的 Python 绝对路径，已从开源副本移除（二者不在 `RECORD` 清单中，
也不参与插件运行）。此外，所有 `__pycache__` 字节码缓存已清除。

### 2.1 BSD 3-Clause License（RDKit 全文）

BSD 3-Clause License

Copyright (c) 2006-2015, Rational Discovery LLC, Greg Landrum, and Julie Penzotti and others
All rights reserved.

Redistribution and use in source and binary forms, with or without
modification, are permitted provided that the following conditions are met:

1. Redistributions of source code must retain the above copyright notice, this
   list of conditions and the following disclaimer.

2. Redistributions in binary form must reproduce the above copyright notice,
   this list of conditions and the following disclaimer in the documentation
   and/or other materials provided with the distribution.

3. Neither the name of the copyright holder nor the names of its
   contributors may be used to endorse or promote products derived from
   this software without specific prior written permission.

THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS IS"
AND ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE
IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE ARE
DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT HOLDER OR CONTRIBUTORS BE LIABLE
FOR ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR CONSEQUENTIAL
DAMAGES (INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR
SERVICES; LOSS OF USE, DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER
CAUSED AND ON ANY THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY,
OR TORT (INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE
OF THIS SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.


### 2.2 rdkit-pypi 打包项目（wheel 外层）

`rdkit` wheel 由 https://github.com/kuelumbus/rdkit-pypi 构建，其打包代码以 MIT
发布；wheel 内的 `rdkit-2026.9.1.dist-info/LICENSE.md` 是该项目许可证，特此一并收录：

MIT License

Copyright (c) 2022 Christopher Kuenneth

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.


### 2.3 NumPy（RDKit 运行时依赖，BSD-3-Clause 全文）

Copyright (c) 2005-2026, NumPy Developers.
All rights reserved.

Redistribution and use in source and binary forms, with or without
modification, are permitted provided that the following conditions are
met:

    * Redistributions of source code must retain the above copyright
       notice, this list of conditions and the following disclaimer.

    * Redistributions in binary form must reproduce the above
       copyright notice, this list of conditions and the following
       disclaimer in the documentation and/or other materials provided
       with the distribution.

    * Neither the name of the NumPy Developers nor the names of any
       contributors may be used to endorse or promote products derived
       from this software without specific prior written permission.

THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS
"AS IS" AND ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT
LIMITED TO, THE IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR
A PARTICULAR PURPOSE ARE DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT
OWNER OR CONTRIBUTORS BE LIABLE FOR ANY DIRECT, INDIRECT, INCIDENTAL,
SPECIAL, EXEMPLARY, OR CONSEQUENTIAL DAMAGES (INCLUDING, BUT NOT
LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR SERVICES; LOSS OF USE,
DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER CAUSED AND ON ANY
THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY, OR TORT
(INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE
OF THIS SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.


### 2.4 Pillow（RDKit 运行时依赖，MIT-CMU / HPND 全文）

The Python Imaging Library (PIL) is

    Copyright 漏 1997-2011 by Secret Labs AB
    Copyright 漏 1995-2011 by Fredrik Lundh and contributors

Pillow is the friendly PIL fork. It is

    Copyright 漏 2010 by Jeffrey 'Alex' Clark and contributors

Like PIL, Pillow is licensed under the open source MIT-CMU License:

By obtaining, using, and/or copying this software and/or its associated
documentation, you agree that you have read, understood, and will comply
with the following terms and conditions:

Permission to use, copy, modify and distribute this software and its
documentation for any purpose and without fee is hereby granted,
provided that the above copyright notice appears in all copies, and that
both that copyright notice and this permission notice appear in supporting
documentation, and that the name of Secret Labs AB or the author not be
used in advertising or publicity pertaining to distribution of the software
without specific, written prior permission.

SECRET LABS AB AND THE AUTHOR DISCLAIMS ALL WARRANTIES WITH REGARD TO THIS
SOFTWARE, INCLUDING ALL IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS.
IN NO EVENT SHALL SECRET LABS AB OR THE AUTHOR BE LIABLE FOR ANY SPECIAL,
INDIRECT OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES WHATSOEVER RESULTING FROM
LOSS OF USE, DATA OR PROFITS, WHETHER IN AN ACTION OF CONTRACT, NEGLIGENCE
OR OTHER TORTIOUS ACTION, ARISING OUT OF OR IN CONNECTION WITH THE USE OR
PERFORMANCE OF THIS SOFTWARE.


---

## 3. 3Dmol.js

- 上游：https://github.com/3dmol/3Dmol.js
- 许可证：BSD-3-Clause
- 版权：Copyright (c) 2014, University of Pittsburgh and contributors
- 本仓库内路径：`src/assets/static/js/3Dmol-min.js`
- 修改状态：未修改（原文件随包引入；缺失的许可证文件已按上游补回为
  `src/assets/static/js/3Dmol-min.js.LICENSE.txt`）

3Dmol.js incorporates code from GLmol, Three.js, and jQuery and
is licensed under a BSD-3-Clause license.

* 3Dmol.js
	Copyright (c) 2014, University of Pittsburgh and contributors
	All rights reserved.

	Redistribution and use in source and binary forms, with or without 
	modification, are permitted provided that the following conditions are met:

	1. Redistributions of source code must retain the above copyright 
	notice, this list of conditions and the following disclaimer.

	2. Redistributions in binary form must reproduce the above copyright 
	notice, this list of conditions and the following disclaimer in the 
	documentation and/or other materials provided with the distribution.

	3. Neither the name of the copyright holder nor the names of its 
	contributors may be used to endorse or promote products derived from 
	this software without specific prior written permission.

	THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS 
	"AS IS" AND ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT 
	LIMITED TO, THE IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A 
	PARTICULAR PURPOSE ARE DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT
	HOLDER OR CONTRIBUTORS BE LIABLE FOR ANY DIRECT, INDIRECT, INCIDENTAL, 
	SPECIAL, EXEMPLARY, OR CONSEQUENTIAL DAMAGES (INCLUDING, BUT NOT LIMITED 
	TO, PROCUREMENT OF SUBSTITUTE GOODS OR SERVICES; LOSS OF USE, DATA, OR 
	PROFITS; OR BUSINESS INTERRUPTION) HOWEVER CAUSED AND ON ANY THEORY OF 
	LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY, OR TORT (INCLUDING 
	NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE OF THIS 
	SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.

* GLmol
 GLmol - Molecular Viewer on WebGL/Javascript (0.47)
  (C) Copyright 2011-2012, biochem_fan
      License: dual license of MIT or LGPL3

  Contributors:
    Robert Hanson for parseXYZ, deferred instantiation



* Three.js 
     https://github.com/mrdoob/three.js

     Copyright (c) 2010-2012 three.js Authors. All rights reserved.

     Permission is hereby granted, free of charge, to any person obtaining a copy
     of this software and associated documentation files (the "Software"), to deal
     in the Software without restriction, including without limitation the rights
     to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
     copies of the Software, and to permit persons to whom the Software is
     furnished to do so, subject to the following conditions:

     The above copyright notice and this permission notice shall be included in
     all copies or substantial portions of the Software.

     THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
     IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
     FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
     AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
     LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
     OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
     THE SOFTWARE.

* jQuery
     http://jquery.org/

     Copyright (c) 2011 John Resig

     Permission is hereby granted, free of charge, to any person obtaining
     a copy of this software and associated documentation files (the
     "Software"), to deal in the Software without restriction, including
     without limitation the rights to use, copy, modify, merge, publish,
     distribute, sublicense, and/or sell copies of the Software, and to
     permit persons to whom the Software is furnished to do so, subject to
     the following conditions:

     The above copyright notice and this permission notice shall be
     included in all copies or substantial portions of the Software.

     THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND,
     EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF
     MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND
     NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE
     LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION
     OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION
     WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.



---

## 4. jQuery 3.7.1

- 上游：https://jquery.com/
- 许可证：MIT
- 版权：Copyright OpenJS Foundation and other contributors, https://openjsf.org/
- 本仓库内路径：`src/assets/static/js/jquery.min.js`
- 修改状态：未修改（3Dmol.js 的渲染依赖）

Copyright OpenJS Foundation and other contributors, https://openjsf.org/

Permission is hereby granted, free of charge, to any person obtaining
a copy of this software and associated documentation files (the
"Software"), to deal in the Software without restriction, including
without limitation the rights to use, copy, modify, merge, publish,
distribute, sublicense, and/or sell copies of the Software, and to
permit persons to whom the Software is furnished to do so, subject to
the following conditions:

The above copyright notice and this permission notice shall be
included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND,
EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF
MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND
NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE
LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION
OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION
WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.


---

## 5. Microsoft Edge WebView2

- 组件：Microsoft.Web.WebView2.Core / .WinForms 托管程序集与 WebView2Loader
- 版本：1.0.4314.35
- 版权：Copyright (c) Microsoft Corporation
- 本仓库内路径：`src/wv2/`
- 许可证：Microsoft 软件许可条款（WebView2 SDK 再分发许可）
  https://learn.microsoft.com/microsoft-edge/webview2/ 与
  https://www.nuget.org/packages/Microsoft.Web.WebView2
- 修改状态：未修改，按 Microsoft 允许的方式随应用再分发。

WebView2 Evergreen Runtime 本身不随本仓库分发，由终端用户的 Windows 系统提供。

---

## 6. Ketcher 构建内含的其他依赖

Ketcher 的构建产物内嵌了若干前端库。它们的许可证声明由构建过程提取到：

- `src/assets/static/js/main.8843afcd.js.LICENSE.txt`
  （Lodash — MIT；React / React DOM / React Is / Scheduler — MIT；
  crc32.js — Apache-2.0）
- `src/assets/static/js/127.79e62b30.chunk.js.LICENSE.txt`
  （Miew 0.11.1 — MIT，Copyright (c) 2015-2025 EPAM Systems；
  Three.js — MIT，Copyright 2010-2023 Three.js Authors）

这些声明文件随构建产物一并保留，未做删改。

---

## 7. 再分发注意事项

1. 再分发本仓库或其构建产物时，请保留 `LICENSE`、本文件以及
   `src/assets/static/js/*.LICENSE.txt`。
2. 本仓库对 Ketcher 源码的修改（多语言构建标志及 §1 所列构建修复）已在 §1
   「修改声明」与 `docs/COMPLIANCE.md` 中显著说明，满足 Apache-2.0 第 4(b) 条。
   若你在此基础上继续修改，请沿用同样的声明方式。
3. 若替换 RDKit 版本，请重新生成并保存 `RECORD` 校验结果。
4. “Ketcher”“RDKit” 等名称是其各自权利人的商标；本项目的名称与描述仅用于
   说明兼容性与来源，不构成商标授权。
