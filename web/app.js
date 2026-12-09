/* SCPro 前端：状态渲染 + scpro:// 命令发送 */

const state = {
  hosts: [],
  projects: [],
  currentHost: "",
  workspace: [],          // 工作台项目 id（全局，顺序即展示顺序）
  activeProject: "",      // 详情区当前项目
  selected: new Set(),    // 工作台里勾选待上传的项目
  running: false,
  hostQuery: "",
  projectQuery: "",
  lang: "zh",
  failed: [],
  deleteRemote: false,
  ping: {},               // {alias, ok, ms, mode, at}
};

// 项目库抽屉（右侧滑出）
const library = {
  open: false,
  query: "",
  filter: "all",          // all | added | error | norule
  selection: new Set(),
};

let panelHeight = 228;
let panelCollapsed = false;
let dragProjectId = null;

const I18N = {
  zh: {
    "app.title": "SCPro",
    "tab.hosts": "Hosts", "tab.settings": "设置",
    "remote.title": "远端目录", "remote.refresh": "刷新", "remote.close": "关闭",
    "remote.hint": "点 ✎ 重命名；只做浏览和改名，不会改动其他内容",
    "remote.loading": "读取中…", "remote.empty": "空目录",
    "remote.up": "上一层",
    "remote.rename": "重命名", "remote.renamed": "已重命名",
    "remote.rename_failed": "重命名失败",
    "ws.detail.remote_tree": "浏览远端",
    "hosts.header": "HOSTS", "hosts.search": "搜索 Host…", "hosts.settings": "Host 设置",
    "hosts.refresh": "从 ~/.ssh/config 刷新", "hosts.title": "Host 设置",
    "hosts.ignore": "忽略名单（每行一个通配模式，如 *-host）",
    "hosts.ports": "端口（留空或与原值相同表示使用 ssh_config）",
    "host.warning": "没有项目规则匹配该 Host",
    "host.password_ok": "密码已配置", "host.password_missing": "未配置密码",
    "host.no_host": "没有可用 Host",
    "host.status_online": "在线", "host.status_offline": "离线",
    "host.status_unknown": "未测试",
    "host.ping": "延迟", "host.ping_click": "点击重新测速",
    "host.ping_ms": "%s ms", "host.ping_timeout": "超时",
    "host.ping_idle": "延迟 —",
    "host.ping_tip_icmp": "ICMP 往返 %s ms",
    "host.ping_tip_tcp": "ICMP 被挡，TCP 握手 %s ms",
    "host.ping_tip_fail": "无法连通：%s",
    "host.add": "添加 Host", "host.add_title": "添加 Host",
    "host.alias": "别名", "host.alias_ph": "例如 robot-01",
    "host.hostname": "地址", "host.hostname_ph": "IP 或主机名",
    "host.user": "用户", "host.port": "端口",
    "host.delete": "删除 Host",
    "host.delete_title": "删除 Host",
    "host.delete_body": "确定从 SSH 配置中删除 %s 吗？\n会先备份为 .bak。",
    "host.add_ok": "Host 已添加", "host.delete_ok": "Host 已删除",
    "host.required": "别名、地址、用户都不能为空",
    "row.no_rule": "— 该 Host 无对应规则",
    "act.edit": "编辑…",
    "act.copy": "复制项目", "act.delete": "删除项目",
    "btn.new": "新建项目", "btn.passwords": "密码",
    "btn.test": "测试连接", "btn.run": "上传选中", "btn.run_n": "上传选中（%d）",
    "btn.test_short": "测试", "menu.more": "更多操作",
    "btn.cancel": "取消", "btn.ok": "确定", "btn.save": "保存",
    "route.local": "本地", "route.remote": "远端",
    "project.empty": "没有匹配的项目",
    "panel.output": "输出", "panel.search": "筛选日志…",
    "panel.show": "显示输出", "panel.hide": "隐藏输出",
    "filter.all": "全部", "filter.problem": "只看问题",
    "filter.progress": "只看进度", "filter.info": "只看信息",
    "panel.autoscroll": "自动滚动", "panel.logdir": "日志目录",
    "panel.clear": "清空", "panel.stop": "停止",
    "status.ready": "就绪", "status.running": "执行中 %d/%d", "status.done": "完成 %d/%d",
    "status.cancelled": "已取消 %d/%d",
    "editor.edit": "编辑项目", "editor.new": "新建项目",
    "editor.name": "项目名", "editor.src": "本地源码", "editor.remote": "远端目录名",
    "editor.remote_ph": "留空则取源码目录最后一段", "editor.browse": "选择…",
    "editor.rules": "Host 规则（按顺序匹配，第一条命中即用）",
    "editor.add": "＋ 添加", "editor.rule_match": "Host 匹配",
    "editor.rule_base": "远端基路径", "editor.rule_subdir": "子目录",
    "editor.excludes": "排除项",
    "editor.pick_src": "先选择本地源码目录", "editor.loading": "加载中…",
    "editor.empty": "（空目录）",
    "editor.delete_rule": "删除这条规则", "editor.no_template": "（不用模板）",
    "secrets.title": "SSH 密码", "secrets.show": "显示密码",
    "secrets.empty": "（未配置）",
    "settings.title": "设置", "settings.notify": "任务结束时弹托盘通知",
    "settings.autostart": "登录桌面后自动启动 SCPro",
    "settings.language": "语言", "settings.suffix": "默认目录后缀",
    "settings.delete_remote": "上传时删除远端多余文件（谨慎开启）",
    "settings.theme_select": "VS Code 主题",
    "settings.theme_follow": "跟随 VS Code",
    "settings.suffix_ph": "留空 = 当天日期，- = 不加后缀",
    "settings.reload_theme": "重新加载 VS Code 主题",
    "settings.clear_cache": "清理本地打包缓存",
    "confirm.clear_cache": "清理打包缓存",
    "confirm.clear_cache_body": "确定删除 upload_tmp 中的所有本地打包缓存吗？\n源码和远端文件不会受影响。",
    "settings.theme": "当前主题：%s",
    "toast.saved": "已保存", "toast.settings_saved": "设置已保存",
    "toast.secrets_saved": "密码已保存", "toast.hosts_saved": "Host 设置已保存",
    "toast.host_locked": "任务执行中，暂不能切换 Host",
    "toast.selection_dropped": "已取消 %d 个在当前 Host 下不可用的项目",
    "toast.save_failed": "保存失败",
    "btn.retry": "重试失败项",
    "summary.text": "成功 %d / 失败 %d / 已取消 %d",
    "confirm.upload": "确认上传", "confirm.start": "开始上传",
    "confirm.delete": "删除项目", "confirm.delete_body": "确定从 projects.yaml 删除项目 %s 吗？\n（原文件会备份为 .bak）",
    "confirm.cannot": "无法开始", "confirm.gotit": "知道了",
    "confirm.hostkey": "主机密钥已变更",
    "confirm.accept_key": "接受新密钥",
    "hostkey.unknown": "（未能识别）",
    "warn.hostkey": "Host %s 的 SSH 主机密钥和 known_hosts 里记录的不一致。\n\n新密钥指纹：\n%s\n\n常见原因：板子重刷、系统重装、IP 被另一台设备占用。\n请先确认这是你的设备。是否删除旧记录并接受新密钥？",
    "preview.none": "没有选中 Host",
    "preview.no_rule": "当前 Host %s 没有匹配规则",
    "preview.path": "当前 Host %s → %s",
    "msg.upload_body": "将 %d 个项目上传到：%s\n\n项目会逐个打包并同步，执行过程中不能切换 Host。",
    "msg.delete_on": "远端清理：已开启，将删除目标目录中本地包不存在的文件。",
    "msg.delete_off": "远端清理：未开启，目标目录中的多余文件会保留。",
    "ws.title": "工作台",
    "ws.search": "搜索工作台…",
    "ws.add": "添加项目",
    "ws.remove": "移出工作台",
    "ws.open_library": "打开项目库",
    "ws.empty_title": "工作台还是空的",
    "ws.empty_body": "从项目库挑几个常用的项目放进来",
    "ws.list_empty": "还没有项目，点右上角 ＋ 从项目库添加",
    "ws.detail.local": "本地源码",
    "ws.detail.remote": "远端路径",
    "ws.detail.rule": "匹配规则",
    "ws.detail.excludes": "排除项",
    "btn.upload_one": "上传",
    "btn.close": "关闭",
    "lib.title": "项目库",
    "lib.search": "搜索项目…",
    "lib.count": "%d 个",
    "lib.selected": "已选 %d 个",
    "lib.add_selected": "添加所选 (%d)",
    "lib.filter.all": "全部",
    "lib.filter.added": "已在工作台",
    "lib.filter.error": "有错误",
    "lib.filter.norule": "无规则",
    "toast.ws_added": "已加入工作台",
    "toast.ws_removed": "已移出工作台",
    "msg.warning_prefix": "\n\n注意：\n",
  },
  en: {
    "app.title": "SCPro",
    "tab.hosts": "Hosts", "tab.settings": "Settings",
    "remote.title": "Remote folder", "remote.refresh": "Refresh", "remote.close": "Close",
    "remote.hint": "Click ✎ to rename; browsing and renaming only",
    "remote.loading": "Loading…", "remote.empty": "Empty folder",
    "remote.up": "Up one level",
    "remote.rename": "Rename", "remote.renamed": "Renamed",
    "remote.rename_failed": "Rename failed",
    "ws.detail.remote_tree": "Browse remote",
    "hosts.header": "HOSTS", "hosts.search": "Search hosts…", "hosts.settings": "Host settings",
    "hosts.refresh": "Sync from ~/.ssh/config", "hosts.title": "Host settings",
    "hosts.ignore": "Ignore list (one glob per line, e.g. *-host)",
    "hosts.ports": "Ports (empty or unchanged = use ssh_config)",
    "host.warning": "No project rules match this Host",
    "host.password_ok": "password set", "host.password_missing": "no password",
    "host.no_host": "no Host available",
    "host.status_online": "online", "host.status_offline": "offline",
    "host.status_unknown": "unknown",
    "host.add": "Add host", "host.add_title": "Add host",
    "host.alias": "Alias", "host.alias_ph": "e.g. robot-01",
    "host.hostname": "Hostname", "host.hostname_ph": "IP or hostname",
    "host.user": "User", "host.port": "Port",
    "host.delete": "Delete host",
    "host.delete_title": "Delete host",
    "host.delete_body": "Remove %s from the SSH config?\nA .bak backup will be created.",
    "host.add_ok": "Host added", "host.delete_ok": "Host deleted",
    "host.required": "Alias, hostname and user are required",
    "row.no_rule": "— no rule for this Host",
    "act.edit": "Edit…",
    "act.copy": "Duplicate project", "act.delete": "Delete project",
    "btn.new": "New project", "btn.passwords": "Passwords",
    "btn.test": "Test connection", "btn.run": "Upload selected", "btn.run_n": "Upload selected (%d)",
    "btn.test_short": "Test", "menu.more": "More actions",
    "btn.cancel": "Cancel", "btn.ok": "OK", "btn.save": "Save",
    "route.local": "Local", "route.remote": "Remote",
    "project.empty": "No matching projects",
    "panel.output": "Output", "panel.search": "Filter log…",
    "panel.show": "Show output", "panel.hide": "Hide output",
    "filter.all": "All", "filter.problem": "Problems",
    "filter.progress": "Progress", "filter.info": "Info",
    "panel.autoscroll": "Auto-scroll", "panel.logdir": "Log folder",
    "panel.clear": "Clear", "panel.stop": "Stop",
    "status.ready": "Ready", "status.running": "Running %d/%d", "status.done": "Done %d/%d",
    "status.cancelled": "Cancelled %d/%d",
    "editor.edit": "Edit project", "editor.new": "New project",
    "editor.name": "Name", "editor.src": "Local source", "editor.remote": "Remote dir name",
    "editor.remote_ph": "Empty = last segment of the source path", "editor.browse": "Choose…",
    "editor.rules": "Host rules (first match wins)",
    "editor.add": "＋ Add", "editor.rule_match": "Host pattern",
    "editor.rule_base": "Remote base", "editor.rule_subdir": "Subdir",
    "editor.excludes": "Excludes",
    "editor.pick_src": "Pick a local source directory first", "editor.loading": "Loading…",
    "editor.empty": "(empty)",
    "editor.delete_rule": "Delete this rule", "editor.no_template": "(no template)",
    "secrets.title": "SSH passwords", "secrets.show": "Show passwords",
    "secrets.empty": "(not set)",
    "settings.title": "Settings", "settings.notify": "Notify when a run finishes",
    "settings.autostart": "Start SCPro on login",
    "settings.language": "Language", "settings.suffix": "Default dir suffix",
    "settings.delete_remote": "Delete extra remote files during upload (use with care)",
    "settings.theme_select": "VS Code theme",
    "settings.theme_follow": "Follow VS Code",
    "settings.suffix_ph": "Empty = today's date, - = no suffix",
    "settings.reload_theme": "Reload VS Code theme",
    "settings.clear_cache": "Clear local package cache",
    "confirm.clear_cache": "Clear package cache",
    "confirm.clear_cache_body": "Delete all local packages under upload_tmp?\nSource and remote files will not be affected.",
    "settings.theme": "Theme: %s",
    "toast.saved": "Saved", "toast.settings_saved": "Settings saved",
    "toast.secrets_saved": "Passwords saved", "toast.hosts_saved": "Host settings saved",
    "toast.host_locked": "Cannot switch Host while a task is running",
    "toast.save_failed": "Save failed",
    "btn.retry": "Retry failed",
    "summary.text": "%d ok / %d failed / %d cancelled",
    "confirm.upload": "Confirm upload", "confirm.start": "Start upload",
    "confirm.delete": "Delete project",
    "confirm.delete_body": "Delete project %s from projects.yaml?\n(a .bak backup is kept)",
    "confirm.cannot": "Cannot start", "confirm.gotit": "OK",
    "confirm.hostkey": "Host key changed",
    "confirm.accept_key": "Accept new key",
    "hostkey.unknown": "(unrecognized)",
    "warn.hostkey": "The SSH host key of %s does not match known_hosts.\n\nNew fingerprint:\n%s\n\nCommon causes: reflashed board, reinstalled OS, or the IP moved to another device.\nConfirm this is your device. Remove the old entry and accept the new key?",
    "preview.none": "No host selected",
    "preview.no_rule": "No rule matches Host %s",
    "preview.path": "Host %s → %s",
    "msg.upload_body": "Upload %d project(s) to: %s\n\nProjects are packed and synced one by one; the Host is locked while running.",
    "msg.delete_on": "Remote cleanup is ON: files not present in the local package will be deleted.",
    "msg.delete_off": "Remote cleanup is OFF: extra files in the destination will be preserved.",
    "ws.title": "Workspace",
    "ws.search": "Search workspace…",
    "ws.add": "Add project",
    "ws.remove": "Remove from workspace",
    "ws.open_library": "Open project library",
    "ws.empty_title": "Your workspace is empty",
    "ws.empty_body": "Pick a few projects from the library to get started",
    "ws.list_empty": "No projects yet — click ＋ to add from the library",
    "ws.detail.local": "Local source",
    "ws.detail.remote": "Remote path",
    "ws.detail.rule": "Matched rule",
    "ws.detail.excludes": "Excludes",
    "btn.upload_one": "Upload",
    "btn.close": "Close",
    "lib.title": "Project library",
    "lib.search": "Search projects…",
    "lib.count": "%d total",
    "lib.selected": "%d selected",
    "lib.add_selected": "Add selected (%d)",
    "lib.filter.all": "All",
    "lib.filter.added": "In workspace",
    "lib.filter.error": "With errors",
    "lib.filter.norule": "No rule",
    "toast.ws_added": "Added to workspace",
    "toast.ws_removed": "Removed from workspace",
    "msg.warning_prefix": "\n\nNote:\n",
  },
};

