# YanPlugin-collab-board · 协作总控

面向 **Yan Agent** 的原生插件包，携带「协作总控」运行时 UI 扩展：把子代理与嵌套会话放在同一套实时流程图里，查看分工、状态、进度和耗时，并支持拖拽调序与推理档位切换。

- 插件 ID：`YanPlugin-collab-board`
- UI 扩展 ID：`collab-board`
- 版本：`1.0.0`
- 格式：Yan 原生插件 `schemaVersion 1`（`yan-plugin.json`）
- 作者：`zy-Fan-1` · License: MIT

> **为什么插件里还需要一个安装技能？**  
> Yan 原生插件 `schemaVersion 1` 的清单只支持 `instructions.md`、`skills`、`resources`、`mcpServers` 等字段，**没有直接挂载 UI 扩展的字段**。因此本仓库按官方格式把 UI 扩展文件放入 `resources/ui-extension/`，并附带技能 `skills/collab-board-panel/SKILL.md`：启用插件后让 Yan「安装/启动协作总控面板」，它会将三个扩展文件复制到 `YanData/ui-extensions/collab-board/` 并通过 `launch_ui_extension` 打开面板。插件包本身不修改 `app.asar`、不写入 `YanData/plugins`，也不依赖 MCP 或外部命令。

## 界面预览

| 子代理视图 | 嵌套会话视图 |
| :---: | :---: |
| <img src="https://raw.githubusercontent.com/zy-Fan-1/YanPlugin-collab-board/main/docs/screenshots/subagent-view.png" alt="子代理视图：实时流程图与分工详情" width="480"> | <img src="https://raw.githubusercontent.com/zy-Fan-1/YanPlugin-collab-board/main/docs/screenshots/nested-sessions-view.png" alt="嵌套会话视图：拖拽调序与子会话详情" width="480"> |
| 实时流程图、进度环与分工详情 | 拖拽调序、序号重排与子会话详情 |

> 截图为面板内置的「示例预览」数据，非真实任务记录。

## 功能

### 实时流程图
- **子代理**：主代理节点通过动态分叉线连接各子代理；显示状态、步骤数、耗时与进度环。
- **嵌套会话**：主会话节点连接最多 4 个子会话框；区分进行中、待你确认、已完成、排队/准备、需处理等状态，连线带流动/等待/完成配色。

### 协作与详情
- 点击流程图节点可高亮并自动展开、滚动到下方对应的详情卡片。
- 详情包含任务说明、计划步骤、验收条件、交付结果、模型/档位、错误或中断原因。
- 嵌套子会话支持「打开子会话」，复用 Yan 内置的右侧子会话入口。
- 没有实时数据时可点「用示例预览」查看完整效果，示例数据有明确标识并可随时退出。

### 拖拽排序与序号
- 嵌套会话的每个流程框右侧带六点拖拽手柄，可上下拖动排序。
- 拖动时其余框自动平移让位；松手后拖拽框弹性吸附到目标槽位并高亮提示。
- 圆形序号与卡片序号**始终等于当前显示位置（1–4）**，拖拽后自动重排。
- 排序结果按父会话分别保存在本地 `localStorage`，刷新或重开面板仍保持。
- **仅调整面板显示顺序**，不改变后端嵌套会话的创建与执行顺序；标题文本自带的 `01/02` 前缀不会被改写。

### 推理档位
- 面板顶部提供 `轻度 low / 中 medium / 高 high / 极高 xhigh / 最高 max`。
- 作用域可切换：
  - **全局默认**：写入 `api.reasoningSpeed` / `api.thinking`，影响未单独设档位的新会话与子代理。
  - **当前会话**：写入当前会话的 `reasoningMode`，子代理跟随；存在独立档位时按钮旁显示琥珀色圆点。
- 保存中按钮禁用，底部提示成功或失败原因；外部（如内置模型选择器）改动档位时面板会自动同步显示。

### 中文显示名
- 子代理原标题含中文则保留；英文、下划线或代码式名称按任务关键词归一为简洁中文（如「前端页面检查」「文件目录梳理」）。
- 英文角色标识映射为中文短语（如 `explorer → 排查`、`researcher → 调研`），无法映射的技术名称会被隐藏，不再暴露原始英文标识。

## 安装

### 方式 A：作为 Yan 插件安装（可用时）

1. 在 Yan 的插件/GitHub 仓库安装入口使用：

   ```text
   zy-Fan-1/YanPlugin-collab-board
   ```

   仓库名与 `yan-plugin.json` 中的 `id` 一致，这是 GitHub 安装路径的要求。

2. 启用「协作总控」插件。
3. 对 Yan 说：**“安装并打开协作总控面板”**（或“启用协作总控”）。Yan 会读取插件技能 `collab-board-panel`，把 `resources/ui-extension/` 下的三个文件复制到当前 `YanData/ui-extensions/collab-board/`，然后调用 `launch_ui_extension` 打开面板。
4. 之后工具栏会出现「协作总控」入口。

### 方式 B：手动安装 UI 扩展

无需插件安装器，直接把三个文件复制到 Yan 的 `ui-extensions` 目录即可：

```powershell
# 以标准 Windows 数据目录为例；自定义数据目录请改成你的 YanData 路径
$dest = Join-Path $env:APPDATA "yan-agent\YanData\ui-extensions\collab-board"
New-Item -ItemType Directory -Force $dest | Out-Null
Copy-Item ".\resources\ui-extension\*" $dest -Force
```

```bash
# Git Bash / macOS / Linux 自定义 YanData 目录示例
YANDATA="/path/to/YanData"
mkdir -p "$YANDATA/ui-extensions/collab-board"
cp resources/ui-extension/* "$YANDATA/ui-extensions/collab-board/"
```

重新打开或重启 Yan 后，在工具栏点击「协作总控」；若你使用支持 `yan_session` 的 Yan Agent，也可以调用 `launch_ui_extension`（`id: "collab-board"`）热加载。

## 目录结构

```text
YanPlugin-collab-board/
├─ yan-plugin.json                 # Yan 原生插件 schemaVersion 1 清单
├─ instructions.md                 # 插件说明（启用插件后加载）
├─ README.md
├─ LICENSE
├─ docs/
│  └─ screenshots/
│     ├─ subagent-view.png         # 子代理视图预览（示例数据）
│     └─ nested-sessions-view.png  # 嵌套会话视图预览（示例数据）
├─ skills/
│  └─ collab-board-panel/
│     └─ SKILL.md                  # 安装/更新/启动面板的执行技能
└─ resources/
   └─ ui-extension/
      ├─ extension.json            # Yan UI 扩展 manifest（id: collab-board）
      ├─ index.js                  # 面板逻辑（约 94 KB，无第三方依赖）
      └─ index.css                 # 面板样式（约 33 KB）
```

## 兼容性与限制

- 需要支持运行时 UI 扩展目录（`YanData/ui-extensions/<id>/extension.json + index.js + index.css`）的 Yan Agent 桌面版本。
- 面板数据来源均为当前 Yan 渲染器已公开的状态/Session API（子代理运行记录、`nestedState`、当前任务配置）；不修改安装包与后端状态。
- 工作流规划视图未包含在这一版（当前只做子代理与嵌套会话）。
- 嵌套会话顺序为本地显示层排序，不会重排后端 `nested-sessions` 记录；标题前缀数字不改写。
- 推理档位切换与子代理命名规则均以本仓库对应的 Yan 版本行为为准；升级 Yan 后若内部接口字段调整，可能需要同步更新扩展代码。

## License

[MIT](./LICENSE)
