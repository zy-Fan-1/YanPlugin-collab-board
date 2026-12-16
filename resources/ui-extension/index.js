(function () {
  'use strict';

  /*
   * 协作总控（collab-board）— Yan 运行时 UI 扩展。
   * 只读总览当前任务的「子代理」与「嵌套会话」：
   *   - 子代理：读取当前会话最新一轮的 agentRun.subagents（实时 runCtx 优先）
   *   - 嵌套会话：通过 window.yan.nestedState 读取组与子会话状态
   * 本扩展不修改任何内置面板与安装包；点击「打开子会话」复用内置
   * window.YanNestedPanels.open 入口。
   */

  var EXT_ID = 'collab-board';
  var YAN = (typeof window !== 'undefined' && window.yan) || {};
  var MAX_CHILDREN = 4;
  var POLL_MS = 500;
  var NESTED_LIVE_MS = 1500;
  var NESTED_IDLE_MS = 4000;
  var CHILD_META_TTL_MS = 8000;

  var REASON_LEVELS = ['low', 'medium', 'high', 'xhigh', 'max'];
  var REASON_LABELS = { low: '轻度', medium: '中', high: '高', xhigh: '极高', max: '最高' };
  var REASON_LEGACY = { fast: 'low', balanced: 'medium', smart: 'high' };

  var JOB_LABELS = {
    draft: '待你确认',
    preparing: '准备中',
    queued: '排队中',
    running: '进行中',
    done: '已完成',
    completed: '已完成',
    failed: '需处理',
    error: '需处理',
    interrupted: '已中断',
    cancelled: '已取消',
    busy: '稍后重试'
  };

  var TOOL_LABELS = {
    bash: '终端命令',
    read: '读取文件',
    write: '写入文件',
    edit: '编辑文件',
    multiedit: '编辑文件',
    apply_patch: '应用补丁',
    glob: '查找文件',
    grep: '搜索内容',
    webfetch: '抓取网页',
    websearch: '联网搜索',
    todo: '任务清单',
    todowrite: '更新任务清单',
    question: '提问',
    task: '子任务',
    skill: '读取技能',
    list: '查看目录'
  };

  var ROLE_LABELS = {
    explorer: '排查',
    explore: '排查',
    reviewer: '审阅',
    review: '审阅',
    researcher: '调研',
    research: '调研',
    tester: '测试',
    test: '测试',
    builder: '实现',
    build: '实现',
    coder: '编码',
    planner: '规划'
  };

  var ICONS = {
    hub: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="5" cy="12" r="2"/><circle cx="19" cy="6" r="2"/><circle cx="19" cy="18" r="2"/><path d="M7 12h3.5M10.5 12V6h6.5M10.5 12v6h6.5"/></svg>',
    branch: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="5" cy="12" r="2"/><circle cx="19" cy="6" r="2"/><circle cx="19" cy="18" r="2"/><path d="M7 12h3.5M10.5 12V6h6.5M10.5 12v6h6.5"/></svg>',
    nested: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="11" height="8" rx="2"/><rect x="10" y="11" width="11" height="9" rx="2"/></svg>',
    chev: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>',
    open: '<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>',
    play: '<svg viewBox="0 0 24 24" width="12" height="12" fill="currentColor" aria-hidden="true"><path d="M8 5.5v13a1 1 0 0 0 1.54.84l10-6.5a1 1 0 0 0 0-1.68l-10-6.5A1 1 0 0 0 8 5.5Z"/></svg>'
  };

  var ART_AGENTS = [
    '<div class="cb-empty-art" aria-hidden="true">',
    '<svg viewBox="0 0 200 112" fill="none" xmlns="http://www.w3.org/2000/svg">',
    '<rect x="10" y="42" width="52" height="28" rx="8" fill="var(--cb-accent-soft)" stroke="var(--cb-accent)" stroke-opacity="0.38"/>',
    '<circle cx="26" cy="56" r="5.5" fill="var(--cb-accent)" opacity="0.85"/>',
    '<rect x="36" y="53" width="18" height="5" rx="2.5" fill="currentColor" opacity="0.35"/>',
    '<path d="M62 56 H92 M92 56 V24 H118 M92 56 V56 H118 M92 56 V88 H118" stroke="currentColor" stroke-opacity="0.3" stroke-width="1.5" stroke-linecap="round"/>',
    '<rect x="118" y="10" width="68" height="28" rx="8" fill="var(--cb-raised)" stroke="currentColor" stroke-opacity="0.22"/>',
    '<circle cx="132" cy="24" r="3.5" fill="var(--cb-success)"/>',
    '<rect x="141" y="21" width="30" height="5" rx="2.5" fill="currentColor" opacity="0.28"/>',
    '<rect x="118" y="42" width="68" height="28" rx="8" fill="var(--cb-raised)" stroke="currentColor" stroke-opacity="0.22"/>',
    '<circle cx="132" cy="56" r="3.5" fill="var(--cb-accent)"/>',
    '<rect x="141" y="53" width="24" height="5" rx="2.5" fill="currentColor" opacity="0.28"/>',
    '<rect x="118" y="74" width="68" height="28" rx="8" fill="var(--cb-raised)" stroke="currentColor" stroke-opacity="0.22"/>',
    '<circle cx="132" cy="88" r="3.5" fill="var(--cb-warning)"/>',
    '<rect x="141" y="85" width="34" height="5" rx="2.5" fill="currentColor" opacity="0.28"/>',
    '</svg>',
    '</div>'
  ].join('');

  var ART_NESTED = [
    '<div class="cb-empty-art" aria-hidden="true">',
    '<svg viewBox="0 0 200 112" fill="none" xmlns="http://www.w3.org/2000/svg">',
    '<rect x="68" y="6" width="64" height="26" rx="8" fill="var(--cb-accent-soft)" stroke="var(--cb-accent)" stroke-opacity="0.38"/>',
    '<circle cx="83" cy="19" r="3.5" fill="var(--cb-accent)"/>',
    '<rect x="92" y="16" width="28" height="5" rx="2.5" fill="currentColor" opacity="0.3"/>',
    '<path d="M100 32 V43 M46 43 H154 M46 43 V54 M100 43 V54 M154 43 V54" stroke="currentColor" stroke-opacity="0.3" stroke-width="1.5" stroke-linecap="round"/>',
    '<rect x="14" y="54" width="78" height="22" rx="7" fill="var(--cb-raised)" stroke="currentColor" stroke-opacity="0.22"/>',
    '<circle cx="26" cy="65" r="3" fill="var(--cb-success)"/>',
    '<rect x="35" y="62.5" width="38" height="5" rx="2.5" fill="currentColor" opacity="0.26"/>',
    '<rect x="108" y="54" width="78" height="22" rx="7" fill="var(--cb-raised)" stroke="currentColor" stroke-opacity="0.22"/>',
    '<circle cx="120" cy="65" r="3" fill="var(--cb-accent)"/>',
    '<rect x="129" y="62.5" width="30" height="5" rx="2.5" fill="currentColor" opacity="0.26"/>',
    '<rect x="14" y="82" width="78" height="22" rx="7" fill="var(--cb-raised)" stroke="currentColor" stroke-opacity="0.22"/>',
    '<circle cx="26" cy="93" r="3" fill="var(--cb-warning)"/>',
    '<rect x="35" y="90.5" width="44" height="5" rx="2.5" fill="currentColor" opacity="0.26"/>',
    '<rect x="108" y="82" width="78" height="22" rx="7" fill="var(--cb-raised)" stroke="currentColor" stroke-opacity="0.22"/>',
    '<circle cx="120" cy="93" r="3" fill="var(--cb-dim)"/>',
    '<rect x="129" y="90.5" width="36" height="5" rx="2.5" fill="currentColor" opacity="0.26"/>',
    '</svg>',
    '</div>'
  ].join('');

  // ────────────────────────────── 纯工具函数 ──────────────────────────────
  function esc(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (ch) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch];
    });
  }

  function clip(value, max) {
    var s = String(value == null ? '' : value).replace(/\s+/g, ' ').trim();
    if (max && s.length > max) s = s.slice(0, Math.max(0, max - 1)).replace(/[，、；：,;:\s]+$/, '') + '…';
    return s;
  }

  function cleanInline(value, max) {
    var s = String(value == null ? '' : value);
    s = s.replace(/```[\s\S]*?```/g, function (block) {
      return ' ' + block.replace(/^```[\w-]*\s*/, '').replace(/```$/, '').replace(/\n/g, ' ') + ' ';
    });
    s = s.replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1 ').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1');
    s = s.replace(/^\s*(?:#{1,6}|[-*>])\s+/gm, ' ');
    s = s.replace(/[`*_]/g, '').replace(/\s+/g, ' ').trim();
    if (max && s.length > max) s = s.slice(0, Math.max(0, max - 1)).replace(/[，、；：,;:\s]+$/, '') + '…';
    return s;
  }

  function pad2(n) {
    return (n < 10 ? '0' : '') + n;
  }

  function fmtElapsed(ms) {
    var total = Math.max(0, Math.floor(Number(ms) / 1000) || 0);
    var s = total % 60;
    var m = Math.floor(total / 60) % 60;
    var h = Math.floor(total / 3600);
    if (h > 0) return h + ':' + pad2(m) + ':' + pad2(s);
    return pad2(m) + ':' + pad2(s);
  }

  function fmtClock(ts) {
    var n = Number(ts) || 0;
    if (!n) return '';
    var d = new Date(n);
    return pad2(d.getHours()) + ':' + pad2(d.getMinutes());
  }

  function toolLabel(name) {
    var key = String(name || '').trim().toLowerCase();
    return TOOL_LABELS[key] || String(name || '工具');
  }

  function toolHint(args) {
    if (!args) return '';
    if (typeof args === 'string') return cleanInline(args, 46);
    if (typeof args !== 'object') return '';
    var keys = ['description', 'filePath', 'file_path', 'path', 'pattern', 'query', 'url', 'command', 'cmd'];
    for (var i = 0; i < keys.length; i++) {
      var value = args[keys[i]];
      if (typeof value === 'string' && value.trim()) return cleanInline(value, 46);
    }
    if (Array.isArray(args.files) && args.files.length) return cleanInline(args.files[0], 46);
    return '';
  }

  function extractPlan(plan) {
    var result = { steps: [], acceptance: '' };
    if (!plan) return result;
    if (Array.isArray(plan)) {
      result.steps = plan.map(function (item) {
        if (typeof item === 'string') return cleanInline(item, 110);
        if (item && typeof item === 'object') return cleanInline(item.title || item.label || item.text || item.description || '', 110);
        return '';
      }).filter(Boolean).slice(0, 8);
      return result;
    }
    if (typeof plan === 'object') {
      var list = Array.isArray(plan.steps) ? plan.steps : (Array.isArray(plan.tasks) ? plan.tasks : null);
      if (list) result.steps = extractPlan(list).steps;
      if (plan.acceptance) result.acceptance = cleanInline(plan.acceptance, 200);
      else if (plan.acceptanceCriteria) result.acceptance = cleanInline(plan.acceptanceCriteria, 200);
    }
    return result;
  }

  function toneForKey(key) {
    if (key === 'running') return 'running';
    if (key === 'done') return 'done';
    if (key === 'waiting' || key === 'warning') return 'warning';
    if (key === 'error') return 'error';
    return 'neutral';
  }

  function toneForJobStatus(status) {
    var st = String(status || '').toLowerCase();
    if (st === 'done' || st === 'completed') return 'done';
    if (st === 'running') return 'running';
    if (st === 'draft') return 'warning';
    if (st === 'failed' || st === 'error') return 'error';
    if (st === 'interrupted') return 'warning';
    return 'neutral';
  }

  function normalizeReasonLevel(value) {
    var key = String(value || '').trim().toLowerCase();
    if (REASON_LEGACY[key]) return REASON_LEGACY[key];
    return REASON_LEVELS.indexOf(key) >= 0 ? key : '';
  }

  function getRendererState() {
    try {
      if (typeof state !== 'undefined' && state && Array.isArray(state.sessions)) return state;
    } catch (err) { /* 不在渲染器页面环境时走公共 API 回退 */ }
    return null;
  }

  function rendererRunCtx(id) {
    try {
      if (typeof getRunCtx === 'function') return getRunCtx(id);
    } catch (err) { /* ignore */ }
    try {
      var app = getRendererState();
      var entry = app && app.activeRuns && app.activeRuns.get ? app.activeRuns.get(id) : null;
      return entry && entry.runCtx ? entry.runCtx : null;
    } catch (err) {
      return null;
    }
  }

  function domSessionId() {
    var item = document.querySelector('#sessionList .session-item.active');
    return item && item.dataset ? String(item.dataset.id || '') : '';
  }

  function internalAgents(ctx) {
    var app = ctx.app;
    if (!app || !ctx.id) return null;
    var session = app.currentSession && String(app.currentSession.id) === ctx.id ? app.currentSession : null;
    if (!session && Array.isArray(app.sessions)) {
      for (var s = 0; s < app.sessions.length; s++) {
        if (String(app.sessions[s].id) === ctx.id) { session = app.sessions[s]; break; }
      }
    }
    var run = null;
    var runCtx = rendererRunCtx(ctx.id);
    if (runCtx && runCtx.activeAgentRun && Array.isArray(runCtx.activeAgentRun.subagents) && runCtx.activeAgentRun.subagents.length) {
      run = runCtx.activeAgentRun;
    }
    if (!run && session && Array.isArray(session.messages)) {
      for (var i = session.messages.length - 1; i >= 0; i--) {
        var ar = session.messages[i] && session.messages[i].agentRun;
        if (ar && Array.isArray(ar.subagents) && ar.subagents.length) { run = ar; break; }
      }
    }
    if (!run) return { records: [], runId: '' };
    return { records: Array.isArray(run.subagents) ? run.subagents.slice() : [], runId: String(run.runId || '') };
  }

  // ────────────────────────────── 子代理数据规整 ──────────────────────────────
  function latestAgentActivity(record, statusKey, statusLabel) {
    var timeline = Array.isArray(record.timeline) ? record.timeline : [];
    if (statusKey === 'done') {
      var result = cleanInline(record.result || lastTimelineText(timeline) || '本轮子代理已完成交付', 168);
      return { label: '已交付', text: result || '已完成' };
    }
    if (statusKey === 'error') {
      return { label: '失败', text: cleanInline(record.error || lastTimelineText(timeline) || '执行失败，展开详情查看记录', 150) };
    }
    if (statusKey === 'warning') {
      return { label: statusLabel || '已中止', text: cleanInline(record.error || lastTimelineText(timeline) || '任务提前停止，展开详情查看记录', 150) };
    }
    for (var i = timeline.length - 1; i >= 0; i--) {
      var item = timeline[i];
      if (!item || typeof item !== 'object') continue;
      if (item.type === 'tool_result') {
        var suffix = item.ok === false ? '（异常）' : '';
        return { label: '最近完成', text: toolLabel(item.name) + suffix };
      }
      if (item.type === 'tool_call') {
        var hint = toolHint(item.args);
        return { label: '正在调用', text: toolLabel(item.name) + (hint ? ' · ' + hint : '') };
      }
      if (item.type === 'text') {
        var text = cleanInline(item.content, 140);
        if (text) return { label: '正在输出', text: text };
      }
      if (item.type === 'thinking') {
        var thought = cleanInline(item.content, 112);
        if (thought) return { label: '正在思考', text: thought };
      }
      if (item.type === 'progress' || item.type === 'subagent_status') {
        var progress = cleanInline(item.content || item.summary || '', 120);
        if (progress) return { label: '进度', text: progress };
      }
    }
    return { label: '正在处理', text: '等待子代理下一步输出…' };
  }

  function lastTimelineText(timeline) {
    for (var i = timeline.length - 1; i >= 0; i--) {
      var item = timeline[i];
      if (item && item.type === 'text') {
        var text = cleanInline(item.content, 200);
        if (text) return text;
      }
    }
    return '';
  }

  function hasCjk(value) {
    return /[\u3400-\u9fff]/.test(String(value || ''));
  }

  // 子代理显示名默认使用简洁中文：原名含中文则保留；否则按任务关键词归一，
  // 避免把英文/下划线/代码式命名直接暴露在流程图和卡片上。
  function deriveChineseAgentName(record, index) {
    var text = [record.role, record.title, record.name, record.agentType, record.description, record.prompt]
      .filter(Boolean).join(' ');
    var rules = [
      { re: /登录|login/i, name: '登录流程排查' },
      { re: /测试|用例|\btest/i, name: '测试缺口梳理' },
      { re: /前端|页面|界面|样式|\bhtml\b|\bcss\b|\bui\b|\breact\b|\bvue\b/i, name: '前端页面检查' },
      { re: /后端|接口|服务端|\bapi\b|数据库|\bsql\b|\bserver\b/i, name: '后端逻辑排查' },
      { re: /会话|session/i, name: '会话逻辑排查' },
      { re: /文档|\breadme\b|笔记|使用说明/i, name: '文档整理' },
      { re: /表格|\bexcel\b|\bxlsx\b|数据|统计|报表/i, name: '数据整理' },
      { re: /调研|检索|搜索|资料|参考/i, name: '资料调研' },
      { re: /审阅|审查|评审|\breview\b/i, name: '代码审阅' },
      { re: /修复|实现|开发|编码|重构|代码/i, name: '代码实现' },
      { re: /目录|文件夹|\bdirectory\b|\bfolder\b/i, name: '文件目录梳理' },
      { re: /读取|检查|查看|文件|\bfile\b|\blist\b/i, name: '文件内容检查' }
    ];
    for (var i = 0; i < rules.length; i++) {
      if (rules[i].re.test(text)) return rules[i].name;
    }
    return '子代理 ' + (index + 1);
  }

  function normalizeRoleText(role, title) {
    var value = cleanInline(role || '', 22);
    if (!value) return '';
    if (value.toLowerCase() === String(title || '').toLowerCase()) return '';
    if (hasCjk(value)) return value;
    return ROLE_LABELS[value.toLowerCase()] || '';
  }

  function normalizeAgentRecord(record, index) {
    var rawStatus = String(record && record.status || 'running').toLowerCase();
    var statusKey = 'running';
    var statusLabel = '进行中';
    if (rawStatus === 'completed' || rawStatus === 'done' || rawStatus === 'success') {
      statusKey = 'done'; statusLabel = '已完成';
    } else if (rawStatus === 'error' || rawStatus === 'failed') {
      statusKey = 'error'; statusLabel = '失败';
    } else if (rawStatus === 'interrupted') {
      statusKey = 'warning'; statusLabel = '已中止';
    } else if (rawStatus === 'incomplete') {
      statusKey = 'warning'; statusLabel = '未确认完成';
    }
    var now = Date.now();
    var timeline = Array.isArray(record.timeline) ? record.timeline : [];
    var startedAt = Number(record.startedAt || record.executionStartedAt || record.responseStartedAt) || now;
    var completedAt = statusKey === 'running' ? 0 : (Number(record.completedAt) || startedAt);
    var rawTitle = cleanInline(record.title || record.name || record.agentType || '', 46);
    var roleTitle = cleanInline(record.role || '', 22);
    var title = rawTitle && hasCjk(rawTitle)
      ? rawTitle
      : (roleTitle && hasCjk(roleTitle) && roleTitle.length <= 18 ? roleTitle : deriveChineseAgentName(record, index));
    var role = normalizeRoleText(record.role, title);
    var prompt = String(record.prompt || '').trim();
    var brief = cleanInline(record.description || prompt || title, 108);
    var plan = extractPlan(record.plan);
    var latest = latestAgentActivity(record, statusKey, statusLabel);
    var stepCount = timeline.length;
    var toolCount = 0;
    for (var i = 0; i < timeline.length; i++) {
      if (timeline[i] && timeline[i].type === 'tool_call') toolCount++;
    }
    return {
      id: String(record.id || record.callId || record.agentID || ('agent-' + index)),
      idx: index,
      title: title,
      role: role,
      statusKey: statusKey,
      statusLabel: statusLabel,
      tone: toneForKey(statusKey),
      startedAt: startedAt,
      completedAt: completedAt,
      brief: brief,
      prompt: prompt,
      planSteps: plan.steps,
      acceptance: plan.acceptance,
      modelLabel: cleanInline(record.modelName || record.modelId || '', 30),
      effortLabel: cleanInline(record.reasoningMode || '', 12),
      latestLabel: latest.label,
      latestText: latest.text,
      stepCount: stepCount,
      toolCount: toolCount,
      resultText: String(record.result || '').trim(),
      errorText: String(record.error || '').trim()
    };
  }

  function buildAgents(records) {
    var out = [];
    var seen = {};
    if (!Array.isArray(records)) return out;
    for (var i = 0; i < records.length; i++) {
      var record = records[i];
      if (!record) continue;
      var id = String(record.id || record.callId || record.agentID || ('agent-' + i));
      if (seen[id]) continue;
      seen[id] = true;
      out.push(normalizeAgentRecord(record, out.length));
    }
    return out;
  }

  // ────────────────────────────── 嵌套会话数据规整 ──────────────────────────────
  function buildNestedVM(group, childMeta, demo) {
    if (!group || !Array.isArray(group.children)) return null;
    var openAvailable = !!(window.YanNestedPanels && typeof window.YanNestedPanels.open === 'function');
    var parentId = String(group.parentId || group.id || '');
    var now = Date.now();
    var children = group.children.slice(0, MAX_CHILDREN).map(function (child, idx) {
      var jobsAll = Array.isArray(child.jobs) ? child.jobs.slice().sort(function (a, b) {
        return (Number(a.createdAt) || 0) - (Number(b.createdAt) || 0);
      }) : [];
      var rounds = jobsAll.filter(function (job) { return job && job.kind !== 'wake'; });
      if (!rounds.length) rounds = jobsAll.slice();
      var latest = rounds[rounds.length - 1] || null;
      var latestStatus = latest ? String(latest.status || '').toLowerCase() : '';
      var live = child.live || null;
      var flag = live && live.permission ? 'permission' : (live && live.question ? 'question' : '');

      var key = 'idle';
      var label = '待分配';
      if (latest) {
        if (latestStatus === 'draft') { key = 'waiting'; label = '待你确认'; }
        else if (latestStatus === 'preparing') { key = 'preparing'; label = '准备中'; }
        else if (latestStatus === 'queued') { key = 'queued'; label = '排队中'; }
        else if (latestStatus === 'running') { key = 'running'; label = '进行中'; }
        else if (latestStatus === 'done' || latestStatus === 'completed') { key = 'done'; label = '已完成'; }
        else if (latestStatus === 'failed' || latestStatus === 'error') { key = 'error'; label = '需处理'; }
        else if (latestStatus === 'interrupted') { key = 'warning'; label = '已中断'; }
        else if (latestStatus === 'cancelled') { key = 'muted'; label = '已取消'; }
        else { key = 'running'; label = latestStatus || '进行中'; }
      } else if (child.status === 'preparing') {
        key = 'preparing'; label = '准备中';
      } else if (child.status === 'failed') {
        key = 'error'; label = '需处理';
      } else if (live) {
        key = 'running'; label = '进行中';
      }
      if (flag) {
        key = 'waiting';
        label = flag === 'permission' ? '等你授权' : '等你回答';
      }

      var doneRounds = 0;
      for (var r = 0; r < rounds.length; r++) {
        var rst = String(rounds[r] && rounds[r].status || '').toLowerCase();
        if (rst === 'done' || rst === 'completed') doneRounds++;
      }
      var totalRounds = rounds.length;
      var activeRaw = ['running', 'preparing', 'queued'].indexOf(latestStatus) >= 0;
      var allDone = totalRounds > 0 && doneRounds >= totalRounds;
      var pct = 0;
      if (totalRounds) {
        if (latestStatus === 'done' || latestStatus === 'completed') pct = 100;
        else pct = Math.round(((doneRounds + (activeRaw ? 0.42 : 0)) / totalRounds) * 100);
      }
      pct = Math.max(0, Math.min(100, pct));

      var roundText = '暂无轮次';
      if (totalRounds) {
        if (latestStatus === 'draft') roundText = '第 ' + totalRounds + ' 轮 · 待确认';
        else if (allDone) roundText = '已完成 ' + totalRounds + ' 轮';
        else if (activeRaw) roundText = '第 ' + totalRounds + ' / ' + totalRounds + ' 轮';
        else if (latestStatus === 'failed' || latestStatus === 'error') roundText = '第 ' + totalRounds + ' 轮 · 需处理';
        else roundText = '已完成 ' + doneRounds + ' / ' + totalRounds + ' 轮';
      }

      var firstAt = Number(rounds[0] && rounds[0].createdAt) || Number(child.createdAt) || now;
      var ends = [];
      for (var e = 0; e < rounds.length; e++) {
        var endAt = Number(rounds[e] && rounds[e].completedAt) || 0;
        if (endAt) ends.push(endAt);
      }
      var completedAt = 0;
      if (allDone) {
        completedAt = ends.length ? Math.max.apply(null, ends) : (Number(latest && latest.completedAt) || firstAt);
      }
      var showTimer = totalRounds > 0 && latestStatus !== 'draft';

      var meta = childMeta && childMeta.get ? (childMeta.get(String(child.id)) || {}) : {};
      var prompt = String(meta.prompt || (latest && latestStatus === 'draft' ? latest.prompt : '') || '').trim();
      var resultText = String(meta.result || '').trim();
      var brief = cleanInline(prompt, 108);
      var liveText = '';
      if (live && live.parts && typeof live.parts === 'object') {
        var partKeys = Object.keys(live.parts);
        for (var k = partKeys.length - 1; k >= 0; k--) {
          var candidate = cleanInline(live.parts[partKeys[k]], 110);
          if (candidate) { liveText = candidate; break; }
        }
      }

      var actionText = '';
      if (flag === 'permission') actionText = '等你确认权限后继续';
      else if (flag === 'question') actionText = '主会话在等你回答';
      else if (key === 'waiting') actionText = '等待你确认模型并启动';
      else if (key === 'running') actionText = liveText ? ('正在写：' + liveText) : (totalRounds ? '正在推进第 ' + totalRounds + ' 轮…' : '子会话正在工作…');
      else if (key === 'preparing') actionText = '正在准备子会话工作区…';
      else if (key === 'queued') actionText = '已排队，等待空位调度';
      else if (key === 'done') actionText = resultText ? cleanInline(resultText, 96) : '本轮已完成，结果已交回主会话';
      else if (key === 'error') actionText = cleanInline((latest && latest.error) || '需要主会话或你处理', 96);
      else if (key === 'warning') actionText = cleanInline((latest && latest.error) || '任务中断，需要处理后继续', 96);
      else if (key === 'muted') actionText = '本轮已取消';
      else actionText = latest ? ('状态：' + label) : '等待主会话派发任务';
      if (!actionText) actionText = label;

      var jobs = rounds.map(function (job, j) {
        var jst = String(job.status || '').toLowerCase();
        var created = Number(job.createdAt) || 0;
        var completed = Number(job.completedAt) || 0;
        var timeText = '';
        if (created) {
          timeText = fmtClock(created);
          if (completed && (jst === 'done' || jst === 'completed' || jst === 'failed' || jst === 'error')) timeText += '–' + fmtClock(completed);
        }
        return {
          index: j + 1,
          key: jst || 'queued',
          tone: toneForJobStatus(jst),
          label: JOB_LABELS[jst] || (job.status ? String(job.status) : '未知'),
          timeText: timeText,
          error: String(job.error || '').trim()
        };
      });

      var canOpen = !demo && child.status === 'ready' && openAvailable;
      var openHint = '在右侧打开子会话，直接参与对话';
      if (demo) openHint = '示例数据不可打开';
      else if (child.status !== 'ready') openHint = '子会话尚未就绪';
      else if (!openAvailable) openHint = '当前版本请在内置嵌套会话入口打开';

      return {
        id: String(child.id || ('child-' + idx)),
        idx: idx,
        parentId: parentId,
        title: cleanInline(child.title || ('子会话 ' + (idx + 1)), 40) || ('子会话 ' + (idx + 1)),
        key: key,
        label: label,
        tone: toneForKey(key),
        flag: flag,
        pct: pct,
        roundText: roundText,
        showTimer: showTimer,
        startedAt: firstAt,
        completedAt: completedAt,
        brief: brief,
        prompt: prompt,
        resultText: resultText,
        actionText: actionText,
        jobs: jobs,
        totalRounds: totalRounds,
        doneRounds: doneRounds,
        canOpen: canOpen,
        openHint: openHint
      };
    });

    var stats = { running: 0, waiting: 0, queued: 0, done: 0, issue: 0 };
    var totalRounds = 0;
    var doneRounds = 0;
    children.forEach(function (child) {
      totalRounds += child.totalRounds;
      doneRounds += child.doneRounds;
      if (child.key === 'running') stats.running++;
      else if (child.key === 'waiting') stats.waiting++;
      else if (child.key === 'done') stats.done++;
      else if (child.key === 'error' || child.key === 'warning' || child.key === 'muted') stats.issue++;
      else stats.queued++;
    });

    return {
      parentId: parentId,
      children: children,
      stats: stats,
      totalRounds: totalRounds,
      doneRounds: doneRounds,
      wake: !!group.wake
    };
  }

  // ────────────────────────────── 示例数据 ──────────────────────────────
  function createDemoData(base) {
    var agents = [
      {
        id: 'demo-agent-1', idx: 0, title: '前端登录排查', role: '只读排查',
        statusKey: 'running', statusLabel: '进行中', tone: 'running',
        startedAt: base - 112000, completedAt: 0,
        brief: '只读检查登录流程：表单校验、错误提示与登录后的跳转。',
        prompt: '只读排查前端登录流程：\n1. 表单校验与错误提示\n2. 登录成功 / 失败后的跳转\n3. 会话失效时的页面表现\n\n验收：每条结论附文件路径与行号；先不修改任何文件。',
        planSteps: ['梳理登录入口与调用链', '记录所有异常分支与证据', '汇总结论（不改文件）'],
        acceptance: '每条结论附文件与行号；不修改任何文件。',
        modelLabel: 'deepseek-v4.1-flash', effortLabel: 'high',
        latestLabel: '正在调用', latestText: '读取文件 · 登录表单校验',
        stepCount: 9, toolCount: 4, resultText: '', errorText: ''
      },
      {
        id: 'demo-agent-2', idx: 1, title: '后端会话逻辑', role: '只读排查',
        statusKey: 'running', statusLabel: '进行中', tone: 'running',
        startedAt: base - 74000, completedAt: 0,
        brief: '核对会话续期、失效、并发刷新与登出后的边界行为。',
        prompt: '只读检查后端会话逻辑：续期、失效判断、并发刷新与登出清理。\n\n验收：先报告证据与可疑点，不修改任何文件。',
        planSteps: ['定位会话创建与续期入口', '核对失效、并发与登出边界', '整理证据清单'],
        acceptance: '先报告证据，不改文件。',
        modelLabel: 'deepseek-v4.1-flash', effortLabel: 'high',
        latestLabel: '最近完成', latestText: '终端命令 · 运行会话相关测试',
        stepCount: 6, toolCount: 3, resultText: '', errorText: ''
      },
      {
        id: 'demo-agent-3', idx: 2, title: '测试缺口梳理', role: '测试',
        statusKey: 'done', statusLabel: '已完成', tone: 'done',
        startedAt: base - 358000, completedAt: base - 204000,
        brief: '对照现有用例，找遗漏的边界场景并给出建议清单。',
        prompt: '对照现有会话相关测试，梳理遗漏的边界场景，并给出建议用例清单。\n\n验收：先列清单，不改文件。',
        planSteps: ['通读现有测试', '对照登录与会话流程找缺口', '输出建议用例清单'],
        acceptance: '先列清单，不改文件。',
        modelLabel: 'deepseek-v4.1-flash', effortLabel: 'high',
        latestLabel: '已交付', latestText: '找出 3 处测试缺口：过期令牌、并发刷新、登出后缓存…',
        stepCount: 14, toolCount: 7,
        resultText: '找出 3 处测试缺口：\n1. 过期令牌的刷新路径缺少用例\n2. 并发刷新没有覆盖竞态\n3. 登出后本地缓存清理未验证\n\n每条都附了对应代码位置与建议用例。',
        errorText: ''
      }
    ];

    var nested = {
      parentId: 'demo-parent',
      wake: false,
      totalRounds: 6,
      doneRounds: 3,
      stats: { running: 1, waiting: 1, queued: 1, done: 1, issue: 0 },
      children: [
        {
          id: 'demo-child-1', idx: 0, parentId: 'demo-parent', title: '前期资料梳理',
          key: 'done', label: '已完成', tone: 'done', flag: '',
          pct: 100, roundText: '已完成 2 轮', showTimer: true,
          startedAt: base - 780000, completedAt: base - 330000,
          brief: '梳理已有资料与硬约束，输出一份按优先级排序的要点清单。',
          prompt: '梳理已有资料、明确不能变动的约束，整理成按优先级排序的要点清单，并标出待确认问题。',
          resultText: '已输出 6 条要点与 3 个待确认问题，清单已交回主会话。',
          actionText: '已交付：6 条要点与 3 个待确认问题',
          jobs: [
            { index: 1, key: 'done', tone: 'done', label: '已完成', timeText: fmtClock(base - 780000) + '–' + fmtClock(base - 520000), error: '' },
            { index: 2, key: 'done', tone: 'done', label: '已完成', timeText: fmtClock(base - 500000) + '–' + fmtClock(base - 330000), error: '' }
          ],
          totalRounds: 2, doneRounds: 2, canOpen: false, openHint: '示例数据不可打开'
        },
        {
          id: 'demo-child-2', idx: 1, parentId: 'demo-parent', title: '方案细化',
          key: 'running', label: '进行中', tone: 'running', flag: '',
          pct: 71, roundText: '第 2 / 2 轮', showTimer: true,
          startedAt: base - 300000, completedAt: 0,
          brief: '基于要点清单细化执行方案，明确各分支边界与交付物。',
          prompt: '基于要点清单细化执行方案：拆清每条工作线的交付物、负责人边界与验收条件，准备交回主会话复验。',
          resultText: '',
          actionText: '正在写：补齐每项分工的边界与交付物',
          jobs: [
            { index: 1, key: 'done', tone: 'done', label: '已完成', timeText: fmtClock(base - 300000) + '–' + fmtClock(base - 130000), error: '' },
            { index: 2, key: 'running', tone: 'running', label: '进行中', timeText: fmtClock(base - 120000), error: '' }
          ],
          totalRounds: 2, doneRounds: 1, canOpen: false, openHint: '示例数据不可打开'
        },
        {
          id: 'demo-child-3', idx: 2, parentId: 'demo-parent', title: '素材与参考',
          key: 'waiting', label: '待你确认', tone: 'warning', flag: '',
          pct: 0, roundText: '第 1 轮 · 待确认', showTimer: false,
          startedAt: base - 90000, completedAt: 0,
          brief: '收集参考案例与素材来源，标注可用性和版权风险。',
          prompt: '收集参考案例与素材来源，每条标注可用性、版权风险与建议用途。',
          resultText: '',
          actionText: '等待你确认模型并启动',
          jobs: [
            { index: 1, key: 'draft', tone: 'warning', label: '待你确认', timeText: '', error: '' }
          ],
          totalRounds: 1, doneRounds: 0, canOpen: false, openHint: '示例数据不可打开'
        },
        {
          id: 'demo-child-4', idx: 3, parentId: 'demo-parent', title: '风险与反例',
          key: 'queued', label: '排队中', tone: 'neutral', flag: '',
          pct: 12, roundText: '第 1 / 1 轮', showTimer: true,
          startedAt: base - 35000, completedAt: 0,
          brief: '检查方案风险、反例与遗漏边界，给出可修改建议。',
          prompt: '检查执行方案的风险、反例与遗漏边界，给出可操作的修改建议。',
          resultText: '',
          actionText: '已排队，等待空位调度',
          jobs: [
            { index: 1, key: 'queued', tone: 'neutral', label: '排队中', timeText: '', error: '' }
          ],
          totalRounds: 1, doneRounds: 0, canOpen: false, openHint: '示例数据不可打开'
        }
      ]
    };

    return { agents: agents, nested: nested };
  }

  // ────────────────────────────── HTML 渲染 ──────────────────────────────
  function shellHtml() {
    return [
      '<div class="cb-root" data-cb-root>',
        '<div class="cb-top">',
          '<span class="cb-ctx-ico">' + ICONS.hub + '</span>',
          '<div class="cb-ctx-text"><span class="cb-ctx-label" data-cb="ctx-label">当前任务</span><b class="cb-ctx-title" data-cb="ctx-title">读取中…</b></div>',
          '<div class="cb-top-right">',
            '<span class="cb-live is-live" data-cb="live"><i></i><span data-cb="live-text">实时</span></span>',
            '<button type="button" class="cb-demo-pill" data-cb-demo-exit hidden>示例数据 · 退出</button>',
          '</div>',
        '</div>',
        '<div class="cb-tabs" role="tablist" aria-label="协作视图">',
          '<button type="button" class="cb-tab is-active" role="tab" aria-selected="true" data-cb-tab="agents"><span class="cb-tab-ico">' + ICONS.branch + '</span>子代理<span class="cb-tab-count" data-cb="agents-count">0</span></button>',
          '<button type="button" class="cb-tab" role="tab" aria-selected="false" data-cb-tab="nested"><span class="cb-tab-ico">' + ICONS.nested + '</span>嵌套会话<span class="cb-tab-count" data-cb="nested-count">0</span></button>',
          '<span class="cb-tab-hint">分工 · 进度 · 交付</span>',
        '</div>',
        '<div class="cb-reason" role="group" aria-label="推理档位设置">',
          '<span class="cb-reason-title">推理档位</span>',
          '<div class="cb-reason-levels" role="radiogroup" aria-label="推理档位">',
            '<button type="button" class="cb-level" role="radio" aria-checked="false" data-cb-level="low" title="推理强度：轻度（low）"><span class="cb-level-cn">轻度</span><span class="cb-level-en">low</span></button>',
            '<button type="button" class="cb-level" role="radio" aria-checked="false" data-cb-level="medium" title="推理强度：中（medium）"><span class="cb-level-cn">中</span><span class="cb-level-en">medium</span></button>',
            '<button type="button" class="cb-level" role="radio" aria-checked="false" data-cb-level="high" title="推理强度：高（high）"><span class="cb-level-cn">高</span><span class="cb-level-en">high</span></button>',
            '<button type="button" class="cb-level" role="radio" aria-checked="false" data-cb-level="xhigh" title="推理强度：极高（xhigh）"><span class="cb-level-cn">极高</span><span class="cb-level-en">xhigh</span></button>',
            '<button type="button" class="cb-level" role="radio" aria-checked="false" data-cb-level="max" title="推理强度：最高（max）"><span class="cb-level-cn">最高</span><span class="cb-level-en">max</span></button>',
          '</div>',
          '<div class="cb-reason-scope" role="group" aria-label="档位作用范围">',
            '<button type="button" class="cb-scope is-active" data-cb-reason-scope="global" aria-pressed="true" title="全局默认：影响未单独设置档位的新会话与子代理">全局默认</button>',
            '<button type="button" class="cb-scope" data-cb-reason-scope="session" aria-pressed="false" title="当前会话：仅修改当前会话的推理档位">当前会话</button>',
          '</div>',
          '<span class="cb-reason-hint" data-cb="reason-hint">影响新会话与子代理</span>',
        '</div>',
        '<div class="cb-body" data-cb="body">',
          '<section class="cb-pane is-active" data-cb-pane="agents" role="tabpanel">',
            '<div data-cb="agents-summary"></div>',
            '<div data-cb="agents-list"></div>',
            '<div data-cb="agents-empty" hidden></div>',
          '</section>',
          '<section class="cb-pane" data-cb-pane="nested" role="tabpanel">',
            '<div data-cb="nested-summary"></div>',
            '<div data-cb="nested-tree"></div>',
            '<div data-cb="nested-empty" hidden></div>',
          '</section>',
        '</div>',
        '<div class="cb-foot"><span data-cb="foot-note">数据每 0.5 秒自动同步 · 点节点或卡片看分工详情</span></div>',
      '</div>'
    ].join('');
  }

  function pillHtml(label, tone, pulse) {
    return '<span class="cb-pill cb-tone-' + tone + (pulse ? ' is-pulse' : '') + '"><i></i>' + esc(label) + '</span>';
  }

  function legendHtml(items) {
    var visible = items.filter(function (item) { return item.count > 0; });
    if (!visible.length) return '';
    return '<div class="cb-legend">' + visible.map(function (item) {
      return '<span class="cb-legend-item cb-tone-' + item.tone + '"><i></i>' + esc(item.label) + ' ' + item.count + '</span>';
    }).join('') + '</div>';
  }

  var RING_CIRCUMFERENCE = 78.54;

  function ringHtml(pct, label, spin) {
    var clamped = Math.max(0, Math.min(100, Math.round(Number(pct) || 0)));
    var dash = (clamped / 100 * RING_CIRCUMFERENCE).toFixed(2);
    return '<span class="cb-ring' + (spin ? ' is-spin' : '') + '">' +
      '<svg viewBox="0 0 32 32" aria-hidden="true">' +
        '<circle class="cb-ring-track" cx="16" cy="16" r="12.5"></circle>' +
        '<circle class="cb-ring-fill" cx="16" cy="16" r="12.5" stroke-dasharray="' + dash + ' ' + RING_CIRCUMFERENCE + '"></circle>' +
      '</svg>' +
      '<span class="cb-ring-label">' + esc(label) + '</span>' +
    '</span>';
  }

  function flowWireClass(tone) {
    if (tone === 'running') return ' is-live';
    if (tone === 'done') return ' is-done';
    if (tone === 'error') return ' is-error';
    if (tone === 'warning') return ' is-wait';
    return ' is-idle';
  }

  function flowWiresHtml(nodes) {
    var n = nodes.length;
    if (!n) return '';
    // 节点统一为 46px 高、间距 6px；下面按节点中心换算到 viewBox 高度 1000。
    var total = 52 * n - 6;
    var paths = nodes.map(function (node, i) {
      var y = (52 * i + 23) / total * 1000;
      var d;
      if (n === 1 || Math.abs(y - 500) < 1) {
        d = 'M0 500 H48';
      } else if (y > 500) {
        d = 'M0 500 H18 V' + (y - 18).toFixed(1) + ' Q18 ' + y.toFixed(1) + ' 36 ' + y.toFixed(1) + ' H48';
      } else {
        d = 'M0 500 H18 V' + (y + 18).toFixed(1) + ' Q18 ' + y.toFixed(1) + ' 36 ' + y.toFixed(1) + ' H48';
      }
      return '<path class="cb-flow-wire cb-tone-' + node.tone + flowWireClass(node.tone) + '" d="' + d + '"></path>';
    }).join('');
    return '<div class="cb-flow-wire-wrap"><svg class="cb-flow-wires" viewBox="0 0 48 1000" preserveAspectRatio="none" aria-hidden="true">' + paths + '</svg></div>';
  }

  function flowNodeHtml(kind, node, expanded) {
    var isAgent = kind === 'agent';
    var key = isAgent ? node.statusKey : node.key;
    var hasTimer = isAgent ? true : !!node.showTimer;
    var pct;
    var spin = false;
    var sub;
    if (isAgent) {
      pct = node.statusKey === 'done' || node.statusKey === 'error' ? 100 : (node.statusKey === 'warning' ? 62 : 0);
      spin = node.statusKey === 'running';
      sub = node.statusLabel + (node.stepCount ? ' · ' + node.stepCount + ' 步' : '');
    } else {
      pct = node.pct;
      spin = node.key === 'running' && node.pct <= 0;
      sub = node.label + (node.totalRounds ? ' · ' + (node.key === 'done' ? '共 ' + node.totalRounds + ' 轮' : '第 ' + node.totalRounds + ' 轮') : '');
    }
    var idxLabel = isAgent ? pad2((node.idx || 0) + 1) : String((node.idx || 0) + 1);
    var timerHtml = hasTimer
      ? '<span class="cb-time" data-cb-elapsed data-start="' + node.startedAt + '" data-end="' + (node.completedAt || 0) + '">--:--</span>'
      : '<span class="cb-time">—</span>';
    var attr = isAgent
      ? ' data-cb-flow-agent="' + esc(node.id) + '"'
      : ' data-cb-flow-child="' + esc(node.id) + '" data-cb-parent="' + esc(node.parentId || '') + '"';
    var title = isAgent ? '点击查看分工详情' : '拖拽调整顺序 · 点击查看分工详情';
    var grip = isAgent ? '' : '<span class="cb-grip" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i><i></i></span>';
    return '<button type="button" class="cb-flow-node cb-tone-' + node.tone + (key === 'running' ? ' is-running' : '') + (expanded ? ' is-open' : '') + '"' + attr + ' title="' + title + '">' +
      ringHtml(pct, idxLabel, spin) +
      '<span class="cb-flow-node-body"><b>' + esc(node.title) + '</b><small><i class="cb-flow-dot"></i>' + esc(sub) + '</small></span>' +
      '<span class="cb-flow-node-side">' + timerHtml + grip + '</span>' +
    '</button>';
  }

  function flowHtml(kind, nodes, expandedId, rootInfo) {
    if (!nodes || !nodes.length) return '';
    var live = false;
    for (var i = 0; i < nodes.length; i++) {
      if (nodes[i].tone === 'running') { live = true; break; }
    }
    var nodeHtml = nodes.map(function (node) {
      return flowNodeHtml(kind, node, node.id === expandedId);
    }).join('');
    return [
      '<div class="cb-flow">',
        '<div class="cb-flow-root-wrap">',
          '<div class="cb-flow-root' + (live ? ' is-live' : '') + '">',
            '<span class="cb-flow-root-ico">' + ICONS.hub + '</span>',
            '<b>' + esc(rootInfo.title) + '</b>',
            '<small>' + esc(rootInfo.sub) + '</small>',
          '</div>',
        '</div>',
        flowWiresHtml(nodes),
        '<div class="cb-flow-nodes">' + nodeHtml + '</div>',
      '</div>'
    ].join('');
  }

  function emptyAgentsHtml() {
    return [
      '<div class="cb-empty">',
        ART_AGENTS,
        '<h3>当前任务还没有子代理</h3>',
        '<p>让主代理把互不依赖的活拆给子代理并行做，这里会实时显示分工、当前动作和各自的进度。</p>',
        '<button type="button" class="cb-btn" data-cb-demo="1">' + ICONS.play + '用示例预览</button>',
        '<div class="cb-empty-tips">无预设角色 · 权限继承主代理 · 模型在设置里统一指定</div>',
      '</div>'
    ].join('');
  }

  function emptyNestedHtml(frame) {
    var note = frame.nestedError ? '<div class="cb-error-note">读取嵌套会话状态失败：' + esc(clip(frame.nestedError, 140)) + '</div>' : '';
    return [
      '<div class="cb-empty">',
        ART_NESTED,
        '<h3>还没有嵌套会话</h3>',
        '<p>主会话最多可派生 4 个子会话：可分别选择模型，你也能直接进去补充要求或验收。</p>',
        '<button type="button" class="cb-btn" data-cb-demo="1">' + ICONS.play + '用示例预览</button>',
        '<div class="cb-empty-tips">启动前由你确认模型 · 子会话结果汇总回主会话</div>',
      '</div>',
      note
    ].join('');
  }

  function agentDetailHtml(a) {
    var parts = [];
    parts.push('<div class="cb-detail-label">任务说明</div><div class="cb-detail-text">' + esc(a.prompt || a.brief || '暂无任务说明') + '</div>');
    if (a.planSteps && a.planSteps.length) {
      parts.push('<div class="cb-detail-label">计划步骤</div><ul class="cb-plan-list">' + a.planSteps.map(function (step) { return '<li>' + esc(step) + '</li>'; }).join('') + '</ul>');
    }
    if (a.acceptance) {
      parts.push('<div class="cb-detail-label">验收条件</div><div class="cb-detail-text">' + esc(a.acceptance) + '</div>');
    }
    if (a.resultText) {
      parts.push('<div class="cb-detail-label">交付结果</div><div class="cb-detail-text">' + esc(a.resultText) + '</div>');
    }
    if (a.errorText) {
      parts.push('<div class="cb-detail-label">错误 / 中断原因</div><div class="cb-detail-text">' + esc(a.errorText) + '</div>');
    }
    var chips = [];
    if (a.modelLabel) chips.push('<span class="cb-meta-chip">模型 · ' + esc(a.modelLabel) + '</span>');
    if (a.effortLabel) chips.push('<span class="cb-meta-chip">档位 · ' + esc(a.effortLabel) + '</span>');
    if (a.stepCount) chips.push('<span class="cb-meta-chip">' + a.stepCount + ' 个步骤</span>');
    if (a.toolCount) chips.push('<span class="cb-meta-chip">' + a.toolCount + ' 次工具调用</span>');
    if (chips.length) parts.push('<div class="cb-detail-meta">' + chips.join('') + '</div>');
    return parts.join('');
  }

  function agentCardHtml(a, expanded) {
    var progress;
    if (a.statusKey === 'running') {
      progress = '<div class="cb-progress is-indeterminate" aria-hidden="true"><i></i></div>';
    } else {
      var width = a.statusKey === 'warning' ? 62 : 100;
      progress = '<div class="cb-progress" aria-hidden="true"><i style="width:' + width + '%"></i></div>';
    }
    return [
      '<article class="cb-card cb-agent cb-tone-' + a.tone + (a.statusKey === 'running' ? ' is-running' : '') + (expanded ? ' is-open' : '') + '" data-cb-agent-card="' + esc(a.id) + '">',
        '<button type="button" class="cb-agent-head" data-cb-toggle-agent="' + esc(a.id) + '" aria-expanded="' + (expanded ? 'true' : 'false') + '">',
          '<span class="cb-agent-mark">' + esc(pad2((a.idx || 0) + 1)) + '</span>',
          '<span class="cb-agent-title-wrap">',
            '<span class="cb-agent-title-row"><b class="cb-agent-title">' + esc(a.title) + '</b>' + (a.role ? '<span class="cb-role-chip">' + esc(a.role) + '</span>' : '') + '</span>',
            (a.brief ? '<span class="cb-agent-brief">' + esc(a.brief) + '</span>' : ''),
          '</span>',
          '<span class="cb-agent-side">' + pillHtml(a.statusLabel, a.tone, a.statusKey === 'running') + '<span class="cb-time" data-cb-elapsed data-start="' + a.startedAt + '" data-end="' + (a.completedAt || 0) + '">--:--</span></span>',
          '<span class="cb-chev">' + ICONS.chev + '</span>',
        '</button>',
        progress,
        '<div class="cb-agent-now">',
          '<span class="cb-now-tag">' + esc(a.latestLabel) + '</span>',
          '<span class="cb-now-text" title="' + esc(a.latestText) + '">' + esc(a.latestText) + '</span>',
          (a.stepCount ? '<span class="cb-now-meta">' + a.stepCount + ' 步</span>' : ''),
        '</div>',
        '<div class="cb-detail"' + (expanded ? '' : ' hidden') + '>' + agentDetailHtml(a) + '</div>',
      '</article>'
    ].join('');
  }

  function agentsPane(frame) {
    var list = frame.agents || [];
    if (!list.length) return { summary: '', list: '', empty: emptyAgentsHtml() };
    var running = 0;
    var done = 0;
    var issue = 0;
    list.forEach(function (a) {
      if (a.statusKey === 'running') running++;
      else if (a.statusKey === 'done') done++;
      else issue++;
    });
    var title;
    if (running > 0) title = running + ' 路正在推进';
    else if (issue > 0) title = '有 ' + issue + ' 个分工需处理';
    else title = '全部分工已收工';

    function flowRank(a) {
      if (a.statusKey === 'running') return 0;
      if (a.statusKey === 'error' || a.statusKey === 'warning') return 1;
      return 2;
    }
    var flowNodes = list.slice().sort(function (a, b) { return flowRank(a) - flowRank(b); }).slice(0, 4);
    var hiddenCount = Math.max(0, list.length - flowNodes.length);
    var legendItems = [
      { label: '进行中', tone: 'running', count: running },
      { label: '已完成', tone: 'done', count: done },
      { label: '需处理', tone: 'error', count: issue }
    ];
    var summary = [
      '<div class="cb-overview cb-overview-flow">',
        '<div class="cb-ov-head">',
          '<div><span class="cb-ov-kicker">实时流程图</span><b class="cb-ov-title">' + esc(title) + '</b></div>',
          '<span class="cb-ov-meta">共 ' + list.length + ' 个 · 最新一轮</span>',
        '</div>',
        flowHtml('agent', flowNodes, frame.expandedAgent, { title: '主代理', sub: '统筹 · 验收' }),
        (hiddenCount > 0 ? '<div class="cb-flow-more">另有 ' + hiddenCount + ' 个子代理，见下方卡片</div>' : ''),
        legendHtml(legendItems),
      '</div>'
    ].join('');
    var cards = list.map(function (a) {
      return agentCardHtml(a, frame.expandedAgent === a.id);
    }).join('');
    var listHtml = '<div class="cb-section-head"><span>分工详情</span><small>点流程图节点可快速展开</small></div>' + cards;
    return { summary: summary, list: listHtml, empty: '' };
  }

  function childDetailHtml(c) {
    var parts = [];
    parts.push('<div class="cb-detail-label">任务说明</div><div class="cb-detail-text">' + esc(c.prompt || c.brief || '等待接收任务说明') + '</div>');
    if (c.resultText) {
      parts.push('<div class="cb-detail-label">最近交付</div><div class="cb-detail-text">' + esc(c.resultText) + '</div>');
    }
    if (c.jobs && c.jobs.length) {
      parts.push('<div class="cb-detail-label">轮次记录</div><ul class="cb-rounds">' + c.jobs.map(function (job) {
        return '<li class="cb-tone-' + job.tone + '"><span class="cb-round-dot"></span><span>第 ' + job.index + ' 轮 · ' + esc(job.label) + '</span>' + (job.timeText ? '<time>' + esc(job.timeText) + '</time>' : '') + '</li>';
      }).join('') + '</ul>');
    }
    if (c.flag) {
      parts.push('<div class="cb-flag-note">' + (c.flag === 'permission' ? '等待你确认权限后继续。' : '等待你回答主会话的问题后继续。') + '</div>');
    }
    return parts.join('');
  }

  function childCardHtml(c, expanded) {
    var progressClass = 'cb-progress' + (c.key === 'running' && c.pct < 100 ? ' is-shimmer' : '');
    return [
      '<article class="cb-card cb-child cb-tone-' + c.tone + (c.key === 'running' ? ' is-running' : '') + (expanded ? ' is-open' : '') + '" data-cb-child-card="' + esc(c.id) + '">',
        '<button type="button" class="cb-child-main" data-cb-toggle-child="' + esc(c.id) + '" aria-expanded="' + (expanded ? 'true' : 'false') + '">',
          '<span class="cb-child-top">',
            '<span class="cb-child-no">' + esc(String((c.idx || 0) + 1)) + '</span>',
            '<b class="cb-child-title" title="' + esc(c.title) + '">' + esc(c.title) + '</b>',
            pillHtml(c.label, c.tone, c.key === 'running'),
          '</span>',
          '<span class="cb-child-meta"><span>' + esc(c.roundText) + '</span>' + (c.showTimer ? '<span class="cb-time" data-cb-elapsed data-start="' + c.startedAt + '" data-end="' + (c.completedAt || 0) + '">--:--</span>' : '<span class="cb-time">—</span>') + '</span>',
          (c.brief ? '<span class="cb-child-brief">' + esc(c.brief) + '</span>' : ''),
          '<span class="' + progressClass + '" aria-hidden="true"><i style="width:' + c.pct + '%"></i></span>',
          '<span class="cb-child-live"><i></i><span title="' + esc(c.actionText) + '">' + esc(c.actionText) + '</span></span>',
        '</button>',
        '<div class="cb-child-actions">',
          '<button type="button" class="cb-ghost-btn" data-cb-toggle-child="' + esc(c.id) + '">' + (expanded ? '收起详情' : '分工详情') + '</button>',
          '<button type="button" class="cb-open-btn" data-cb-open="' + esc(c.id) + '" data-cb-parent="' + esc(c.parentId) + '"' + (c.canOpen ? '' : ' disabled') + ' title="' + esc(c.openHint) + '">打开子会话 ' + ICONS.open + '</button>',
        '</div>',
        '<div class="cb-detail"' + (expanded ? '' : ' hidden') + '>' + childDetailHtml(c) + '</div>',
      '</article>'
    ].join('');
  }

  function nestedPane(frame) {
    if (!frame.nestedLoaded) {
      return { summary: '', tree: '<div class="cb-loading">正在同步嵌套会话…</div>', empty: '' };
    }
    var nested = frame.nested;
    if (!nested || !nested.children || !nested.children.length) {
      return { summary: '', tree: '', empty: emptyNestedHtml(frame) };
    }
    var stats = nested.stats || { running: 0, waiting: 0, queued: 0, done: 0, issue: 0 };
    var extra = '';
    if (stats.running) extra = stats.running + ' 个进行中';
    else if (stats.waiting) extra = stats.waiting + ' 个待你确认';
    else if (stats.queued) extra = stats.queued + ' 个排队 / 准备';
    else if (stats.issue) extra = stats.issue + ' 个需处理';
    else if (stats.done === nested.children.length) extra = '全部完成';
    var title = nested.children.length + ' 个子会话' + (extra ? ' · ' + extra : '');
    var meta = '最多 4 个' + (nested.totalRounds ? ' · 已完成 ' + nested.doneRounds + ' / ' + nested.totalRounds + ' 轮' : '');
    var legendItems = [
      { label: '进行中', tone: 'running', count: stats.running },
      { label: '待你处理', tone: 'warning', count: stats.waiting },
      { label: '已完成', tone: 'done', count: stats.done },
      { label: '排队 / 准备', tone: 'neutral', count: stats.queued },
      { label: '需处理', tone: 'error', count: stats.issue }
    ];
    var summary = [
      '<div class="cb-overview cb-overview-flow">',
        '<div class="cb-ov-head">',
          '<div><span class="cb-ov-kicker">实时流程图</span><b class="cb-ov-title">' + esc(title) + '</b></div>',
          '<span class="cb-ov-meta">' + esc(meta) + '</span>',
        '</div>',
        flowHtml('child', nested.children, frame.expandedChild, {
          title: '主会话',
          sub: nested.wake ? '等待汇总' : '统筹 · 汇总'
        }),
        legendHtml(legendItems),
      '</div>'
    ].join('');
    var cards = nested.children.map(function (c) {
      return childCardHtml(c, frame.expandedChild === c.id);
    }).join('');
    var tree = '<div class="cb-section-head"><span>子会话详情</span><small>拖拽调序 · 序号自动重排</small></div><div class="cb-tree"><div class="cb-children">' + cards + '</div></div>';
    return { summary: summary, tree: tree, empty: '' };
  }

  // ────────────────────────────── 渲染入口 ──────────────────────────────
  function render(host, api) {
    var previous = window.__yanCollabBoard;
    if (previous && typeof previous.cleanup === 'function') {
      try { previous.cleanup(); } catch (err) { /* ignore */ }
    }

    host.innerHTML = shellHtml();
    var root = host.querySelector('.cb-root');
    if (!root) return function () {};

    var refs = {
      body: root.querySelector('[data-cb="body"]'),
      ctxLabel: root.querySelector('[data-cb="ctx-label"]'),
      ctxTitle: root.querySelector('[data-cb="ctx-title"]'),
      live: root.querySelector('[data-cb="live"]'),
      liveText: root.querySelector('[data-cb="live-text"]'),
      demoExit: root.querySelector('[data-cb-demo-exit]'),
      agentsCount: root.querySelector('[data-cb="agents-count"]'),
      nestedCount: root.querySelector('[data-cb="nested-count"]'),
      agentsSummary: root.querySelector('[data-cb="agents-summary"]'),
      agentsList: root.querySelector('[data-cb="agents-list"]'),
      agentsEmpty: root.querySelector('[data-cb="agents-empty"]'),
      nestedSummary: root.querySelector('[data-cb="nested-summary"]'),
      nestedTree: root.querySelector('[data-cb="nested-tree"]'),
      nestedEmpty: root.querySelector('[data-cb="nested-empty"]'),
      reasonHint: root.querySelector('[data-cb="reason-hint"]'),
      footNote: root.querySelector('[data-cb="foot-note"]')
    };

    var view = {
      tab: 'agents',
      demo: false,
      sessionId: '',
      sessionTitle: '',
      agents: [],
      agentsSource: '',
      expandedAgent: '',
      expandedChild: '',
      reasonScope: 'global',
      reasoningBusy: false,
      lastSignature: ''
    };
    var demoData = null;
    var nestedCache = { sessionId: '', group: null, loaded: false, loading: false, error: '', at: 0 };
    var nestedRequestSeq = 0;
    var childMeta = new Map();
    var childMetaLoading = new Set();
    var publicCache = { sessionId: '', title: '', agents: [], sessionReasoningMode: '', at: 0, loading: false };
    var publicConfig = null;
    var publicConfigLoading = false;
    var noticeText = '';
    var noticeTimer = 0;
    var destroyed = false;
    var pollTimer = 0;
    var soonTimer = 0;
    var disposers = [];
    var childOrder = {};
    try {
      var storedOrder = window.localStorage.getItem('yan.collab-board.childOrder.v1');
      if (storedOrder) childOrder = JSON.parse(storedOrder) || {};
    } catch (err) {
      childOrder = {};
    }
    var dragState = null;
    var suppressClickUntil = 0;
    var dragCommitTimer = 0;

    function readContext() {
      var app = getRendererState();
      var id = '';
      var title = '';
      if (app && app.currentSession) {
        id = String(app.currentSession.id || '');
        title = String(app.currentSession.title || '');
      }
      if (!id) id = domSessionId();
      if (!title && app && Array.isArray(app.sessions) && id) {
        for (var i = 0; i < app.sessions.length; i++) {
          if (String(app.sessions[i].id) === id) { title = String(app.sessions[i].title || ''); break; }
        }
      }
      if (!title && publicCache.sessionId === id) title = publicCache.title;
      return { id: id, title: title, app: app };
    }

    function readReasoningInfo(app) {
      var apiCfg = (app && app.config && app.config.api) || (publicConfig && publicConfig.api) || {};
      var globalMode = normalizeReasonLevel(apiCfg.reasoningSpeed) || (apiCfg.thinking === true ? 'high' : 'medium');
      var session = app && app.currentSession ? app.currentSession : null;
      var rawSession = '';
      if (session && session.reasoningMode) rawSession = normalizeReasonLevel(session.reasoningMode);
      if (!rawSession && !session && publicCache.sessionReasoningMode) rawSession = normalizeReasonLevel(publicCache.sessionReasoningMode);
      return {
        globalMode: globalMode,
        sessionMode: rawSession || globalMode,
        sessionOverride: !!rawSession,
        hasOverride: !!rawSession && rawSession !== globalMode
      };
    }

    function saveChildOrder() {
      try {
        window.localStorage.setItem('yan.collab-board.childOrder.v1', JSON.stringify(childOrder));
      } catch (err) { /* 本地持久化失败时仅保留本次面板会话内的排序 */ }
    }

    function orderChildren(nestedVM) {
      if (!nestedVM || !Array.isArray(nestedVM.children)) return nestedVM;
      var base = nestedVM.children.slice();
      var ordered = base;
      if (base.length > 1) {
        var pid = String(nestedVM.parentId || '');
        var saved = pid ? childOrder[pid] : null;
        if (Array.isArray(saved) && saved.length) {
          var byId = {};
          base.forEach(function (child) { byId[child.id] = child; });
          var next = [];
          saved.forEach(function (id) {
            if (byId[id]) {
              next.push(byId[id]);
              delete byId[id];
            }
          });
          base.forEach(function (child) {
            if (byId[child.id]) {
              next.push(child);
              delete byId[child.id];
            }
          });
          if (next.length === base.length) ordered = next;
        }
      }
      // 圆圈序号与卡片序号始终等于当前显示位置（拖拽后自动重排 1..n），
      // 不再沿用创建时的固定编号，避免出现“标题 01、序号 2”的错位。
      var renumbered = ordered.map(function (child, position) {
        if (child.idx === position) return child;
        return Object.assign({}, child, { idx: position });
      });
      return Object.assign({}, nestedVM, { children: renumbered });
    }

    function currentNestedParentId() {
      if (view.demo && demoData && demoData.nested) return String(demoData.nested.parentId || '');
      if (nestedCache && nestedCache.group) return String(nestedCache.group.parentId || '');
      return '';
    }

    function refreshPublicConfig() {
      if (destroyed || getRendererState()) return;
      if (publicConfigLoading || typeof YAN.getConfig !== 'function') return;
      publicConfigLoading = true;
      Promise.resolve().then(function () {
        return YAN.getConfig();
      }).then(function (cfg) {
        publicConfigLoading = false;
        if (destroyed) return;
        publicConfig = cfg || null;
        scheduleSoon(20);
      }).catch(function () {
        publicConfigLoading = false;
      });
    }

    function defaultFootText() {
      if (view.demo) return '示例数据仅供预览 · 点击右上角退出后显示当前任务实时状态';
      return view.agentsSource === 'renderer' ? '实时同步 · 点节点或卡片看分工详情' : '自动同步 · 点节点或卡片看分工详情';
    }

    function showNotice(text, ms) {
      noticeText = String(text || '');
      clearTimeout(noticeTimer);
      noticeTimer = 0;
      if (noticeText) {
        noticeTimer = setTimeout(function () {
          noticeTimer = 0;
          noticeText = '';
          if (!destroyed) tick(true);
        }, ms || 5000);
      }
      if (refs.footNote) refs.footNote.textContent = noticeText || defaultFootText();
    }

    function setReasonScope(scope) {
      if (scope !== 'global' && scope !== 'session') return;
      if (view.reasonScope === scope) return;
      view.reasonScope = scope;
      tick(true);
    }

    function applyReasonLevel(mode) {
      var level = normalizeReasonLevel(mode);
      if (!level || view.reasoningBusy) return;
      var ctx = readContext();
      var info = readReasoningInfo(ctx.app);
      var scope = view.reasonScope;
      var current = scope === 'session' ? info.sessionMode : info.globalMode;
      if (level === current) {
        showNotice((scope === 'session' ? '当前会话' : '全局默认') + '已是「' + REASON_LABELS[level] + '」', 3500);
        return;
      }
      view.reasoningBusy = true;
      tick(true);

      var job;
      try {
        if (scope === 'session') {
          if (typeof selectReasoningSpeed !== 'function') throw new Error('当前版本没有提供会话档位切换接口');
          var session = ctx.app && ctx.app.currentSession;
          if (!session) throw new Error('当前没有可设置的会话');
          job = Promise.resolve(selectReasoningSpeed(level, { notify: false, session: session }));
        } else if (typeof selectReasoningSpeed === 'function') {
          job = Promise.resolve(selectReasoningSpeed(level, { notify: false, session: null }));
        } else {
          if (typeof YAN.setConfig !== 'function') throw new Error('当前版本没有提供配置保存接口');
          job = Promise.resolve(YAN.setConfig({
            api: {
              reasoningSpeed: level,
              thinking: level === 'high' || level === 'xhigh' || level === 'max'
            }
          })).then(function (cfg) {
            var app = getRendererState();
            if (app) app.config = cfg;
            return cfg;
          });
        }
      } catch (err) {
        job = Promise.reject(err);
      }

      Promise.resolve(job).then(function () {
        if (destroyed) return;
        view.reasoningBusy = false;
        var label = REASON_LABELS[level] || level;
        showNotice(scope === 'session'
          ? '当前会话档位已设为「' + label + '」· 子代理跟随'
          : '全局默认档位已设为「' + label + '」· 新会话与子代理生效', 5000);
        tick(true);
      }).catch(function (err) {
        if (destroyed) return;
        view.reasoningBusy = false;
        var msg = String((err && err.message) || err || '请稍后重试');
        msg = msg.replace(/^Error invoking remote method '[^']+':\s*/i, '').replace(/^(Error:\s*)+/i, '');
        showNotice('档位设置失败：' + (msg || '请稍后重试'), 6500);
        tick(true);
      });
    }

    function resetNestedState() {
      nestedRequestSeq++;
      nestedCache = { sessionId: '', group: null, loaded: false, loading: false, error: '', at: 0 };
      childMeta.clear();
      childMetaLoading.clear();
    }

    function scheduleSoon(delay) {
      if (destroyed) return;
      clearTimeout(soonTimer);
      soonTimer = setTimeout(function () {
        soonTimer = 0;
        if (!destroyed) tick(false);
      }, typeof delay === 'number' ? delay : 50);
    }

    function requestChildMeta(children) {
      if (typeof YAN.getSession !== 'function') return;
      var now = Date.now();
      for (var i = 0; i < children.length; i++) {
        var id = String(children[i] && children[i].id || '');
        if (!id || childMetaLoading.has(id)) continue;
        var existing = childMeta.get(id);
        if (existing && now - existing.at < CHILD_META_TTL_MS) continue;
        (function (cid) {
          childMetaLoading.add(cid);
          Promise.resolve().then(function () {
            return YAN.getSession(cid, { messageLimit: 24 });
          }).then(function (session) {
            if (destroyed) return;
            var msgs = session && Array.isArray(session.messages) ? session.messages : [];
            var prompt = '';
            var result = '';
            for (var m = 0; m < msgs.length; m++) {
              if (msgs[m] && msgs[m].role === 'user') {
                var p = String(msgs[m].content || '').trim();
                if (p) { prompt = p; break; }
              }
            }
            for (var k = msgs.length - 1; k >= 0; k--) {
              if (msgs[k] && msgs[k].role === 'assistant') {
                var r = String(msgs[k].content || '').trim();
                if (r) { result = r; break; }
              }
            }
            childMeta.set(cid, { at: Date.now(), prompt: prompt, result: result });
            scheduleSoon(20);
          }).catch(function () {
            childMeta.set(cid, { at: Date.now(), prompt: '', result: '' });
          }).finally(function () {
            childMetaLoading.delete(cid);
          });
        })(id);
      }
    }

    function scheduleNestedRefresh(force) {
      if (destroyed || view.demo) return;
      var sid = view.sessionId;
      var now = Date.now();
      if (!sid) {
        nestedRequestSeq++;
        nestedCache = { sessionId: '', group: null, loaded: true, loading: false, error: '', at: now };
        return;
      }
      if (nestedCache.loading) return;
      if (!force && nestedCache.sessionId === sid && now - nestedCache.at < (view.tab === 'nested' ? NESTED_LIVE_MS : NESTED_IDLE_MS)) return;
      if (typeof YAN.nestedState !== 'function') {
        nestedCache = { sessionId: sid, group: null, loaded: true, loading: false, error: '当前版本没有提供嵌套会话状态接口', at: now };
        return;
      }
      var seq = ++nestedRequestSeq;
      nestedCache.loading = true;
      if (!nestedCache.loaded) nestedCache.loaded = false;
      Promise.resolve().then(function () {
        return YAN.nestedState(sid);
      }).then(function (res) {
        if (destroyed || seq !== nestedRequestSeq || sid !== view.sessionId) return;
        var group = res && res.group ? res.group : (res && Array.isArray(res.children) ? res : null);
        nestedCache = { sessionId: sid, group: group || null, loaded: true, loading: false, error: '', at: Date.now() };
        if (group && Array.isArray(group.children) && group.children.length) requestChildMeta(group.children);
        scheduleSoon(20);
      }).catch(function (err) {
        if (destroyed || seq !== nestedRequestSeq || sid !== view.sessionId) return;
        var msg = String((err && err.message) || err || '读取失败');
        msg = msg.replace(/^Error invoking remote method '[^']+':\s*/i, '').replace(/^(Error:\s*)+/i, '');
        if (/没有找到嵌套会话|not found|不存在/i.test(msg)) msg = '';
        nestedCache = { sessionId: sid, group: null, loaded: true, loading: false, error: msg, at: Date.now() };
        scheduleSoon(20);
      });
    }

    function refreshPublicSession() {
      if (destroyed || view.demo) return;
      var ctx = readContext();
      var sid = ctx.id;
      if (!sid || typeof YAN.getSession !== 'function') return;
      var now = Date.now();
      if (publicCache.loading) return;
      if (publicCache.sessionId === sid && now - publicCache.at < 3000) return;
      publicCache.loading = true;
      Promise.resolve().then(function () {
        return YAN.getSession(sid, { messageLimit: 200 });
      }).then(function (session) {
        publicCache.loading = false;
        if (destroyed || !session) return;
        publicCache.sessionId = sid;
        publicCache.title = String(session.title || '');
        publicCache.sessionReasoningMode = normalizeReasonLevel(session.reasoningMode) || '';
        publicCache.at = Date.now();
        var run = null;
        var msgs = Array.isArray(session.messages) ? session.messages : [];
        for (var i = msgs.length - 1; i >= 0; i--) {
          var ar = msgs[i] && msgs[i].agentRun;
          if (ar && Array.isArray(ar.subagents) && ar.subagents.length) { run = ar; break; }
        }
        publicCache.agents = run ? run.subagents.slice() : [];
        scheduleSoon(20);
      }).catch(function () {
        publicCache.loading = false;
        publicCache.at = Date.now();
      });
    }

    function syncAgents(ctx) {
      if (view.demo) return;
      var internal = internalAgents(ctx);
      if (internal) {
        view.agentsSource = 'renderer';
        view.agents = buildAgents(internal.records);
        return;
      }
      view.agentsSource = 'public';
      view.agents = buildAgents(publicCache.sessionId === ctx.id ? publicCache.agents : []);
      refreshPublicSession();
    }

    function buildFrame(ctx) {
      var demo = !!(view.demo && demoData);
      var agents;
      var nested;
      if (demo) {
        agents = demoData.agents;
        nested = orderChildren(demoData.nested);
      } else {
        agents = view.agents || [];
        nested = orderChildren(buildNestedVM(nestedCache.group, childMeta, false));
      }
      var reasonInfo = readReasoningInfo(ctx.app);
      return {
        demo: demo,
        tab: view.tab,
        label: demo ? '示例预览' : '当前任务',
        title: demo ? '多分支协作 · 模拟任务' : (ctx.title || view.sessionTitle || '未命名任务'),
        agents: agents,
        nested: nested,
        nestedLoaded: demo ? true : !!nestedCache.loaded,
        nestedError: demo ? '' : (nestedCache.error || ''),
        expandedAgent: view.expandedAgent,
        expandedChild: view.expandedChild,
        reasoning: {
          scope: view.reasonScope,
          globalMode: reasonInfo.globalMode,
          sessionMode: reasonInfo.sessionMode,
          hasOverride: reasonInfo.hasOverride,
          busy: !!view.reasoningBusy
        }
      };
    }

    function updateElapsed() {
      var now = Date.now();
      root.querySelectorAll('[data-cb-elapsed]').forEach(function (el) {
        var start = Number(el.getAttribute('data-start')) || 0;
        var end = Number(el.getAttribute('data-end')) || 0;
        if (!start) { el.textContent = '--:--'; return; }
        el.textContent = fmtElapsed((end || now) - start);
      });
    }

    function ensureInViewport() {
      var panel = host.closest ? host.closest('.ui-ext-panel') : null;
      if (!panel) return;
      var rect = panel.getBoundingClientRect();
      if (!rect || !rect.height) return;
      var vh = window.innerHeight || document.documentElement.clientHeight || 900;
      var maxTop = Math.max(12, vh - rect.height - 12);
      if (rect.top > maxTop + 0.5) {
        panel.style.top = Math.round(maxTop) + 'px';
      } else if (rect.bottom > vh - 8) {
        panel.style.top = Math.round(Math.max(12, vh - rect.height - 12)) + 'px';
      }
    }

    function renderFrame(frame, force) {
      var signature = JSON.stringify(frame);
      if (!force && signature === view.lastSignature) return;
      view.lastSignature = signature;

      root.classList.toggle('is-demo', !!frame.demo);
      refs.ctxLabel.textContent = frame.label;
      refs.ctxTitle.textContent = frame.title || '未命名任务';
      refs.ctxTitle.title = frame.title || '';
      refs.demoExit.hidden = !frame.demo;
      refs.live.classList.toggle('is-live', !frame.demo);
      refs.liveText.textContent = frame.demo ? '示例' : '实时';
      refs.agentsCount.textContent = String(frame.agents ? frame.agents.length : 0);
      refs.nestedCount.textContent = String(frame.nested && frame.nested.children ? frame.nested.children.length : 0);

      root.querySelectorAll('[data-cb-tab]').forEach(function (tab) {
        var active = tab.getAttribute('data-cb-tab') === frame.tab;
        tab.classList.toggle('is-active', active);
        tab.setAttribute('aria-selected', active ? 'true' : 'false');
      });
      root.querySelectorAll('[data-cb-pane]').forEach(function (pane) {
        pane.classList.toggle('is-active', pane.getAttribute('data-cb-pane') === frame.tab);
      });

      var reasoning = frame.reasoning || {};
      var activeLevel = reasoning.scope === 'session' ? reasoning.sessionMode : reasoning.globalMode;
      root.querySelectorAll('[data-cb-level]').forEach(function (btn) {
        var active = btn.getAttribute('data-cb-level') === activeLevel;
        btn.classList.toggle('is-active', active);
        btn.setAttribute('aria-checked', active ? 'true' : 'false');
        btn.disabled = !!reasoning.busy;
      });
      root.querySelectorAll('[data-cb-reason-scope]').forEach(function (btn) {
        var scope = btn.getAttribute('data-cb-reason-scope');
        var active = scope === reasoning.scope;
        btn.classList.toggle('is-active', active);
        btn.setAttribute('aria-pressed', active ? 'true' : 'false');
        btn.disabled = !!reasoning.busy;
        if (scope === 'session') btn.classList.toggle('has-override', !!reasoning.hasOverride);
      });
      if (refs.reasonHint) refs.reasonHint.textContent = reasoning.scope === 'session' ? '仅当前会话生效' : '影响新会话与子代理';

      var ap = agentsPane(frame);
      refs.agentsSummary.innerHTML = ap.summary;
      refs.agentsList.innerHTML = ap.list;
      refs.agentsEmpty.innerHTML = ap.empty;
      refs.agentsEmpty.hidden = !ap.empty;

      var np = nestedPane(frame);
      refs.nestedSummary.innerHTML = np.summary;
      refs.nestedTree.innerHTML = np.tree;
      refs.nestedEmpty.innerHTML = np.empty;
      refs.nestedEmpty.hidden = !np.empty;

      if (noticeText) refs.footNote.textContent = noticeText;
      else if (frame.demo) refs.footNote.textContent = '示例数据仅供预览 · 点击右上角退出后显示当前任务实时状态';
      else refs.footNote.textContent = view.agentsSource === 'renderer' ? '实时同步 · 点节点或卡片看分工详情' : '自动同步 · 点节点或卡片看分工详情';

      ensureInViewport();
    }

    function tick(force) {
      if (destroyed) return;
      if (dragState) return;
      var ctx = readContext();
      if (ctx.id !== view.sessionId) {
        view.sessionId = ctx.id;
        view.sessionTitle = ctx.title || '';
        view.expandedAgent = '';
        view.expandedChild = '';
        resetNestedState();
        if (view.demo) { view.demo = false; demoData = null; }
        force = true;
      }
      if (ctx.title) view.sessionTitle = ctx.title;

      if (!view.demo) {
        syncAgents(ctx);
        if (!ctx.app || !ctx.app.config) refreshPublicConfig();
        var staleAfter = view.tab === 'nested' ? NESTED_LIVE_MS : NESTED_IDLE_MS;
        var needNested = !nestedCache.loaded || nestedCache.sessionId !== ctx.id || (Date.now() - nestedCache.at > staleAfter);
        if (needNested && !nestedCache.loading) scheduleNestedRefresh(false);
      }

      var frame = buildFrame(ctx);
      renderFrame(frame, force);
      updateElapsed();
    }

    function setTab(tab) {
      if (tab !== 'agents' && tab !== 'nested') return;
      if (view.tab === tab) return;
      view.tab = tab;
      refs.body.scrollTop = 0;
      if (tab === 'nested' && !view.demo) scheduleNestedRefresh(true);
      tick(true);
    }

    function enterDemo() {
      view.demo = true;
      demoData = createDemoData(Date.now());
      view.expandedAgent = '';
      view.expandedChild = '';
      tick(true);
    }

    function exitDemo() {
      view.demo = false;
      demoData = null;
      view.expandedAgent = '';
      view.expandedChild = '';
      tick(true);
      if (view.tab === 'nested') scheduleNestedRefresh(true);
    }

    function toggleAgent(id) {
      view.expandedAgent = view.expandedAgent === id ? '' : id;
      var scrollTop = refs.body.scrollTop;
      tick(true);
      refs.body.scrollTop = Math.min(scrollTop, refs.body.scrollHeight);
    }

    function toggleChild(id) {
      view.expandedChild = view.expandedChild === id ? '' : id;
      var scrollTop = refs.body.scrollTop;
      tick(true);
      refs.body.scrollTop = Math.min(scrollTop, refs.body.scrollHeight);
    }

    function focusFromFlow(kind, id) {
      if (!id) return;
      if (kind === 'agent') view.expandedAgent = id;
      else view.expandedChild = id;
      tick(true);
      var listEl = kind === 'agent' ? refs.agentsList : refs.nestedTree;
      var attr = kind === 'agent' ? 'data-cb-agent-card' : 'data-cb-child-card';
      var cards = listEl.querySelectorAll('[' + attr + ']');
      for (var i = 0; i < cards.length; i++) {
        if (cards[i].getAttribute(attr) === id) {
          if (cards[i].scrollIntoView) cards[i].scrollIntoView({ block: 'nearest', behavior: 'smooth' });
          break;
        }
      }
    }

    function openChild(btn) {
      if (!btn || view.demo || btn.disabled) return;
      var id = btn.getAttribute('data-cb-open');
      if (!id) return;
      var parentId = btn.getAttribute('data-cb-parent') || '';
      var opener = window.YanNestedPanels && window.YanNestedPanels.open;
      if (typeof opener !== 'function') {
        refs.footNote.textContent = '当前版本请在内置嵌套会话入口打开该子会话';
        return;
      }
      btn.disabled = true;
      Promise.resolve().then(function () {
        return opener(id, parentId || undefined);
      }).then(function () {
        if (typeof api.close === 'function') api.close();
      }).catch(function (err) {
        btn.disabled = false;
        refs.footNote.textContent = '打开子会话失败：' + String((err && err.message) || err || '请稍后重试');
      });
    }

    // ── 嵌套子会话节点拖拽排序（吸附归位 + 只调整面板显示顺序） ──
    function removeDragListeners() {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerCancel);
      window.removeEventListener('blur', onDragWindowBlur);
    }

    function activateDrag(ds) {
      var rects = ds.nodes.map(function (node) { return node.getBoundingClientRect(); });
      ds.rects = rects;
      ds.startTop = rects[ds.fromIndex].top;
      ds.step = rects.length > 1
        ? (rects[rects.length - 1].top - rects[0].top) / (rects.length - 1)
        : rects[0].height + 6;
      if (!ds.step || ds.step <= 0) ds.step = rects[0].height + 6;
      ds.minDelta = rects[0].top - ds.startTop;
      ds.maxDelta = rects[rects.length - 1].top - ds.startTop;
      ds.active = true;
      ds.nodes.forEach(function (node) {
        node.style.transition = '';
        node.style.transform = '';
      });
      ds.button.style.transition = 'none';
      ds.container.classList.add('is-sorting');
      ds.button.classList.add('is-dragging');
    }

    function cancelDrag() {
      var ds = dragState;
      dragState = null;
      removeDragListeners();
      clearTimeout(dragCommitTimer);
      dragCommitTimer = 0;
      if (!ds) return;
      if (ds.nodes) {
        ds.nodes.forEach(function (node) {
          node.style.transition = '';
          node.style.transform = '';
        });
      }
      if (ds.container) ds.container.classList.remove('is-sorting');
      if (ds.button) ds.button.classList.remove('is-dragging');
    }

    function onPointerDown(event) {
      if (event.button != null && event.button !== 0) return;
      if (dragState) return;
      var target = event.target;
      if (target && !target.closest) target = target.parentElement;
      if (!target || !target.closest) return;
      var btn = target.closest('.cb-flow-node[data-cb-flow-child]');
      if (!btn || !root.contains(btn)) return;
      var container = btn.parentElement;
      if (!container) return;
      var nodes = [];
      for (var i = 0; i < container.children.length; i++) {
        var node = container.children[i];
        if (node.classList && node.classList.contains('cb-flow-node') && node.hasAttribute('data-cb-flow-child')) nodes.push(node);
      }
      if (nodes.length < 2) return;
      dragState = {
        pointerId: event.pointerId,
        startX: event.clientX,
        startY: event.clientY,
        active: false,
        settling: false,
        button: btn,
        container: container,
        nodes: nodes,
        fromIndex: nodes.indexOf(btn),
        toIndex: nodes.indexOf(btn),
        parentId: btn.getAttribute('data-cb-parent') || '',
        movedId: btn.getAttribute('data-cb-flow-child') || ''
      };
      window.addEventListener('pointermove', onPointerMove, { passive: false });
      window.addEventListener('pointerup', onPointerUp);
      window.addEventListener('pointercancel', onPointerCancel);
      window.addEventListener('blur', onDragWindowBlur);
    }

    function onPointerMove(event) {
      var ds = dragState;
      if (!ds || event.pointerId !== ds.pointerId) return;
      var dx = event.clientX - ds.startX;
      var dy = event.clientY - ds.startY;
      if (!ds.active) {
        if (Math.abs(dx) < 5 && Math.abs(dy) < 5) return;
        activateDrag(ds);
      }
      if (!ds.active) return;
      event.preventDefault();
      var clamped = Math.max(ds.minDelta, Math.min(ds.maxDelta, dy));
      ds.button.style.transform = 'translate3d(0,' + clamped.toFixed(1) + 'px,0) scale(1.02)';
      var desired = Math.round((ds.startTop + clamped - ds.rects[0].top) / ds.step);
      desired = Math.max(0, Math.min(ds.nodes.length - 1, desired));
      if (desired !== ds.toIndex) {
        ds.toIndex = desired;
        for (var i = 0; i < ds.nodes.length; i++) {
          var node = ds.nodes[i];
          if (node === ds.button) continue;
          var shift = 0;
          if (ds.fromIndex < desired && i > ds.fromIndex && i <= desired) shift = -ds.step;
          else if (desired < ds.fromIndex && i >= desired && i < ds.fromIndex) shift = ds.step;
          node.style.transform = shift ? 'translate3d(0,' + shift.toFixed(1) + 'px,0)' : '';
        }
      }
    }

    function onPointerUp(event) {
      var ds = dragState;
      if (!ds || event.pointerId !== ds.pointerId) return;
      removeDragListeners();
      if (!ds.active) {
        dragState = null;
        return;
      }
      event.preventDefault();
      ds.active = false;
      ds.settling = true;
      suppressClickUntil = Date.now() + 420;
      var targetDelta = (ds.toIndex - ds.fromIndex) * ds.step;
      ds.button.style.transition = 'transform 0.18s cubic-bezier(0.2, 0.8, 0.2, 1)';
      ds.button.style.transform = 'translate3d(0,' + targetDelta.toFixed(1) + 'px,0) scale(1)';
      var movedFrom = ds.fromIndex;
      var movedTo = ds.toIndex;
      var order = ds.nodes.map(function (node) { return node.getAttribute('data-cb-flow-child') || ''; }).filter(Boolean);
      var movedId = order.splice(movedFrom, 1)[0];
      order.splice(movedTo, 0, movedId);
      ds.movedId = movedId;

      dragCommitTimer = window.setTimeout(function () {
        dragCommitTimer = 0;
        if (destroyed) {
          dragState = null;
          return;
        }
        var pid = ds.parentId || currentNestedParentId();
        var changed = movedFrom !== movedTo;
        if (changed && pid && movedId) {
          childOrder[pid] = order;
          saveChildOrder();
        }
        ds.nodes.forEach(function (node) {
          node.style.transition = '';
          node.style.transform = '';
        });
        ds.container.classList.remove('is-sorting');
        ds.button.classList.remove('is-dragging');
        dragState = null;
        if (changed) showNotice('已调整显示顺序：第 ' + (movedTo + 1) + ' 位 · 序号已重排（仅面板）', 3200);
        tick(true);
        if (changed) {
          var nowNodes = root.querySelectorAll('.cb-flow-nodes [data-cb-flow-child]');
          for (var i = 0; i < nowNodes.length; i++) {
            if (nowNodes[i].getAttribute('data-cb-flow-child') === movedId) {
              (function (nodeEl) {
                nodeEl.classList.add('is-snapped');
                window.setTimeout(function () {
                  try { nodeEl.classList.remove('is-snapped'); } catch (err) { /* ignore */ }
                }, 540);
              })(nowNodes[i]);
              break;
            }
          }
        }
      }, 190);
    }

    function onPointerCancel() {
      cancelDrag();
    }

    function onDragWindowBlur() {
      if (!dragState) return;
      cancelDrag();
      suppressClickUntil = Date.now() + 200;
    }

    function onClick(event) {
      if (Date.now() < suppressClickUntil) return;
      var target = event.target;
      if (target && !target.closest) target = target.parentElement;
      if (!target || !target.closest) return;
      var hit;
      hit = target.closest('[data-cb-level]');
      if (hit) { applyReasonLevel(hit.getAttribute('data-cb-level')); return; }
      hit = target.closest('[data-cb-reason-scope]');
      if (hit) { setReasonScope(hit.getAttribute('data-cb-reason-scope')); return; }
      hit = target.closest('[data-cb-tab]');
      if (hit) { setTab(hit.getAttribute('data-cb-tab')); return; }
      hit = target.closest('[data-cb-demo-exit]');
      if (hit) { exitDemo(); return; }
      hit = target.closest('[data-cb-demo]');
      if (hit) { enterDemo(); return; }
      hit = target.closest('[data-cb-open]');
      if (hit) { openChild(hit); return; }
      hit = target.closest('[data-cb-flow-agent]');
      if (hit) { focusFromFlow('agent', hit.getAttribute('data-cb-flow-agent')); return; }
      hit = target.closest('[data-cb-flow-child]');
      if (hit) { focusFromFlow('child', hit.getAttribute('data-cb-flow-child')); return; }
      hit = target.closest('[data-cb-toggle-agent]');
      if (hit) { toggleAgent(hit.getAttribute('data-cb-toggle-agent')); return; }
      hit = target.closest('[data-cb-toggle-child]');
      if (hit) { toggleChild(hit.getAttribute('data-cb-toggle-child')); return; }
    }

    function onKeydown(event) {
      var target = event.target;
      if (!target || !target.closest) return;
      var tabBtn = target.closest('.cb-tab');
      if (!tabBtn) return;
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
      event.preventDefault();
      var tabs = Array.prototype.slice.call(root.querySelectorAll('[data-cb-tab]'));
      var index = tabs.indexOf(tabBtn);
      if (index < 0) return;
      var next = tabs[(index + (event.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length];
      setTab(next.getAttribute('data-cb-tab'));
      next.focus();
    }

    function cleanup() {
      if (destroyed) return;
      destroyed = true;
      window.clearInterval(pollTimer);
      window.clearTimeout(soonTimer);
      window.clearTimeout(noticeTimer);
      disposers.forEach(function (off) {
        try { off(); } catch (err) { /* ignore */ }
      });
      disposers = [];
      root.removeEventListener('click', onClick);
      root.removeEventListener('keydown', onKeydown);
      root.removeEventListener('pointerdown', onPointerDown);
      if (dragState) cancelDrag();
      window.clearTimeout(dragCommitTimer);
      dragCommitTimer = 0;
      if (window.__yanCollabBoard && window.__yanCollabBoard.cleanup === cleanup) window.__yanCollabBoard = null;
    }

    root.addEventListener('click', onClick);
    root.addEventListener('keydown', onKeydown);
    root.addEventListener('pointerdown', onPointerDown);

    if (typeof YAN.onNestedChanged === 'function') {
      var offNested = YAN.onNestedChanged(function (detail) {
        if (destroyed || view.demo) return;
        if (detail && detail.live) return;
        scheduleSoon(60);
      });
      if (typeof offNested === 'function') disposers.push(offNested);
    }
    if (typeof YAN.onOpenCodeEventBatch === 'function') {
      var offBatch = YAN.onOpenCodeEventBatch(function (detail) {
        if (destroyed || view.demo) return;
        var events = detail && detail.events;
        if (!Array.isArray(events)) return;
        for (var i = 0; i < events.length; i++) {
          var ev = events[i];
          if (ev && typeof ev.type === 'string' && ev.type.indexOf('yan.subagent') === 0) {
            scheduleSoon(40);
            break;
          }
        }
      });
      if (typeof offBatch === 'function') disposers.push(offBatch);
    }
    if (typeof YAN.onOpenCodeCompleted === 'function') {
      var offCompleted = YAN.onOpenCodeCompleted(function () {
        if (!destroyed && !view.demo) scheduleSoon(60);
      });
      if (typeof offCompleted === 'function') disposers.push(offCompleted);
    }

    window.__yanCollabBoard = { cleanup: cleanup };

    tick(true);
    pollTimer = window.setInterval(function () {
      if (!destroyed) tick(false);
    }, POLL_MS);

    return cleanup;
  }

  if (window.YanExt && typeof window.YanExt.register === 'function') {
    window.YanExt.register({
      id: EXT_ID,
      title: '协作总控',
      render: render
    });
  }
})();