function t(key, ...args) {
  let text = (I18N[state.lang] || I18N.zh)[key] || (I18N.zh[key] || key);
  args.forEach(value => { text = text.replace(/%[sd]/, value); });
  return text;
}

function applyLanguage(lang) {
  state.lang = I18N[lang] ? lang : "zh";
  document.documentElement.lang = state.lang === "zh" ? "zh-CN" : "en";
  document.querySelectorAll("[data-i18n]").forEach(node => {
    node.textContent = t(node.dataset.i18n);
  });
  document.querySelectorAll("[data-i18n-placeholder]").forEach(node => {
    node.placeholder = t(node.dataset.i18nPlaceholder);
  });
  document.querySelectorAll("[data-i18n-title]").forEach(node => {
    node.title = t(node.dataset.i18nTitle);
  });
  if (document.getElementById("panel")) {
    document.getElementById("btn-toggle").title =
      t(panelCollapsed ? "panel.show" : "panel.hide");
  }
  document.title = t("app.title");
  if (editor && document.getElementById("ed-profile-btn")) updateTemplateButton();
  render();
  updateRunButton();
  renderPluginActs();
  pushPluginTheme();
}

function send(cmd, data) {
  const query = data === undefined
    ? ""
    : "?data=" + encodeURIComponent(JSON.stringify(data));
  window.location.href = "scpro://" + cmd + query;
}

function el(tag, cls, text) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text !== undefined) node.textContent = text;
  return node;
}

window.scproState = function (payload) {
  state.hosts = payload.hosts || [];
  state.projects = payload.projects || [];
  state.currentHost = payload.current_host || "";

  // 工作台里的项目可能已被删除：渲染前剔除失效 id
  const known = new Set(state.projects.map(project => project.id));
  const before = state.workspace.length;
  state.workspace = state.workspace.filter(id => known.has(id));

  // 上传勾选必须是「工作台 ∩ 当前 Host 可用」的子集：
  // 切到没有规则（或配置有错）的 Host 时，勾选要同步取消并告知用户，
  // 否则按钮上的数量会大于实际会上传的项目数。
  const usable = new Set(state.projects
    .filter(project => project.remote && !project.error)
    .map(project => project.id));
  const inWorkspace = new Set(state.workspace);
  const checked = state.selected.size;
  state.selected = new Set([...state.selected].filter(
    id => usable.has(id) && inWorkspace.has(id)));
  const dropped = checked - state.selected.size;

  if (!known.has(state.activeProject)) {
    state.activeProject = state.workspace[0] || "";
  }
  if (state.workspace.length !== before || dropped > 0) saveWorkspace();
  if (dropped > 0) window.scproToast(t("toast.selection_dropped", dropped));
  render();
};

const themeIcons = { folder: "", folderOpen: "", file: "" };

window.scproTheme = function (payload) {
  Object.assign(themeIcons, payload.icons || {});
  const root = document.documentElement;
  root.dataset.theme = payload.dark ? "dark" : "light";
  Object.entries(payload.colors || {}).forEach(([key, value]) => {
    root.style.setProperty("--" + key.replace(/_/g, "-"), value);
  });
  pluginState.colors = payload.colors || {};
  pluginState.dark = !!payload.dark;
  pushPluginTheme();
};

