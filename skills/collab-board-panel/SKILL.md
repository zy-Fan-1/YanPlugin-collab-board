---
name: collab-board-panel
description: Install, update, or open the bundled 协作总控 (Collab Board) runtime UI extension for Yan Agent. Use when the user asks to enable, install, update, or launch this plugin's panel.
---

# 协作总控面板（Collab Board）

本技能把当前插件携带的原生 Yan 运行时 UI 扩展安装到 `YanData/ui-extensions/collab-board`，然后重新加载面板。

## 插件内文件

相对于本 `SKILL.md` 所在目录：

- `../../resources/ui-extension/extension.json`
- `../../resources/ui-extension/index.js`
- `../../resources/ui-extension/index.css`

插件包目录安装后为只读，不要直接修改插件包或 `YanData/plugins`。

## 操作步骤

1. **定位当前 Yan 的 YanData 目录。**
   - 标准 Windows 安装通常在 `%APPDATA%\yan-agent\YanData`。
   - 如果运行实例使用自定义数据目录，以当前运行中的 Yan 所用的 `YanData` 为准（包含 `config.json`、`ui-extensions/`、`plugins/` 的那个目录）。
   - 该目录下应有 `ui-extensions`；不确定时先向用户确认路径，不要盲目写入其它目录。
2. **复制三个扩展文件到 `<YanData>/ui-extensions/collab-board/`**（目录不存在就创建）：
   - `extension.json`
   - `index.js`
   - `index.css`
   文件名保持不变；已有同名文件时只覆盖这三个文件，不要删除或修改其它扩展。
3. **重新加载并打开面板。**
   - 连接 `yan_session`，调用 `launch_ui_extension`，参数 `id: "collab-board"`。
   - 如果当前没有该工具，请用户重启/重新打开 Yan 后在工具栏点击「协作总控」，或让用户手动打开一次。
4. **检查结果。**
   - 面板应显示「协作总控」以及「子代理 / 嵌套会话」两个标签和推理档位条；空白、报错或资源未加载时如实报告，并检查复制路径与文件名。
   - 若只是更新文件，重复第 2 步覆盖后再执行第 3 步即可热重载。
5. **告知用户。**
   - 面板打开后，工具栏会多出「协作总控」。无数据时可点「用示例预览」；点击嵌套会话中的子会话框可查看详情，拖拽可调整面板显示顺序。

## 注意

- 本扩展只读取当前会话的公开运行数据；不改动 `app.asar`、`config.json`、会话记录或后端执行顺序。
- 拖拽排序仅保存在面板本地显示层，用于排列框与卡片的展示顺序，序号按当前显示位置自动重排。
- 推理档位选择器的「全局默认」会写入 `api.reasoningSpeed` / `api.thinking`；「当前会话」会写入当前会话的 `reasoningMode`。修改前确认是用户要求的范围。
- 远端 GitHub 仓库本身遵循 Yan 原生插件 `schemaVersion 1`；UI 扩展文件通过本技能复制启用，这是该版本插件格式下的合规路径。