window.scproUi = function (payload) {
  if (payload && payload.panel_h) {
    panelHeight = Math.max(120, payload.panel_h);
    applyPanelHeight();
  }
  if (payload && payload.language) applyLanguage(payload.language);
  if (payload && typeof payload.delete_remote === "boolean") {
    state.deleteRemote = payload.delete_remote;
  }
  if (payload && Array.isArray(payload.selected)) {
    state.selected = new Set(payload.selected);
  }
  if (payload && Array.isArray(payload.workspace)) {
    state.workspace = payload.workspace.map(String);
  }
  if (payload && typeof payload.workspace_active === "string") {
    state.activeProject = payload.workspace_active;
  }
};

window.scproToast = function (message) {
  const toast = document.getElementById("toast");
  toast.textContent = message;
  toast.className = "toast" + (/失败|错误|ERROR/.test(message) ? " error" : "");
  clearTimeout(window.__toastTimer);
  window.__toastTimer = setTimeout(() => { toast.className = "toast hidden"; }, 3500);
};

// 实时延迟：后端每 ping_interval_ms 推一次
window.scproPing = function (payload) {
  state.ping = payload || {};
  renderPing();
};

window.scproHostKey = function (payload) {
  showConfirm(t("confirm.hostkey"),
    t("warn.hostkey", payload.alias, payload.fingerprint || t("hostkey.unknown")),
    () => send("update-host-key", {alias: payload.alias}), t("confirm.accept_key"));
};

function openAddHost() {
  if (state.running) {
    window.scproToast(t("toast.host_locked"));
    return;
  }
  document.getElementById("ha-alias").value = "";
  document.getElementById("ha-host").value = "";
  document.getElementById("ha-user").value = "robot";
  document.getElementById("ha-port").value = "22";
  document.getElementById("host-add").classList.remove("hidden");
  setTimeout(() => document.getElementById("ha-alias").focus(), 0);
}

function closeAddHost() {
  document.getElementById("host-add").classList.add("hidden");
}

function submitAddHost() {
  const value = id => document.getElementById(id).value.trim();
  const payload = {
    alias: value("ha-alias"),
    host: value("ha-host"),
    user: value("ha-user"),
    port: value("ha-port") || "22",
  };
  if (!payload.alias || !payload.host || !payload.user) {
    window.scproToast(t("host.required"));
    return;
  }
  send("add-host", payload);
}

function showConfirm(title, body, onOk, okText = t("btn.ok"), warning = "") {
  const overlay = document.getElementById("overlay");
  document.getElementById("modal-title").textContent = title;
  document.getElementById("modal-body").textContent = body;
  const warningBox = document.getElementById("modal-warning");
  warningBox.textContent = warning;
  warningBox.classList.toggle("hidden", !warning);
  document.getElementById("modal-ok").textContent = okText;
  overlay.classList.remove("hidden");
  const close = () => overlay.classList.add("hidden");
  document.getElementById("modal-cancel").onclick = close;
  document.getElementById("modal-ok").onclick = () => { close(); onOk(); };
}

const logEntries = [];
const MAX_LOG = 5000;

function classifyLog(line) {
  if (/远端清理[:：]\s*开启/.test(line)) return "danger";
  if (/\[(ERROR|失败)\]/.test(line)) return "error";
  if (/\[WARN\]/.test(line)) return "warn";
  if (/\[(OK|成功|完成)\]/.test(line)) return "ok";
  if (/\[进度\]/.test(line)) return "progress";
  if (/^\[INFO\]/.test(line)) return "info";
  if (/^\$ /.test(line)) return "cmd";
  return "normal";
}

function logClass(level) {
  return {error: "err", danger: "danger", warn: "warn", ok: "ok",
          progress: "prog", info: "info", cmd: "cmd", normal: ""}[level] || "";
}

function logMatches(entry) {
  const query = document.getElementById("log-search").value.trim().toLowerCase();
  if (query && !entry.line.toLowerCase().includes(query)) return false;
  const level = document.getElementById("log-level").value;
  if (level === "problem") {
    return ["error", "warn", "danger"].includes(entry.level);
  }
  if (level === "progress") return entry.level === "progress";
  if (level === "info") return entry.level === "info" || entry.level === "ok" || entry.level === "normal";
  return true;
}

function appendLogNode(entry, scroll = true) {
  const log = document.getElementById("log");
  const row = document.createElement("div");
  row.appendChild(el("span", "t", "[" + entry.stamp + "] "));
  const body = el("span", logClass(entry.level));
  body.textContent = entry.line;
  row.appendChild(body);
  log.appendChild(row);
  while (log.childElementCount > MAX_LOG) {
    log.removeChild(log.firstElementChild);
  }
  if (scroll && document.getElementById("log-autoscroll").checked) {
    log.scrollTop = log.scrollHeight;
  }
}

function renderLog() {
  const log = document.getElementById("log");
  log.innerHTML = "";
  logEntries.forEach(entry => {
    if (logMatches(entry)) appendLogNode(entry, false);
  });
  if (document.getElementById("log-autoscroll").checked) {
    log.scrollTop = log.scrollHeight;
  }
}

window.scproLog = function (line) {
  const entry = {
    stamp: new Date().toLocaleTimeString("zh-CN", {hour12: false}),
    line,
    level: classifyLog(line),
  };
  logEntries.push(entry);
  if (logEntries.length > MAX_LOG) logEntries.shift();
  if (logMatches(entry)) appendLogNode(entry);
  const m = line.match(/^\[进度\]\s+(.*?)\s+(\d+)%\s+(\S+)\s+(.*)$/);
  if (m) {
    document.getElementById("status-progress").textContent =
      m[1] + "  " + m[2] + "%  " + m[3];
  }
  if (entry.level === "error") {
    document.getElementById("status-dot").className = "dot fail";
  }
};

window.scproStatus = function (st) {
  const text = document.getElementById("status-text");
  const dot = document.getElementById("status-dot");
  if (st.state === "running") {
    document.getElementById("run-summary").classList.add("hidden");
    dot.className = "dot busy";
    text.textContent = t("status.running", st.done, st.total);
    setRunning(true);
  } else if (st.state === "done") {
    dot.className = "dot";
    text.textContent = t("status.done", st.done, st.total);
    document.getElementById("status-progress").textContent = "";
    setRunning(false);
  } else if (st.state === "cancelled") {
    dot.className = "dot fail";
    text.textContent = t("status.cancelled", st.done, st.total);
    document.getElementById("status-progress").textContent = "";
    setRunning(false);
  } else {
    dot.className = "dot";
    text.textContent = t("status.ready");
  }
};

window.scproSummary = function (payload) {
  const bar = document.getElementById("run-summary");
  if (!payload.fail && !payload.cancelled) {
    state.failed = [];
    bar.classList.add("hidden");
    return;
  }
  state.failed = payload.failed || [];
  document.getElementById("run-summary-text").textContent =
    t("summary.text", payload.ok, payload.fail, payload.cancelled || 0);
  document.getElementById("btn-retry-failed").disabled = state.failed.length === 0;
  bar.classList.remove("hidden");
};

function setRunning(running) {
  state.running = running;
  document.getElementById("btn-run").disabled = running;
  document.getElementById("btn-stop").disabled = !running;
  // 任务状态变化后同步刷新项目操作，避免按钮停留在任务执行期间的禁用状态。
  render();
}

// 延迟分档：<30ms 绿，<100ms 黄，其余红；测不通显示“超时”
function renderPing() {
  const node = document.getElementById("host-ping");
  const ping = state.ping || {};
  node.className = "host-ping";
  if (!state.currentHost) {
    node.textContent = "—";
    node.title = "";
    return;
  }
  if (ping.pending) {
    node.textContent = "…";
    node.title = t("host.ping_click");
    return;
  }
  if (ping.alias && ping.alias !== state.currentHost) {
    node.textContent = "—";
    node.title = t("host.ping_click");
    return;
  }
  if (!ping.ok) {
    if (ping.ms === undefined && !ping.error) {
      node.textContent = "—";
      node.title = t("host.ping_click");
      return;
    }
    node.classList.add("fail");
    node.textContent = t("host.ping_timeout");
    node.title = t("host.ping_tip_fail", ping.error || "") + "  ·  " + t("host.ping_click");
    return;
  }
  if (ping.ms === undefined) {
    node.textContent = "—";
    node.title = t("host.ping_click");
    return;
  }
  const ms = Number(ping.ms);
  node.textContent = t("host.ping_ms", ms < 10 ? ms.toFixed(1) : Math.round(ms));
  node.classList.add(ms < 30 ? "good" : ms < 100 ? "fair" : "slow");
  node.title = (ping.mode === "tcp"
    ? t("host.ping_tip_tcp", ms.toFixed(1))
    : t("host.ping_tip_icmp", ms.toFixed(1))) + "  ·  " + t("host.ping_click");
}

function render() {
  closeContextMenu();
  renderPing();
  const host = state.hosts.find(h => h.alias === state.currentHost) || {};
  document.getElementById("host-name").textContent = state.currentHost || "—";
  document.getElementById("host-conn").textContent = host.user
    ? host.user + "@" + host.host + ":" + host.port
    : t("host.no_host");
  const auth = document.getElementById("host-auth");
  auth.classList.toggle("configured", !!host.password);
  auth.classList.toggle("missing", !!host.user && !host.password);
  auth.style.visibility = host.user ? "visible" : "hidden";
  auth.title = host.password ? t("host.password_ok") : t("host.password_missing");
  const hostStatus = host.status || "unknown";
  document.getElementById("host-dot").className =
    "dot" + (host.alias ? " " + hostStatus : "");
  document.getElementById("status-host").textContent = state.currentHost || "";
  const matched = state.projects.filter(p => p.remote).length;
  document.getElementById("host-warning").classList.toggle("hidden", matched > 0);

  const list = document.getElementById("host-list");
  list.innerHTML = "";
  const query = state.hostQuery.trim().toLowerCase();
  state.hosts.filter(h => !query || h.alias.toLowerCase().includes(query)).forEach(h => {
    const row = el("div", "host" + (h.alias === state.currentHost ? " active" : ""));
    const status = h.status || "unknown";
    row.title = t("host.status_" + status) + "  ·  "
      + (h.password ? t("host.password_ok") : t("host.password_missing"));
    row.appendChild(el("span", "dot " + status));
    row.appendChild(el("span", "name", h.alias));
    row.appendChild(el("span", "meta", h.port));
    const remove = el("button", "host-del", "×");
    remove.title = t("host.delete");
    remove.onclick = (event) => {
      event.stopPropagation();
      showConfirm(t("host.delete_title"), t("host.delete_body", h.alias),
                  () => send("delete-host", {alias: h.alias}), t("host.delete"));
    };
    row.appendChild(remove);
    row.onclick = () => {
      if (state.running) {
        window.scproToast(t("toast.host_locked"));
        return;
      }
      send("set-host", {host: h.alias});
    };
    list.appendChild(row);
  });

  renderWorkspace();
  renderLibrary();
  updateRunButton();
}

/* ---------------- 工作台 ---------------- */
function workspaceProjects() {
  const byId = new Map(state.projects.map(project => [project.id, project]));
  return state.workspace.map(id => byId.get(id)).filter(Boolean);
}

function projectUsable(project) {
  return !!project && !!project.remote && !project.error;
}

function renderWorkspace() {
  const items = workspaceProjects();
  document.getElementById("ws-count").textContent =
    items.length + "/" + state.projects.length;
  const box = document.getElementById("ws-items");
  box.innerHTML = "";
  const query = state.projectQuery.trim().toLowerCase();
  const visible = items.filter(project => {
    if (!query) return true;
    return [project.id, project.remote, project.local_src, project.error]
      .some(value => String(value || "").toLowerCase().includes(query));
  });
  visible.forEach(project => box.appendChild(workspaceRow(project)));
  if (!items.length) {
    box.appendChild(el("div", "ws-hint", t("ws.list_empty")));
  } else if (!visible.length) {
    box.appendChild(el("div", "ws-hint", t("project.empty")));
  }
  renderDetail();
}

function workspaceRow(project) {
  const usable = projectUsable(project);
  const row = el("div", "ws-row"
    + (project.id === state.activeProject ? " active" : "")
    + (usable ? "" : " disabled"));
  const check = document.createElement("input");
  check.type = "checkbox";
  check.checked = state.selected.has(project.id);
  check.disabled = !usable && !check.checked;
  check.onclick = event => event.stopPropagation();
  check.onchange = () => {
    if (check.checked) state.selected.add(project.id);
    else state.selected.delete(project.id);
    saveWorkspace();
    updateRunButton();
  };
  row.appendChild(check);
  row.appendChild(el("span", "dot " + (project.error ? "error"
    : project.remote ? "online" : "unknown")));
  row.appendChild(el("span", "ws-name", project.id));
  row.title = project.error || project.remote || t("row.no_rule");
  row.onclick = () => {
    state.activeProject = project.id;
    saveWorkspace();
    renderWorkspace();
  };
  row.draggable = !state.running && !state.projectQuery;
  row.ondragstart = event => {
    dragProjectId = project.id;
    event.dataTransfer.effectAllowed = "move";
    event.dataTransfer.setData("text/plain", project.id);
    row.classList.add("dragging");
  };
  row.ondragover = event => {
    if (dragProjectId && dragProjectId !== project.id) {
      event.preventDefault();
      row.classList.add("drag-over");
    }
  };
  row.ondragleave = () => row.classList.remove("drag-over");
  row.ondrop = event => {
    if (!dragProjectId || dragProjectId === project.id) return;
    event.preventDefault();
    row.classList.remove("drag-over");
    const order = state.workspace.filter(id => id !== dragProjectId);
    order.splice(order.indexOf(project.id), 0, dragProjectId);
    dragProjectId = null;
    state.workspace = order;
    saveWorkspace();
    renderWorkspace();
  };
  row.ondragend = () => {
    dragProjectId = null;
    document.querySelectorAll(".dragging,.drag-over").forEach(node => {
      node.classList.remove("dragging");
      node.classList.remove("drag-over");
    });
  };
  return row;
}

function detailField(label, value, danger = false) {
  const row = el("div", "field");
  row.appendChild(el("span", "field-label", label));
  const code = el("code", "field-value" + (danger ? " danger-text" : ""), value);
  code.title = value;
  row.appendChild(code);
  return row;
}

function renderDetail() {
  const empty = document.getElementById("ws-empty");
  const body = document.getElementById("ws-detail");
  const items = workspaceProjects();
  const project = items.find(item => item.id === state.activeProject)
    || items[0] || null;
  if (!project) {
    state.activeProject = "";
    empty.classList.remove("hidden");
    body.classList.add("hidden");
    return;
  }
  state.activeProject = project.id;
  empty.classList.add("hidden");
  body.classList.remove("hidden");
  body.innerHTML = "";

  const head = el("div", "detail-head");
  head.appendChild(el("span", "detail-title", project.id));
  head.appendChild(el("span", "dot " + (project.error ? "error"
    : project.remote ? "online" : "unknown")));
  const more = el("button", "icon", "⋯");
  more.title = t("menu.more");
  more.disabled = state.running;
  more.onclick = event => {
    event.stopPropagation();
    openContextMenu(more, [
      {label: t("act.copy"), action: () => send("copy-project", {name: project.id})},
      {
        label: t("act.delete"),
        danger: true,
        action: () => showConfirm(
          t("confirm.delete"), t("confirm.delete_body", project.id),
          () => send("delete-project", {name: project.id}), t("confirm.delete")),
      },
    ]);
  };
  head.appendChild(more);
  body.appendChild(head);

  const fields = el("div", "detail-fields");
  fields.appendChild(detailField(t("ws.detail.local"),
    project.local_abs || project.local_src || "—"));
  fields.appendChild(detailField(t("ws.detail.remote"),
    project.error || project.remote || t("row.no_rule"),
    !!project.error || !project.remote));
  const rule = project.rule;
  fields.appendChild(detailField(t("ws.detail.rule"), rule
    ? rule.match + "  →  " + rule.base
      + (rule.subdir && rule.subdir !== "." ? " / " + rule.subdir : "")
    : t("row.no_rule")));
  const excludes = project.excludes || [];
  fields.appendChild(detailField(t("ws.detail.excludes"),
    excludes.length ? excludes.join("  ") : "—"));
  body.appendChild(fields);

  const actions = el("div", "detail-actions");
  const upload = el("button", "btn primary", t("btn.upload_one"));
  upload.disabled = state.running || !projectUsable(project);
  upload.onclick = () => send("preflight", {projects: [project.id]});
  const edit = el("button", "btn", t("act.edit"));
  edit.disabled = state.running;
  edit.onclick = () => send("edit-project", {name: project.id});
  const remove = el("button", "btn", t("ws.remove"));
  remove.disabled = state.running;
  remove.onclick = () => removeFromWorkspace(project.id);
  actions.appendChild(upload);
  const browse = el("button", "btn", t("ws.detail.remote_tree"));
  browse.disabled = state.running || !projectUsable(project);
  browse.onclick = () => openRemote(project.id);
  actions.appendChild(browse);
  actions.appendChild(edit);
  actions.appendChild(remove);
  body.appendChild(actions);
}

/* ---------------- 项目库抽屉 ---------------- */
const LIBRARY_FILTERS = [
  ["all", "lib.filter.all"],
  ["added", "lib.filter.added"],
  ["error", "lib.filter.error"],
  ["norule", "lib.filter.norule"],
];

// 卡片只保留远端路径的最后两段（子目录 + 项目名），
// 前面的 /home/robot/px_robot_code 之类是所有项目共有的前缀，没有信息量。
function shortRemote(project) {
  if (!project.remote) return project.error || t("row.no_rule");
  const parts = project.remote.split("/").filter(Boolean);
  return (parts.length > 2 ? "…/" : "/") + parts.slice(-2).join("/") + "/";
}

function renderLibrary() {
  if (!library.open) return;
  document.getElementById("lib-total").textContent =
    t("lib.count", state.projects.length);

  const filters = document.getElementById("lib-filters");
  filters.innerHTML = "";
  LIBRARY_FILTERS.forEach(([key, label]) => {
    const chip = el("button", "chip" + (library.filter === key ? " active" : ""),
                    t(label));
    chip.onclick = () => { library.filter = key; renderLibrary(); };
    filters.appendChild(chip);
  });

  const grid = document.getElementById("lib-grid");
  grid.innerHTML = "";
  const query = library.query.trim().toLowerCase();
  const added = new Set(state.workspace);
  const list = state.projects.filter(project => {
    if (query) {
      const hit = [project.id, project.remote, project.local_src, project.error]
        .some(value => String(value || "").toLowerCase().includes(query));
      if (!hit) return false;
    }
    if (library.filter === "added") return added.has(project.id);
    if (library.filter === "error") return !!project.error;
    if (library.filter === "norule") return !project.remote;
    return true;
  });
  list.forEach(project => {
    grid.appendChild(libraryCard(project, added.has(project.id)));
  });
  if (!list.length) grid.appendChild(el("div", "ws-hint", t("project.empty")));
  updateLibraryFooter();
}

function libraryCard(project, isAdded) {
  const usable = projectUsable(project);
  const card = el("div", "lib-card"
    + (isAdded ? " added" : "")
    + (library.selection.has(project.id) ? " selected" : "")
    + (usable ? "" : " disabled"));
  const head = el("div", "lib-card-head");
  head.appendChild(el("span", "lib-name", project.id));
  const toggle = el("button", "lib-toggle", isAdded ? "✓" : "＋");
  toggle.title = isAdded ? t("ws.remove") : t("ws.add");
  toggle.disabled = !usable && !isAdded;
  toggle.onclick = event => {
    event.stopPropagation();
    toggleWorkspace(project.id);
  };
  head.appendChild(toggle);
  card.appendChild(head);
  const path = el("div", "lib-path", shortRemote(project));
  path.title = project.remote || shortRemote(project);
  card.appendChild(path);
  const meta = el("div", "lib-meta");
  meta.appendChild(el("span", "dot " + (project.error ? "error"
    : project.remote ? "online" : "unknown")));
  meta.appendChild(el("span", "", project.error
    || (project.remote ? (project.match || t("host.status_online"))
                       : t("row.no_rule"))));
  card.appendChild(meta);
  card.onclick = () => {
    // 不可用项目加不进工作台，别让它在选择区里攒着
    if (!usable) return;
    if (library.selection.has(project.id)) library.selection.delete(project.id);
    else library.selection.add(project.id);
    renderLibrary();
  };
  card.ondblclick = () => {
    if (isAdded || !usable) return;
    addToWorkspace(project.id);
    closeLibrary();
  };
  return card;
}

function updateLibraryFooter() {
  const count = library.selection.size;
  document.getElementById("lib-selected-count").textContent =
    count ? t("lib.selected", count) : "";
  const add = document.getElementById("lib-add");
  add.textContent = t("lib.add_selected", count);
  add.disabled = count === 0;
}

/* ---------------- 远端目录浏览 ---------------- */
const remote = {
  open: false,
  project: "",
  root: "",
  nodes: new Map(),      // path -> {loading, entries, error}
  expanded: new Set(),
  editing: "",           // 正在重命名的完整路径
  pending: new Map(),    // 请求 id -> 目录
  seq: 0,
};

function formatSize(bytes) {
  if (!bytes) return "0 B";
  const units = ["B", "KB", "MB", "GB"];
  let value = bytes;
  let index = 0;
  while (value >= 1024 && index < units.length - 1) {
    value /= 1024;
    index += 1;
  }
  return (index === 0 ? value : value.toFixed(1)) + " " + units[index];
}

function openRemote(projectId) {
  const project = state.projects.find(item => item.id === projectId);
  if (!project || !project.remote) return;
  remote.open = true;
  remote.project = project.id;
  remote.root = project.remote.replace(/\/+$/, "") || "/";
  remote.nodes.clear();
  remote.expanded.clear();
  remote.pending.clear();
  remote.editing = "";
  document.getElementById("remote-project").textContent = project.id;
  document.getElementById("remote-path").textContent = remote.root;
  updateRemoteUp();
  const node = document.getElementById("remote");
  node.classList.remove("hidden");
  node.setAttribute("aria-hidden", "false");
  loadRemoteDir(remote.root);
}

function closeRemote() {
  remote.open = false;
  remote.editing = "";
  const node = document.getElementById("remote");
  node.classList.add("hidden");
  node.setAttribute("aria-hidden", "true");
}

function remoteIcon(entry, expanded) {
  const src = entry.dir
    ? (expanded ? (themeIcons.folderOpen || themeIcons.folder) : themeIcons.folder)
    : themeIcons.file;
  if (src) {
    const img = document.createElement("img");
    img.className = "ico";
    img.src = src;
    img.alt = "";
    return img;
  }
  const name = entry.dir
    ? (expanded ? "folder-opened" : "folder")
    : (entry.link ? "file-symlink-file" : "file");
  return el("span", "ico codicon codicon-" + name);
}

function parentPath(path) {
  const clean = path.replace(/\/+$/, "");
  if (!clean) return "/";
  const index = clean.lastIndexOf("/");
  return index <= 0 ? "/" : clean.slice(0, index);
}

function updateRemoteUp() {
  document.getElementById("remote-up").disabled = remote.root === "/";
}

function remoteUp() {
  if (!remote.open) return;
  const parent = parentPath(remote.root);
  if (parent === remote.root) return;
  remote.root = parent;
  remote.nodes.clear();
  remote.expanded.clear();
  remote.editing = "";
  document.getElementById("remote-path").textContent = remote.root;
  updateRemoteUp();
  loadRemoteDir(remote.root);
}

function loadRemoteDir(path) {
  remote.nodes.set(path, {loading: true, entries: [], error: ""});
  renderRemoteTree();
  const req = "r" + (++remote.seq);
  remote.pending.set(req, path);
  send("remote-list", {req, path});
}

function renderRemoteTree() {
  const box = document.getElementById("remote-tree");
  box.innerHTML = "";
  if (!remote.open) return;
  renderRemoteLevel(box, remote.root, 0);
}

function renderRemoteLevel(box, path, depth) {
  const node = remote.nodes.get(path);
  if (!node || node.loading) {
    box.appendChild(el("div", "tree-empty", t("remote.loading")));
    return;
  }
  if (node.error) {
    box.appendChild(el("div", "tree-empty tree-error", node.error));
    return;
  }
  if (!node.entries.length) {
    box.appendChild(el("div", "tree-empty", t("remote.empty")));
    return;
  }
  node.entries.forEach(entry => {
    const full = path.replace(/\/+$/, "") + "/" + entry.name;
    const row = el("div", "remote-row");
    row.style.paddingLeft = (10 + depth * 16) + "px";
    const exp = el("span", "exp",
      entry.dir ? (remote.expanded.has(full) ? "▾" : "▸") : "");
    if (entry.dir) {
      exp.onclick = () => {
        if (remote.expanded.has(full)) {
          remote.expanded.delete(full);
        } else {
          remote.expanded.add(full);
          if (!remote.nodes.has(full)) loadRemoteDir(full);
        }
        renderRemoteTree();
      };
    }
    row.appendChild(exp);
    row.appendChild(remoteIcon(entry, remote.expanded.has(full)));

    if (remote.editing === full) {
      const input = document.createElement("input");
      input.className = "remote-input";
      input.value = entry.name;
      input.onkeydown = event => {
        if (event.key === "Enter") {
          event.preventDefault();
          commitRemoteRename(path, entry.name, input.value.trim());
        } else if (event.key === "Escape") {
          event.stopPropagation();
          remote.editing = "";
          renderRemoteTree();
        }
      };
      input.onblur = () => {
        if (remote.editing === full) {
          remote.editing = "";
          renderRemoteTree();
        }
      };
      row.appendChild(input);
      box.appendChild(row);
      setTimeout(() => { input.focus(); input.select(); }, 0);
      return;
    }

    row.appendChild(el("span", "name", entry.name + (entry.dir ? "/" : "")));
    row.appendChild(el("span", "size", entry.dir ? "" : formatSize(entry.size)));
    const rename = el("button", "icon rename", "✎");
    rename.title = t("remote.rename");
    rename.onclick = event => {
      event.stopPropagation();
      remote.editing = full;
      renderRemoteTree();
    };
    row.appendChild(rename);
    box.appendChild(row);

    if (entry.dir && remote.expanded.has(full)) {
      renderRemoteLevel(box, full, depth + 1);
    }
  });
}

function commitRemoteRename(dir, from, to) {
  if (!to || to === from) {
    remote.editing = "";
    renderRemoteTree();
    return;
  }
  const req = "n" + (++remote.seq);
  remote.pending.set(req, dir);
  send("remote-rename", {req, path: dir, from, to});
}

window.scproRemoteTree = function (payload) {
  if (!remote.open) return;
  remote.pending.delete(payload.req);
  remote.nodes.set(payload.path, {
    loading: false,
    entries: payload.entries || [],
    error: payload.error || "",
  });
  renderRemoteTree();
};

window.scproRemoteRename = function (payload) {
  const dir = remote.pending.get(payload.req);
  remote.pending.delete(payload.req);
  remote.editing = "";
  if (!payload.ok) {
    window.scproToast(payload.error || t("remote.rename_failed"));
    renderRemoteTree();
    return;
  }
  window.scproToast(t("remote.renamed"));
  if (dir) loadRemoteDir(dir);
  else renderRemoteTree();
};

function openLibrary() {
  library.open = true;
  library.selection = new Set();
  const node = document.getElementById("library");
  node.classList.remove("hidden");
  node.setAttribute("aria-hidden", "false");
  renderLibrary();
  const search = document.getElementById("lib-search");
  search.value = library.query;
  setTimeout(() => search.focus(), 0);
}

function closeLibrary() {
  library.open = false;
  library.selection = new Set();
  const node = document.getElementById("library");
  node.classList.add("hidden");
  node.setAttribute("aria-hidden", "true");
}

function addToWorkspace(id) {
  if (state.workspace.includes(id)) return;
  state.workspace.push(id);
  state.selected.add(id);
  if (!state.activeProject) state.activeProject = id;
  saveWorkspace();
  render();
  window.scproToast(t("toast.ws_added"));
}

function removeFromWorkspace(id) {
  state.workspace = state.workspace.filter(item => item !== id);
  state.selected.delete(id);
  if (state.activeProject === id) state.activeProject = state.workspace[0] || "";
  saveWorkspace();
  render();
  window.scproToast(t("toast.ws_removed"));
}

function toggleWorkspace(id) {
  if (state.workspace.includes(id)) removeFromWorkspace(id);
  else addToWorkspace(id);
  if (library.open) renderLibrary();
}

function saveWorkspace() {
  send("save-ui", {
    panel_h: panelHeight,
    workspace: state.workspace,
    workspace_active: state.activeProject,
    selected: [...state.selected],
  });
}

function updateRunButton() {
  const btn = document.getElementById("btn-run");
  btn.textContent = state.selected.size
    ? t("btn.run_n", state.selected.size)
    : t("btn.run");
  btn.disabled = state.running || state.selected.size === 0;
}

function closeContextMenu() {
  const menu = document.getElementById("context-menu");
  if (menu) menu.classList.add("hidden");
}

function openContextMenu(anchor, items) {
  const menu = document.getElementById("context-menu");
  menu.innerHTML = "";
  items.forEach(item => {
    const button = el("button", "menu-item" + (item.danger ? " danger" : ""), item.label);
    button.setAttribute("role", "menuitem");
    button.onclick = () => {
      closeContextMenu();
      item.action();
    };
    menu.appendChild(button);
  });
  menu.classList.remove("hidden");
  const rect = anchor.getBoundingClientRect();
  const menuRect = menu.getBoundingClientRect();
  const left = Math.max(8, Math.min(rect.right - menuRect.width, innerWidth - menuRect.width - 8));
  const top = Math.min(rect.bottom + 4, innerHeight - menuRect.height - 8);
  menu.style.left = left + "px";
  menu.style.top = Math.max(8, top) + "px";
}

// 输出面板只保留标题条上的一个开关：收起时整块缩成标题条本身，
// 开关始终留在原位，不需要再从活动栏放一个重复的入口。
function applyPanelHeight() {
  const head = document.getElementById("panel").querySelector(".panel-head");
  const bar = head.offsetHeight + 1;
  document.documentElement.style.setProperty(
    "--panel-h", (panelCollapsed ? bar : panelHeight) + "px");
}

function setLogPanel(visible) {
  panelCollapsed = !visible;
  const panel = document.getElementById("panel");
  panel.classList.toggle("collapsed", panelCollapsed);
  panel.setAttribute("aria-hidden", panelCollapsed ? "true" : "false");
  applyPanelHeight();
  const toggle = document.getElementById("btn-toggle");
  toggle.textContent = panelCollapsed ? "▸" : "▾";
  toggle.title = t(panelCollapsed ? "panel.show" : "panel.hide");
  toggle.setAttribute("aria-expanded", panelCollapsed ? "false" : "true");
  if (!panelCollapsed) {
    const log = panel.querySelector("#log");
    log.scrollTop = log.scrollHeight;
  }
}

function toggleHostSidebar() {
  const sidebar = document.getElementById("sidebar");
  const hostButton = document.querySelector('.act[data-view="hosts"]');
  const collapsed = sidebar.classList.toggle("collapsed");
  sidebar.setAttribute("aria-hidden", collapsed ? "true" : "false");
  hostButton.setAttribute("aria-expanded", collapsed ? "false" : "true");
  if (!collapsed) {
    const search = document.getElementById("host-search");
    search.focus();
    search.select();
  }
}

/* ---------------- 项目编辑弹层 ---------------- */
const editor = {
  oldName: "",
  profiles: [],
  profileItems: {},
  template: "",
  patterns: [],
  currentSrc: "",
  tree: {children: {}, expanded: new Set(), errors: {}},
  templateMenu: null,
};

function patternToRegex(pattern) {
  let text = pattern.replace(/[.+^${}()|[\]\\]/g, "\\$&");
  text = text.replace(/\*/g, ".*").replace(/\?/g, ".");
  return new RegExp("^" + text + "$");
}

function matchPattern(name) {
  return editor.patterns.find(p => p === name || patternToRegex(p).test(name)) || "";
}

function renderRules(targets) {
  const body = document.querySelector("#ed-rules tbody");
  body.innerHTML = "";
  (targets || []).forEach(rule => {
    const tr = document.createElement("tr");
    ["match", "base", "subdir"].forEach((key, index) => {
      const td = document.createElement("td");
      const input = document.createElement("input");
      input.dataset.key = key;
      input.value = rule[key] || (key === "subdir" ? "." : "");
      td.appendChild(input);
      tr.appendChild(td);
    });
    const td = document.createElement("td");
    const del = el("button", "mini", "✕");
    del.title = t("editor.delete_rule");
    del.onclick = () => tr.remove();
    td.appendChild(del);
    tr.appendChild(td);
    body.appendChild(tr);
  });
  body.querySelectorAll("input").forEach(input => {
    input.oninput = updatePreview;
  });
  updatePreview();
}

function collectRules() {
  return [...document.querySelectorAll("#ed-rules tbody tr")].map(tr => {
    const values = {};
    tr.querySelectorAll("input[data-key]").forEach(input => { values[input.dataset.key] = input.value.trim(); });
    return values;
  }).filter(rule => rule.match);
}

function requestDir(path) {
  if (!path) return;
  if (!(path in editor.tree.children)) editor.tree.children[path] = null;
  send("list-dir", {path});
}

window.scproDirEntries = function (payload) {
  editor.tree.children[payload.path] = payload.entries || [];
  if (payload.error) editor.tree.errors[payload.path] = payload.error;
  else delete editor.tree.errors[payload.path];
  renderTree();
};

window.scproDirChosen = function (payload) {
  if (!payload.path) return;
  const input = document.getElementById("ed-src");
  input.value = payload.path;
  editor.currentSrc = payload.path;
  editor.tree = {children: {}, expanded: new Set(), errors: {}};
  if (payload.tree && payload.tree.path === payload.path) {
    editor.tree.children[payload.path] = payload.tree.entries || [];
    if (payload.tree.error) editor.tree.errors[payload.path] = payload.tree.error;
  } else {
    requestDir(editor.currentSrc);
  }
  renderTree();
};

function templateLabel(value) {
  return value || t("editor.no_template");
}

function updateTemplateButton() {
  const button = document.getElementById("ed-profile-btn");
  if (!button) return;
  button.textContent = templateLabel(editor.template) + " ▾";
  button.title = t("editor.excludes");
  button.onclick = () => {
    const items = [{label: t("editor.no_template"),
                    action: () => applyTemplate("")}];
    editor.profiles.forEach(name => {
      items.push({label: name, action: () => applyTemplate(name)});
    });
    openContextMenu(button, items);
  };
}

function applyTemplate(value) {
  editor.template = value;
  editor.patterns = (editor.profileItems[value] || []).slice();
  updateTemplateButton();
  renderTree();
}

function toggleExclude(name, checked) {
  if (checked) {
    if (!matchPattern(name)) editor.patterns.push(name);
  } else {
    editor.patterns = editor.patterns.filter(p => p !== name && !patternToRegex(p).test(name));
  }
  renderTree();
}

function updatePreview() {
  const host = state.currentHost;
  const rules = collectRules();
  const src = document.getElementById("ed-src").value.trim();
  const remote = document.getElementById("ed-remote").value.trim()
    || src.split("/").filter(Boolean).pop() || "";
  let text = "";
  if (!host) {
    text = t("preview.none");
  } else {
    const rule = rules.find(r => r.match && patternToRegex(r.match).test(host));
    if (!rule) {
      text = t("preview.no_rule", host);
    } else {
      const sub = rule.subdir && rule.subdir !== "." ? rule.subdir.replace(/\/$/, "") + "/" : "";
      text = t("preview.path", host,
        rule.base.replace(/\/$/, "") + "/" + sub + remote + "/");
    }
  }
  document.getElementById("ed-preview").textContent = text;
}

function toggleDir(path) {
  if (editor.tree.expanded.has(path)) {
    editor.tree.expanded.delete(path);
  } else {
    editor.tree.expanded.add(path);
    requestDir(path);
  }
  renderTree();
}

function renderTree() {
  const box = document.getElementById("ed-tree");
  box.innerHTML = "";
  if (!editor.currentSrc) {
    box.appendChild(el("div", "tree-empty", t("editor.pick_src")));
    return;
  }
  if (editor.tree.errors[editor.currentSrc]) {
    box.appendChild(el("div", "tree-empty tree-error", editor.tree.errors[editor.currentSrc]));
    return;
  }
  if (editor.tree.children[editor.currentSrc] == null) {
    box.appendChild(el("div", "tree-empty", t("editor.loading")));
    return;
  }
  renderLevel(box, editor.currentSrc, 0);
}

function renderLevel(box, base, depth, ancestorExcluded = false) {
  const entries = editor.tree.children[base] || [];
  if (!entries.length && depth === 0) {
    box.appendChild(el("div", "tree-empty", t("editor.empty")));
    return;
  }
  entries.forEach(entry => {
    const path = base + "/" + entry.name;
    const row = el("div", "tree-row");
    row.style.paddingLeft = (4 + depth * 14) + "px";
    const exp = el("span", "exp", entry.dir
      ? (editor.tree.expanded.has(path) ? "▾" : "▸") : "");
    if (entry.dir) exp.onclick = () => toggleDir(path);
    row.appendChild(exp);
    const cb = document.createElement("input");
    cb.type = "checkbox";
    const matched = matchPattern(entry.name);
    const excluded = !!matched || ancestorExcluded;
    cb.checked = excluded;
    cb.disabled = ancestorExcluded;
    if (excluded) row.classList.add("excluded");
    cb.onchange = () => toggleExclude(entry.name, cb.checked);
    row.appendChild(cb);
    row.appendChild(el("span", "", entry.name + (entry.dir ? "/" : "")));
    box.appendChild(row);
    if (entry.dir && editor.tree.expanded.has(path)) {
      if (editor.tree.errors[path]) {
        box.appendChild(el("div", "tree-empty tree-error", editor.tree.errors[path]));
      } else if (editor.tree.children[path] == null) {
        box.appendChild(el("div", "tree-empty", t("editor.loading")));
        requestDir(path);
      } else {
        renderLevel(box, path, depth + 1, excluded);
      }
    }
  });
}

window.scproProjectData = function (data) {
  editor.oldName = data.editing ? data.name : "";
  editor.profiles = data.profiles || [];
  editor.profileItems = data.profile_items || {};
  editor.template = data.template || "";
  editor.patterns = (data.patterns || []).slice();
  editor.currentSrc = data.local_src || "";
  editor.tree = {children: {}, expanded: new Set(), errors: {}};

  document.getElementById("ed-title").textContent =
    t(data.editing ? "editor.edit" : "editor.new");
  document.getElementById("ed-name").value = data.name || "";
  document.getElementById("ed-src").value = data.local_src || "";
  document.getElementById("ed-remote").value = data.remote_name || "";
  renderRules(data.targets || []);

  updateTemplateButton();

  if (data.tree && data.tree.path === editor.currentSrc) {
    editor.tree.children[data.tree.path] = data.tree.entries || [];
    if (data.tree.error) editor.tree.errors[data.tree.path] = data.tree.error;
  }
  document.getElementById("editor").classList.remove("hidden");
  if (editor.currentSrc && !(editor.currentSrc in editor.tree.children)) {
    requestDir(editor.currentSrc);
  }
  renderTree();
};

window.scproSaveResult = function (payload) {
  if (payload.ok) {
    document.getElementById("editor").classList.add("hidden");
    window.scproToast(t("toast.saved"));
  } else {
    window.scproToast(payload.error || t("toast.save_failed"));
  }
};

window.scproSecretsData = function (payload) {
  const list = document.getElementById("secret-list");
  list.innerHTML = "";
  (payload.hosts || []).forEach(host => {
    const row = el("div", "secret-row");
    row.appendChild(el("span", "", host.alias));
    row.appendChild(el("span", "meta", host.user + "@" + host.host + ":" + host.port));
    const input = document.createElement("input");
    input.type = "password";
    input.value = host.value || "";
    input.dataset.key = host.key;
    input.placeholder = t("secrets.empty");
    row.appendChild(input);
    list.appendChild(row);
  });
  document.getElementById("show-secrets").checked = false;
  document.getElementById("secrets").classList.remove("hidden");
};

window.scproSecretsSaved = function (payload) {
  if (payload.ok) {
    document.getElementById("secrets").classList.add("hidden");
    window.scproToast(t("toast.secrets_saved"));
  } else {
    window.scproToast(payload.error || t("toast.save_failed"));
  }
};

window.scproSettingsData = function (payload) {
  document.getElementById("set-notify").checked = !!payload.notify;
  document.getElementById("set-autostart").checked = !!payload.autostart;
  document.getElementById("set-delete-remote").checked = !!payload.delete_remote;
  updateDeleteRemoteLabel();
  document.getElementById("set-suffix").value = payload.suffix || "";
  document.getElementById("set-language").value = payload.language || state.lang || "zh";
  const themeSelect = document.getElementById("set-theme-select");
  themeSelect.innerHTML = "";
  const followTheme = document.createElement("option");
  followTheme.value = "";
  followTheme.textContent = t("settings.theme_follow");
  themeSelect.appendChild(followTheme);
  (payload.themes || []).forEach(theme => {
    const option = document.createElement("option");
    option.value = theme.id;
    option.textContent = theme.label;
    themeSelect.appendChild(option);
  });
  themeSelect.value = payload.theme_id || "";
  document.getElementById("set-theme").textContent =
    t("settings.theme", payload.theme || "—");
  document.getElementById("set-version").textContent =
    "SCPro v" + (payload.version || "");
  document.getElementById("settings").classList.remove("hidden");
};

window.scproSettingsSaved = function (payload) {
  if (payload.ok) {
    document.getElementById("settings").classList.add("hidden");
    if (payload.language) applyLanguage(payload.language);
    state.deleteRemote = !!payload.delete_remote;
    window.scproToast(t("toast.settings_saved"));
  } else {
    window.scproToast(payload.error || t("toast.save_failed"));
  }
};

window.scproHostsData = function (payload) {
  document.getElementById("host-ignore").value = (payload.ignore || []).join("\n");
  const list = document.getElementById("host-edit-list");
  list.innerHTML = "";
  (payload.hosts || []).forEach(host => {
    const row = el("div", "host-edit-row");
    row.appendChild(el("span", "", host.alias));
    row.appendChild(el("span", "meta", host.user + "@" + host.host));
    const input = document.createElement("input");
    input.type = "number";
    input.min = "1";
    input.max = "65535";
    input.value = host.override || host.ssh_port || host.port;
    input.dataset.alias = host.alias;
    input.dataset.override = host.override || "";
    input.dataset.sshPort = host.ssh_port || host.port;
    row.appendChild(input);
    list.appendChild(row);
  });
  document.getElementById("hosts").classList.remove("hidden");
};

window.scproHostAddResult = function (payload) {
  if (payload.ok) {
    closeAddHost();
    window.scproToast(t("host.add_ok"));
  } else {
    window.scproToast(payload.error || t("toast.save_failed"));
  }
};

window.scproHostDeleted = function (payload) {
  window.scproToast(payload.ok ? t("host.delete_ok")
                               : (payload.error || t("toast.save_failed")));
};

window.scproHostsSaved = function (payload) {
  if (payload.ok) {
    document.getElementById("hosts").classList.add("hidden");
    window.scproToast(t("toast.hosts_saved"));
  } else {
    window.scproToast(payload.error || t("toast.save_failed"));
  }
};

window.scproPreflight = function (result) {
  if (!result.ok) {
    showConfirm(t("confirm.cannot"), (result.errors || []).join("\n"),
                () => {}, t("confirm.gotit"));
    return;
  }
  const warn = (result.warnings || []).length
    ? t("msg.warning_prefix") + result.warnings.join("\n") : "";
  const cleanup = t(state.deleteRemote ? "msg.delete_on" : "msg.delete_off");
  showConfirm(t("confirm.upload"),
    t("msg.upload_body", result.projects.length, state.currentHost) + warn,
    () => {
      send("run", {projects: result.projects});
      setLogPanel(true);
    }, t("confirm.start"), cleanup);
};

function updateDeleteRemoteLabel() {
  const input = document.getElementById("set-delete-remote");
  const label = document.getElementById("set-delete-remote-label");
  if (input && label) label.classList.toggle("danger-text", input.checked);
}

function saveEditor() {
  const base = editor.profileItems[editor.template] || [];
  const add = editor.patterns.filter(p => !base.includes(p));
  const remove = base.filter(p => !editor.patterns.includes(p));
  let excludes;
  if (editor.template) {
    excludes = (add.length || remove.length)
      ? {use: editor.template, add, remove}
      : {use: editor.template};
  } else {
    excludes = editor.patterns.slice();
  }
  send("save-project", {
    old_name: editor.oldName,
    name: document.getElementById("ed-name").value.trim(),
    local_src: document.getElementById("ed-src").value.trim(),
    remote_name: document.getElementById("ed-remote").value.trim(),
    targets: collectRules(),
    excludes,
  });
}

function bind() {
  // QtWebEngine 把鼠标点击也算进 :focus-visible，按下后会有一圈焦点框。
  // 用输入模态区分：鼠标操作期间不画，Tab 回来再恢复。
  document.addEventListener("mousedown", () => {
    document.body.classList.add("pointer-nav");
  }, true);
  document.addEventListener("keydown", () => {
    document.body.classList.remove("pointer-nav");
  }, true);

  document.getElementById("btn-refresh").onclick = () => send("refresh");
  document.getElementById("btn-test").onclick = () => send("test");
  const pingNode = document.getElementById("host-ping");
  pingNode.onclick = () => send("ping");
  pingNode.onkeydown = (event) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      send("ping");
    }
  };
  document.getElementById("btn-run").onclick = () => {
    if (!state.selected.size) return;
    send("preflight", {projects: [...state.selected]});
  };
  document.getElementById("btn-stop").onclick = () => send("stop");
  document.getElementById("btn-retry-failed").onclick = () => {
    if (state.failed.length) send("preflight", {projects: state.failed});
  };
  document.getElementById("btn-dismiss-summary").onclick = () => {
    document.getElementById("run-summary").classList.add("hidden");
    state.failed = [];
  };
  document.getElementById("btn-clear").onclick = () => {
    logEntries.length = 0;
    document.getElementById("log").innerHTML = "";
  };
  document.getElementById("btn-open-logs").onclick = () => send("open-log-dir");
  document.getElementById("log-search").oninput = renderLog;
  document.getElementById("log-level").onchange = renderLog;
  document.getElementById("btn-toggle").onclick = () => setLogPanel(panelCollapsed);
  // 收起后整条标题栏就是开关本身；按钮/输入框上的点击照旧走各自的处理
  document.querySelector(".panel-head").addEventListener("click", event => {
    if (!panelCollapsed) return;
    if (event.target.closest("button, input, select, label")) return;
    setLogPanel(true);
  });
  document.getElementById("btn-new").onclick = () => send("new-project");
  document.getElementById("btn-settings").onclick = () => send("settings");

  document.getElementById("ed-cancel").onclick = () =>
    document.getElementById("editor").classList.add("hidden");
  document.getElementById("ed-save").onclick = saveEditor;
  document.getElementById("ed-browse").onclick = () =>
    send("choose-dir", {current: document.getElementById("ed-src").value.trim()});
  document.getElementById("ed-add-rule").onclick = () =>
    renderRules([...collectRules(), {match: "", base: "", subdir: "."}]);
  document.getElementById("ed-src").onchange = () => {
    editor.currentSrc = document.getElementById("ed-src").value.trim();
    editor.tree = {children: {}, expanded: new Set(), errors: {}};
    requestDir(editor.currentSrc);
    renderTree();
    updatePreview();
  };
  document.getElementById("ed-remote").oninput = updatePreview;
  document.getElementById("secret-cancel").onclick = () =>
    document.getElementById("secrets").classList.add("hidden");
  document.getElementById("show-secrets").onchange = (e) => {
    document.querySelectorAll("#secret-list input").forEach(input => {
      input.type = e.target.checked ? "text" : "password";
    });
  };
  document.getElementById("secret-save").onclick = () => {
    const values = {};
    document.querySelectorAll("#secret-list input").forEach(input => {
      values[input.dataset.key] = input.value;
    });
    send("save-secrets", {values});
  };
  document.getElementById("set-cancel").onclick = () =>
    document.getElementById("settings").classList.add("hidden");
  document.getElementById("set-save").onclick = () => send("save-settings", {
    notify: document.getElementById("set-notify").checked,
    autostart: document.getElementById("set-autostart").checked,
    delete_remote: document.getElementById("set-delete-remote").checked,
    suffix: document.getElementById("set-suffix").value,
    language: document.getElementById("set-language").value,
    theme_id: document.getElementById("set-theme-select").value,
  });
  document.getElementById("set-reload-theme").onclick = () => send("reload-theme");
  document.getElementById("set-clear-cache").onclick = () => showConfirm(
    t("confirm.clear_cache"), t("confirm.clear_cache_body"),
    () => send("clear-cache"), t("confirm.clear_cache"));
  document.getElementById("set-delete-remote").addEventListener("change", updateDeleteRemoteLabel);
  document.getElementById("btn-add-host").onclick = openAddHost;
  document.getElementById("ha-cancel").onclick = closeAddHost;
  document.getElementById("ha-save").onclick = submitAddHost;
  ["ha-alias", "ha-host", "ha-user", "ha-port"].forEach(id => {
    document.getElementById(id).addEventListener("keydown", event => {
      if (event.key === "Enter") submitAddHost();
    });
  });
  document.getElementById("btn-host-settings").onclick = () => send("hosts-data");
  document.getElementById("btn-passwords").onclick = () => {
    document.getElementById("hosts").classList.add("hidden");
    send("passwords");
  };
  document.getElementById("host-cancel").onclick = () =>
    document.getElementById("hosts").classList.add("hidden");
  document.getElementById("host-save").onclick = () => {
    const ignore = document.getElementById("host-ignore").value
      .split("\n").map(x => x.trim()).filter(Boolean);
    const ports = {};
    const remove_ports = [];
    document.querySelectorAll("#host-edit-list input").forEach(input => {
      const value = input.value.trim();
      const alias = input.dataset.alias;
      const override = input.dataset.override || "";
      if (!value || value === input.dataset.sshPort) {
        if (override) remove_ports.push(alias);
      } else if (value !== override) {
        ports[alias] = value;
      }
    });
    send("save-hosts", {ignore, ports, remove_ports});
  };
  document.querySelector('.act[data-view="hosts"]').onclick = toggleHostSidebar;
  setLogPanel(true);

  const search = document.getElementById("host-search");
  search.oninput = () => { state.hostQuery = search.value; render(); };

  const wsSearch = document.getElementById("ws-search");
  wsSearch.oninput = () => {
    state.projectQuery = wsSearch.value;
    renderWorkspace();
    wsSearch.focus();
  };

  document.getElementById("btn-library").onclick = openLibrary;
  document.getElementById("btn-open-library").onclick = openLibrary;
  document.getElementById("lib-close").onclick = closeLibrary;
  document.getElementById("lib-mask").onclick = closeLibrary;
  document.getElementById("remote-mask").onclick = closeRemote;
  document.getElementById("remote-close").onclick = closeRemote;
  document.getElementById("remote-up").onclick = remoteUp;
  document.getElementById("remote-refresh").onclick = () => {
    if (!remote.open) return;
    remote.nodes.clear();
    remote.expanded.clear();
    loadRemoteDir(remote.root);
  };
  document.getElementById("lib-search").oninput = event => {
    library.query = event.target.value;
    renderLibrary();
  };
  document.getElementById("lib-add").onclick = () => {
    [...library.selection].forEach(id => {
      if (state.workspace.includes(id)) return;
      if (!projectUsable(state.projects.find(item => item.id === id))) return;
      state.workspace.push(id);
      state.selected.add(id);
    });
    if (!state.activeProject) state.activeProject = state.workspace[0] || "";
    library.selection = new Set();
    saveWorkspace();
    render();
  };
  document.addEventListener("keydown", event => {
    if (event.key === "Escape" && remote.open) {
      closeRemote();
      event.preventDefault();
    } else if (event.key === "Escape" && library.open) {
      closeLibrary();
      event.preventDefault();
    }
  });

  // 日志面板拖动高度
  const resizer = document.getElementById("panel-resizer");
  let resizing = false;
  resizer.onmousedown = (e) => {
    resizing = true;
    e.preventDefault();
  };
  window.addEventListener("mousemove", (e) => {
    if (!resizing) return;
    panelHeight = Math.max(120, Math.min(window.innerHeight - 200,
                                         window.innerHeight - e.clientY - 24));
    applyPanelHeight();
  });
  window.addEventListener("mouseup", () => {
    if (resizing) {
      resizing = false;
      send("save-ui", {panel_h: panelHeight});
    }
  });

  // 键盘快捷键
  window.addEventListener("keydown", (e) => {
    if (e.key === "F5") {
      e.preventDefault();
      document.getElementById("btn-run").click();
    } else if (e.key === "Escape") {
      closeContextMenu();
      if (pluginState.open) {
        closePlugin();
        return;
      }
      const addHost = document.getElementById("host-add");
      if (addHost && !addHost.classList.contains("hidden")) {
        closeAddHost();
        return;
      }
      if (!document.getElementById("overlay").classList.contains("hidden")) {
        document.getElementById("modal-cancel").click();
      }
    }
  });
  document.addEventListener("click", event => {
    if (!event.target.closest("#context-menu") && !event.target.closest("[data-menu-trigger]")) {
      closeContextMenu();
    }
  });
}

/* ---------------- 插件（webview） ----------------
   宿主侧只做三件事：建活动栏按钮、开 iframe、转发消息。
   插件逻辑全在 Python + 插件自己的 panel.html 里，互不侵入。 */
const pluginState = {list: [], open: "", colors: {}, dark: true};

window.scproPlugins = function (list) {
  pluginState.list = Array.isArray(list) ? list : [];
  renderPluginActs();
};

function pluginLabel(plugin) {
  return state.lang === "en" ? (plugin.name_en || plugin.name) : plugin.name;
}

function renderPluginActs() {
  const box = document.getElementById("plugin-acts");
  if (!box) return;
  box.innerHTML = "";
  pluginState.list.filter(plugin => !plugin.error).forEach(plugin => {
    const button = el("button", "act" + (pluginState.open === plugin.id ? " active" : ""));
    button.dataset.plugin = plugin.id;
    button.title = pluginLabel(plugin) + (plugin.description ? " — " + plugin.description : "");
    const icon = el("span", "codicon codicon-" + (plugin.icon || "extensions"));
    button.appendChild(icon);
    button.onclick = () => {
      if (pluginState.open === plugin.id) closePlugin();
      else openPlugin(plugin);
    };
    box.appendChild(button);
  });
}

function openPlugin(plugin) {
  if (!plugin || !plugin.url) return;
  pluginState.open = plugin.id;
  renderPluginActs();
  document.getElementById("plugin-view").classList.remove("hidden");
  document.getElementById("plugin-title").textContent = pluginLabel(plugin);
  document.getElementById("plugin-version").textContent = plugin.version ? "v" + plugin.version : "";
  document.getElementById("plugin-icon").className = "codicon codicon-" + (plugin.icon || "extensions");
  const frame = document.getElementById("plugin-frame");
  if (frame.dataset.url !== plugin.url) {
    frame.dataset.url = plugin.url;
    frame.onload = () => pushPluginTheme();
    frame.src = plugin.url;
  }
  send("plugin/" + plugin.id + "/activate");
  setTimeout(pushPluginTheme, 0);
}

function closePlugin() {
  if (!pluginState.open) return;
  send("plugin/" + pluginState.open + "/deactivate");
  pluginState.open = "";
  document.getElementById("plugin-view").classList.add("hidden");
  renderPluginActs();
}

function pushPluginTheme() {
  const frame = document.getElementById("plugin-frame");
  if (!frame || !frame.contentWindow || !pluginState.open) return;
  frame.contentWindow.postMessage({
    __scpro_event: true,
    event: "theme",
    data: {colors: pluginState.colors, dark: pluginState.dark, lang: state.lang}
  }, "*");
}

window.scproPluginEvent = function (payload) {
  if (!payload || payload.plugin !== pluginState.open) return;
  const frame = document.getElementById("plugin-frame");
  if (!frame || !frame.contentWindow) return;
  frame.contentWindow.postMessage({
    __scpro_event: true,
    event: payload.event,
    data: payload.data
  }, "*");
};

// 插件 iframe → 宿主 → Python
window.addEventListener("message", event => {
  const msg = event.data;
  if (!msg || msg.__scpro !== true || !msg.action) return;
  if (msg.plugin !== pluginState.open) return;
  send("plugin/" + msg.plugin + "/" + msg.action, msg.data || {});
});

document.getElementById("plugin-close").onclick = () => closePlugin();

bind();
// 初始状态由 Qt 在 loadFinished 后统一推送。加载期间发起自定义协议导航
// 可能取消本次加载，导致首次打开时 Host/项目列表为空。
