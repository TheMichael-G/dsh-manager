window.__ModuleLoader__.load({
  id: "dsh-skill-mcp-manager",
  factory(require) {
    var React = require("react");
    var h = React.createElement;
    var useState = React.useState;
    var useEffect = React.useEffect;
    var useMemo = React.useMemo;

    var PANEL_ID = "skill-mcp-manager";
    var PANEL_ORDER = 30;
    var NS = "skill-mcp-manager";
    // Above this many rows a tab switches to dense rows (one clamped description
    // line, tighter padding) so a long list stays scannable without scrolling
    // forever. Purely cosmetic: every row is still rendered and searchable.
    var COMPACT_AT = 40;

    var DICTS = {
      en: {
        title: "Skill & MCP manager",
        "tab.skills": "Skills",
        "tab.mcp": "MCP",
        "action.refresh": "Refresh",
        "action.search": "Search",
        "search.matches": "{n} matches",
        "preset.label": "Preset",
        "preset.hint": "Each preset mounts its own skill providers, so a different preset can list different skills. Skills the agent should be gated on: switch to the preset that session runs.",
        "preset.default": "default",
        "action.save": "Save",
        "action.cancel": "Cancel",
        "action.edit": "Edit",
        "action.delete": "Delete",
        "action.new": "New skill",
        "action.addServer": "Add server",
        "action.probe": "Probe",
        "action.restart": "Restart",
        "skill.owned": "Managed",
        "skill.external": "External",
        "skill.model": "Model",
        "skill.user": "User",
        "skill.empty": "No skills discovered yet.",
        "skill.form.name": "Name",
        "skill.form.description": "Description",
        "skill.form.whenToUse": "When to use",
        "skill.form.body": "Instructions",
        "skill.form.modelInvocable": "Model can invoke",
        "skill.form.userInvocable": "User can invoke",
        "skill.deleteConfirm": "Delete this managed skill file?",
        "skill.gatePendingBadge": "Disabling",
        "skill.gatePending": "The stored disable override has not taken effect in this view yet; reload the page or run a turn, then refresh.",
        "mcp.empty": "No MCP servers configured.",
        "mcp.state.connected": "Connected",
        "mcp.state.connecting": "Connecting",
        "mcp.state.reconnecting": "Reconnecting",
        "mcp.state.closed": "Closed",
        "mcp.state.disabled": "Disabled",
        "mcp.state.failed": "Failed",
        "mcp.state.waiting": "Waiting for credentials",
        "mcp.tools": "{n} tools",
        "mcp.origin.profile": "Profile row",
        "mcp.origin.plugin": "Plugin",
        "mcp.origin.manager": "Managed here",
        "mcp.origin.store": "Managed here",
        "mcp.externalNote": "Owned by the profile or another plugin. Probe and restart only; disable that row to let this panel manage it.",
        "mcp.form.transport": "Transport",
        "mcp.form.command": "Command",
        "mcp.form.args": "Arguments (one per line)",
        "mcp.form.env": "Environment (KEY=VALUE per line)",
        "mcp.form.cwd": "Working directory",
        "mcp.form.url": "URL",
        "mcp.form.headers": "Headers (Name: value per line)",
        "mcp.form.notes": "Notes",
        "mcp.unavailable": "The MCP manager service is not mounted in this profile.",
        "skills.unavailable": "The skills service is not mounted in this profile.",
        "error.load": "Could not load state.",
        "error.save": "Could not save.",
        "error.invalid": "Some fields are invalid.",
        loading: "Loading...",
        confirm: "Confirm",
        "state.on": "On",
        "state.off": "Off",
      },
      zh: {
        title: "技能与 MCP 管理器",
        "tab.skills": "技能",
        "tab.mcp": "MCP",
        "action.refresh": "刷新",
        "action.search": "搜索",
        "search.matches": "{n} 个匹配",
        "preset.label": "预设",
        "preset.hint": "每个预设挂载自己的技能提供者,因此不同预设列出的技能可能不同。若要管理某个会话实际使用的技能,请切换到该会话所用的预设。",
        "preset.default": "默认",
        "action.save": "保存",
        "action.cancel": "取消",
        "action.edit": "编辑",
        "action.delete": "删除",
        "action.new": "新建技能",
        "action.addServer": "添加服务器",
        "action.probe": "探测",
        "action.restart": "重启",
        "skill.owned": "受管理",
        "skill.external": "外部",
        "skill.model": "模型",
        "skill.user": "用户",
        "skill.empty": "尚未发现技能。",
        "skill.form.name": "名称",
        "skill.form.description": "描述",
        "skill.form.whenToUse": "何时使用",
        "skill.form.body": "指令正文",
        "skill.form.modelInvocable": "允许模型调用",
        "skill.form.userInvocable": "允许用户调用",
        "skill.deleteConfirm": "删除此受管理技能文件？",
        "skill.gatePendingBadge": "停用中",
        "skill.gatePending": "已保存的停用覆盖尚未在此视图中生效；请刷新页面或先运行一轮，然后再刷新。",
        "mcp.empty": "尚未配置 MCP 服务器。",
        "mcp.state.connected": "已连接",
        "mcp.state.connecting": "连接中",
        "mcp.state.reconnecting": "重连中",
        "mcp.state.closed": "已关闭",
        "mcp.state.disabled": "已停用",
        "mcp.state.failed": "失败",
        "mcp.state.waiting": "等待凭据",
        "mcp.tools": "{n} 个工具",
        "mcp.origin.profile": "配置行",
        "mcp.origin.plugin": "插件",
        "mcp.origin.manager": "此处管理",
        "mcp.origin.store": "此处管理",
        "mcp.externalNote": "由配置或其它插件拥有；此处只能探测与重启。停用那一行后即可由本面板管理。",
        "mcp.form.transport": "传输",
        "mcp.form.command": "命令",
        "mcp.form.args": "参数（每行一个）",
        "mcp.form.env": "环境变量（每行 KEY=VALUE）",
        "mcp.form.cwd": "工作目录",
        "mcp.form.url": "地址",
        "mcp.form.headers": "请求头（每行 Name: value）",
        "mcp.form.notes": "备注",
        "mcp.unavailable": "当前 profile 未挂载 MCP 管理服务。",
        "skills.unavailable": "当前 profile 未挂载技能服务。",
        "error.load": "读取状态失败。",
        "error.save": "保存失败。",
        "error.invalid": "部分字段无效。",
        loading: "读取中...",
        confirm: "确定",
        "state.on": "开",
        "state.off": "关",
      },
    };

    var ctxRef = null;

    function liveLocale() {
      try {
        if (ctxRef !== null && typeof ctxRef.get === "function") {
          return ctxRef.get("locale") || null;
        }
      } catch (e) {}
      return null;
    }

    function currentLocale() {
      try {
        var locale = liveLocale();
        if (locale !== null && typeof locale.getLocale === "function") {
          var snap = locale.getLocale();
          if (snap && typeof snap.active === "string") return snap.active.split("-")[0];
        }
      } catch (e) {}
      return "en";
    }

    function tr(key, params) {
      var lid = currentLocale();
      var dict = DICTS[lid] || DICTS.en;
      var text = dict[key];
      if (typeof text !== "string") text = DICTS.en[key];
      if (typeof text !== "string") text = key;
      if (params) {
        text = text.replace(/\{(\w+)\}/g, function (all, name) {
          var value = params[name];
          return value === undefined || value === null ? "" : String(value);
        });
      }
      return text;
    }

    // ── styles ────────────────────────────────────────────────────────────
    var STYLE_ID = "skill-mcp-manager-style";
    var CSS = [
      // Layout contract for this panel. Each rule below was learned the hard way:
      //  1. The panel fills the main-panel slot in NORMAL FLOW. Never
      //     `position:absolute`: the nearest positioned ancestor is the host's
      //     full-width frame, so `inset:0` paints an opaque panel over the sidebar.
      //  2. Exactly ONE scroll container per panel: `.smm-scroll`. A nested
      //     `overflow:auto` element is still a scroll-chain participant, and its
      //     `overscroll-behavior:contain` swallows the wheel over everything it
      //     covers -- even when it has nothing to scroll itself.
      //  3. `.smm-scroll` spans the FULL panel width and only the inner `.smm-col`
      //     is width-capped, so the scrollbar sits on the panel's edge instead of
      //     floating in the middle of the panel.
      //  4. `min-height:0` at every flex level is what lets the scroller shrink
      //     and overflow instead of squashing its rows.
      ".smm-root{height:100%;display:flex;flex-direction:column;min-height:0;overflow:hidden;min-width:0;color:var(--dsw-alias-label-primary);background:var(--dsw-alias-bg-base)}",
      // Fixed header (title + tabs). `padding-right` compensates for the scrollbar
      // gutter reserved below (`--smm-sb`, measured on mount) so the header column
      // and the scrolling column stay aligned instead of drifting by half a gutter.
      ".smm-topbar{flex:none;padding-right:var(--smm-sb,0px);box-sizing:border-box;background:var(--dsw-alias-bg-base)}",
      ".smm-scroll{flex:1 1 auto;min-height:0;overflow-y:auto;overflow-x:hidden;overscroll-behavior:contain;scrollbar-gutter:stable}",
      ".smm-col{display:flex;flex-direction:column;gap:16px;width:100%;max-width:1080px;margin:0 auto;box-sizing:border-box;min-width:0}",
      ".smm-topbar>.smm-col{padding:24px clamp(20px,4vw,44px) 0}",
      ".smm-scroll>.smm-col{padding:0 clamp(20px,4vw,44px) 48px}",
      ".smm-tabpanel{display:flex;flex-direction:column;gap:16px;min-width:0}",
      // Stays put while a long list scrolls under it, so search is always reachable.
      ".smm-toolbar{position:sticky;top:0;z-index:2;display:flex;align-items:center;gap:12px;flex:none;padding:16px 0 12px;background:var(--dsw-alias-bg-base)}",
      ".smm-head{display:flex;align-items:center;gap:12px;flex:none}",
      ".smm-title{font-size:20px;font-weight:500;line-height:28px;margin:0}",
      ".smm-spacer{flex:1}",
      ".smm-btn{height:28px;padding:0 12px;border-radius:8px;border:1px solid var(--dsw-alias-border-l2);background:transparent;color:var(--dsw-alias-label-secondary);font-size:12px;cursor:pointer;white-space:nowrap;font-family:inherit}",
      ".smm-btn:hover:not(:disabled){color:var(--dsw-alias-label-primary);border-color:var(--dsw-alias-label-secondary)}",
      ".smm-btn:disabled{opacity:.5;cursor:default}",
      ".smm-btn-primary{background:var(--dsw-alias-label-primary);border-color:transparent;color:var(--dsw-alias-bg-base);font-weight:600}",
      ".smm-btn-primary:hover:not(:disabled){color:var(--dsw-alias-bg-base);filter:brightness(.94)}",
      ".smm-btn-danger{color:var(--dsw-alias-state-error-primary);border-color:var(--dsw-alias-state-error-primary)}",
      ".smm-tabs{display:flex;gap:4px;border-bottom:1px solid var(--dsw-alias-border-l1);flex:none}",
      ".smm-tab{appearance:none;border:none;background:none;color:var(--dsw-alias-label-secondary);font-family:inherit;font-size:13px;padding:8px 12px;cursor:pointer;border-bottom:2px solid transparent;margin-bottom:-1px}",
      ".smm-tab[aria-selected=true]{color:var(--dsw-alias-label-primary);border-bottom-color:var(--dsw-alias-label-primary);font-weight:600}",
      ".smm-search{height:30px;padding:0 10px;border-radius:8px;border:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);font-family:inherit;font-size:12px;width:220px;max-width:40vw}",
      // Preset scope selector: each preset mounts its own skill providers, so
      // this control is what makes a "missing" skill explainable.
      // The popup is ours, not a native <select>: a native popup is drawn by the
      // browser as its own window, ignores the page's dark background, and its
      // unselected rows render light-on-white and disappear. `.smm-picker` is the
      // `position:relative` anchor the menu positions against -- without it the
      // menu resolves against the host's full-width frame and lands off-panel.
      ".smm-picker{position:relative;display:flex;align-items:center;gap:8px}",
      ".smm-picker-block{width:100%}",
      ".smm-preset{display:inline-flex;align-items:center;justify-content:space-between;gap:6px;height:28px;max-width:220px;padding:0 8px;border-radius:8px;border:1px solid var(--dsw-alias-border-l2);background:transparent;color:var(--dsw-alias-label-secondary);font-family:inherit;font-size:12px;cursor:pointer}",
      ".smm-picker-block .smm-preset{width:100%;max-width:none;height:30px}",
      ".smm-preset:hover,.smm-preset[aria-expanded=true]{color:var(--dsw-alias-label-primary);border-color:var(--dsw-alias-label-secondary)}",
      ".smm-preset-value{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}",
      ".smm-preset-label{font-size:11px;color:var(--dsw-alias-label-secondary);white-space:nowrap}",
      ".smm-menu{position:absolute;top:calc(100% + 4px);right:0;z-index:10;min-width:100%;display:flex;flex-direction:column;padding:4px;border-radius:10px;border:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-layer-2);box-shadow:0 10px 28px rgba(0,0,0,.45)}",
      ".smm-picker-block .smm-menu{left:0;right:0}",
      ".smm-menu-item{display:flex;align-items:center;justify-content:space-between;gap:10px;appearance:none;border:none;background:none;color:var(--dsw-alias-label-primary);font-family:inherit;font-size:12px;line-height:20px;padding:7px 9px;border-radius:7px;cursor:pointer;white-space:nowrap;text-align:left}",
      ".smm-menu-item:hover,.smm-menu-item:focus-visible{background:var(--dsw-alias-bg-layer-1);outline:none}",
      ".smm-menu-item[aria-selected=true]{font-weight:600}",
      ".smm-menu-tag{font-size:10px;color:var(--dsw-alias-label-secondary)}",
      // No `overflow:hidden` here on purpose: it would make the list a scroll-chain
      // participant between the rows and `.smm-scroll`. Corner radii on the end rows
      // clip the hover/selected backgrounds instead, without the scroll semantics.
      ".smm-list{display:flex;flex-direction:column;border:1px solid var(--dsw-alias-border-l1);border-radius:12px;min-width:0;background:var(--dsw-alias-bg-layer-1)}",
      ".smm-row:first-child{border-radius:11px 11px 0 0}",
      ".smm-row:last-child{border-radius:0 0 11px 11px}",
      ".smm-list>.smm-row:only-child{border-radius:11px}",
      // Dense mode, switched on automatically for long lists: one clamped line of
      // description and tighter rows roughly halve the scrolling a big list needs.
      ".smm-list-compact .smm-row{padding:8px 14px}",
      ".smm-list-compact .smm-desc{-webkit-line-clamp:1}",
      ".smm-list-compact .smm-meta{margin-top:4px}",
      ".smm-row{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:12px;align-items:start;padding:12px 14px;border-bottom:1px solid var(--dsw-alias-border-l1)}",
      ".smm-row:last-child{border-bottom:none}",
      ".smm-row:hover{background:var(--dsw-alias-bg-layer-2)}",
      ".smm-name{display:flex;align-items:center;gap:8px;font-size:14px;font-weight:600;min-width:0}",
      ".smm-name-text{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}",
      ".smm-desc{font-size:12px;line-height:1.55;color:var(--dsw-alias-label-secondary);margin-top:4px;overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}",
      ".smm-meta{display:flex;flex-wrap:wrap;gap:6px;margin-top:6px;align-items:center}",
      ".smm-badge{font-size:10px;line-height:16px;padding:0 6px;border-radius:999px;border:1px solid var(--dsw-alias-border-l2);color:var(--dsw-alias-label-secondary);white-space:nowrap}",
      ".smm-badge-on{color:var(--dsw-alias-state-success-primary);border-color:var(--dsw-alias-state-success-primary)}",
      ".smm-badge-off{color:var(--dsw-alias-state-idle-primary);border-color:var(--dsw-alias-state-idle-primary)}",
      ".smm-badge-warn{color:var(--dsw-alias-state-warn-primary);border-color:var(--dsw-alias-state-warn-primary)}",
      ".smm-badge-err{color:var(--dsw-alias-state-error-primary);border-color:var(--dsw-alias-state-error-primary)}",
      ".smm-actions{display:flex;gap:6px;align-items:center;flex-wrap:wrap;justify-content:flex-end}",
      ".smm-dot{width:8px;height:8px;border-radius:50%;flex:none;background:var(--dsw-alias-state-idle-primary)}",
      ".smm-dot.connected{background:var(--dsw-alias-state-success-primary)}",
      ".smm-dot.connecting,.smm-dot.reconnecting{background:var(--dsw-alias-state-warn-primary)}",
      ".smm-dot.failed{background:var(--dsw-alias-state-error-primary)}",
      ".smm-dot.waiting-credentials{background:var(--dsw-alias-state-warn-primary)}",
      ".smm-switch{position:relative;width:34px;height:20px;border-radius:999px;border:1px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-layer-2);cursor:pointer;flex:none;padding:0}",
      ".smm-switch[aria-checked=true]{background:var(--dsw-alias-label-primary);border-color:transparent}",
      ".smm-switch span{position:absolute;top:2px;left:2px;width:14px;height:14px;border-radius:50%;background:var(--dsw-alias-label-secondary);transition:left .12s ease}",
      ".smm-switch[aria-checked=true] span{left:16px;background:var(--dsw-alias-bg-base)}",
      ".smm-form{display:flex;flex-direction:column;gap:10px;padding:14px;border:1px solid var(--dsw-alias-border-l2);border-radius:12px;background:var(--dsw-alias-bg-layer-2)}",
      ".smm-field{display:flex;flex-direction:column;gap:4px}",
      ".smm-label{font-size:11px;font-weight:600;color:var(--dsw-alias-label-secondary)}",
      ".smm-input,.smm-textarea{width:100%;box-sizing:border-box;border-radius:8px;border:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);font-family:inherit;font-size:12px;padding:7px 9px}",
      ".smm-textarea{min-height:120px;resize:vertical;line-height:1.5;font-family:ui-monospace,SFMono-Regular,Menlo,monospace}",
      ".smm-check{display:flex;align-items:center;gap:8px;font-size:12px;color:var(--dsw-alias-label-primary)}",
      ".smm-check input{accent-color:var(--dsw-alias-label-primary);margin:0}",
      ".smm-form-actions{display:flex;justify-content:flex-end;gap:8px;margin-top:2px}",
      ".smm-note{font-size:11px;line-height:1.5;color:var(--dsw-alias-label-secondary)}",
      ".smm-error{font-size:12px;line-height:1.5;color:var(--dsw-alias-state-error-primary);padding:8px 10px;border:1px solid var(--dsw-alias-state-error-primary);border-radius:8px}",
      ".smm-empty{font-size:12px;color:var(--dsw-alias-label-secondary);padding:20px;text-align:center;border:1px dashed var(--dsw-alias-border-l1);border-radius:12px}",
      ".smm-glyph{display:inline-flex;align-items:center}",
    ].join("\n");

    function installStyles() {
      if (typeof document === "undefined") return function () {};
      var existing = document.getElementById(STYLE_ID);
      if (existing !== null) return function () {};
      var node = document.createElement("style");
      node.id = STYLE_ID;
      node.textContent = CSS;
      document.head.appendChild(node);
      return function () {
        try {
          node.remove();
        } catch (e) {}
      };
    }

    // ── HTTP ──────────────────────────────────────────────────────────────
    function request(path, body) {
      var init = { cache: "no-store" };
      if (body !== undefined) {
        init.method = "POST";
        init.headers = { "content-type": "application/json" };
        init.body = JSON.stringify(body);
      }
      return fetch(path, init).then(function (response) {
        return response
          .json()
          .catch(function () {
            return null;
          })
          .then(function (data) {
            if (response.status !== 200 || data === null || data.ok !== true) {
              var message = data && typeof data.error === "string" ? data.error : tr("error.save");
              return { ok: false, error: message, code: data ? data.code : undefined };
            }
            return data;
          });
      }, function () {
        return { ok: false, error: tr("error.load") };
      });
    }

    // ── shared bits ───────────────────────────────────────────────────────
    function Switch(props) {
      return h(
        "button",
        {
          type: "button",
          className: "smm-switch",
          role: "switch",
          "aria-checked": props.checked === true,
          "aria-label": props.label,
          disabled: props.disabled === true,
          onClick: props.onClick,
        },
        h("span", null),
      );
    }

    function Badge(props) {
      return h("span", { className: "smm-badge " + (props.tone ? "smm-badge-" + props.tone : "") }, props.children);
    }

    function SearchField(props) {
      return h("input", {
        className: "smm-search",
        type: "search",
        placeholder: tr("action.search"),
        value: props.value,
        onChange: function (event) {
          props.onChange(event.target.value);
        },
      });
    }

    function ErrorLine(props) {
      if (!props.error) return null;
      return h("div", { className: "smm-error", role: "alert" }, props.error);
    }

    function matches(row, query) {
      if (!query) return true;
      var q = query.toLowerCase();
      return (
        String(row.name).toLowerCase().indexOf(q) !== -1 ||
        String(row.description || "").toLowerCase().indexOf(q) !== -1
      );
    }

    // ── skills tab ────────────────────────────────────────────────────────
    function emptySkillForm() {
      return {
        name: "",
        description: "",
        whenToUse: "",
        body: "",
        modelInvocable: true,
        userInvocable: true,
        editing: false,
      };
    }

    function SkillsTab(props) {
      var state = props.state;
      var [query, setQuery] = useState("");
      var [form, setForm] = useState(null);
      var [busy, setBusy] = useState(false);
      var [actionError, setActionError] = useState("");

      var rows = useMemo(function () {
        return (state.skills || []).filter(function (row) {
          return matches(row, query);
        });
      }, [state.skills, query]);

      function run(body) {
        setBusy(true);
        setActionError("");
        return request("/skill-mcp/skill", body)
          .then(function (result) {
            if (!result.ok) setActionError(result.error);
            else {
              setForm(null);
              props.refresh();
            }
            return result;
          })
          .finally(function () {
            setBusy(false);
          });
      }

      function toggle(row) {
        var enabled = row.modelInvocable || row.userInvocable;
        run({ op: enabled ? "disable" : "enable", name: row.name });
      }

      function beginEdit(row) {
        request("/skill-mcp/skill", { op: "get", name: row.name }).then(function (result) {
          if (!result.ok || !result.skill) {
            setActionError(result.error || tr("error.load"));
            return;
          }
          var skill = result.skill;
          setForm({
            name: skill.name,
            description: skill.description || "",
            whenToUse: skill.whenToUse || "",
            body: skill.body || "",
            modelInvocable: skill.modelInvocable !== false,
            userInvocable: skill.userInvocable !== false,
            editing: true,
          });
        });
      }

      function remove(row) {
        if (typeof window !== "undefined" && typeof window.confirm === "function") {
          if (!window.confirm(tr("skill.deleteConfirm"))) return;
        }
        run({ op: "delete", name: row.name });
      }

      function submit() {
        if (!form) return;
        run({
          op: form.editing ? "update" : "create",
          name: form.name.trim(),
          description: form.description,
          whenToUse: form.whenToUse,
          body: form.body,
          modelInvocable: form.modelInvocable,
          userInvocable: form.userInvocable,
        });
      }

      var unavailable = state.skillsAvailable === false;
      var compact = rows.length > COMPACT_AT;
      return h(
        "div",
        { className: "smm-tabpanel" },
        h(
          "div",
          { className: "smm-toolbar" },
          h("div", { className: "smm-spacer" }),
          query ? h("span", { className: "smm-note" }, tr("search.matches", { n: rows.length })) : null,
          h(SearchField, { value: query, onChange: setQuery }),
          h(
            "button",
            {
              type: "button",
              className: "smm-btn smm-btn-primary",
              onClick: function () {
                setForm(emptySkillForm());
              },
              disabled: unavailable,
            },
            tr("action.new"),
          ),
        ),
        unavailable ? h("div", { className: "smm-empty" }, tr("skills.unavailable")) : null,
        h(ErrorLine, { error: actionError }),
        form !== null ? skillForm(form, setForm, submit, busy) : null,
        rows.length === 0
          ? h("div", { className: "smm-empty" }, tr("skill.empty"))
          : h(
              "div",
              { className: "smm-list" + (compact ? " smm-list-compact" : "") },
              rows.map(function (row) {
                return h(
                  "div",
                  { className: "smm-row", key: row.name },
                  h(
                    "div",
                    { style: { minWidth: 0 } },
                    h(
                      "div",
                      { className: "smm-name" },
                      h("span", { className: "smm-name-text" }, row.name),
                      h(Badge, { tone: row.owned ? "on" : undefined }, row.owned ? tr("skill.owned") : tr("skill.external")),
                      row.modelInvocable && row.userInvocable
                        ? null
                        : h(Badge, { tone: "off" }, modelUserText(row)),
                      row.gatePending === true ? h(Badge, { tone: "warn" }, tr("skill.gatePendingBadge")) : null,
                    ),
                    row.description ? h("div", { className: "smm-desc" }, row.description) : null,
                    row.gatePending === true
                      ? h("div", { className: "smm-desc", style: { color: "var(--dsw-alias-state-warn-primary)" } }, tr("skill.gatePending"))
                      : null,
                    h(
                      "div",
                      { className: "smm-meta" },
                      h(Badge, null, row.source),
                      h(Badge, null, row.provider),
                      row.path ? h("span", { className: "smm-note", title: row.path }, shorten(row.path)) : null,
                    ),
                  ),
                  h(
                    "div",
                    { className: "smm-actions" },
                    h(Switch, {
                      checked: row.modelInvocable || row.userInvocable,
                      disabled: busy,
                      label: row.name,
                      onClick: function () {
                        toggle(row);
                      },
                    }),
                    row.owned
                      ? h(
                          "button",
                          {
                            type: "button",
                            className: "smm-btn",
                            onClick: function () {
                              beginEdit(row);
                            },
                            disabled: busy,
                          },
                          tr("action.edit"),
                        )
                      : null,
                    row.owned
                      ? h(
                          "button",
                          {
                            type: "button",
                            className: "smm-btn smm-btn-danger",
                            onClick: function () {
                              remove(row);
                            },
                            disabled: busy,
                          },
                          tr("action.delete"),
                        )
                      : null,
                  ),
                );
              }),
            ),
      );
    }

    function modelUserText(row) {
      var parts = [];
      if (!row.modelInvocable) parts.push("no " + tr("skill.model"));
      if (!row.userInvocable) parts.push("no " + tr("skill.user"));
      return parts.join(" · ") || tr("state.off");
    }

    function shorten(path) {
      if (typeof path !== "string") return "";
      return path.length > 56 ? "…" + path.slice(-52) : path;
    }

    function field(label, control) {
      return h(
        "div",
        { className: "smm-field" },
        h("label", { className: "smm-label" }, label),
        control,
      );
    }

    function skillForm(form, setForm, submit, busy) {
      function update(key, value) {
        setForm(Object.assign({}, form, { [key]: value }));
      }
      return h(
        "div",
        { className: "smm-form" },
        field(
          tr("skill.form.name"),
          h("input", {
            className: "smm-input",
            value: form.name,
            disabled: form.editing,
            onChange: function (event) {
              update("name", event.target.value);
            },
          }),
        ),
        field(
          tr("skill.form.description"),
          h("input", {
            className: "smm-input",
            value: form.description,
            onChange: function (event) {
              update("description", event.target.value);
            },
          }),
        ),
        field(
          tr("skill.form.whenToUse"),
          h("input", {
            className: "smm-input",
            value: form.whenToUse,
            onChange: function (event) {
              update("whenToUse", event.target.value);
            },
          }),
        ),
        field(
          tr("skill.form.body"),
          h("textarea", {
            className: "smm-textarea",
            value: form.body,
            onChange: function (event) {
              update("body", event.target.value);
            },
          }),
        ),
        h(
          "label",
          { className: "smm-check" },
          h("input", {
            type: "checkbox",
            checked: form.modelInvocable,
            onChange: function (event) {
              update("modelInvocable", event.target.checked);
            },
          }),
          tr("skill.form.modelInvocable"),
        ),
        h(
          "label",
          { className: "smm-check" },
          h("input", {
            type: "checkbox",
            checked: form.userInvocable,
            onChange: function (event) {
              update("userInvocable", event.target.checked);
            },
          }),
          tr("skill.form.userInvocable"),
        ),
        h(
          "div",
          { className: "smm-form-actions" },
          h(
            "button",
            {
              type: "button",
              className: "smm-btn",
              onClick: function () {
                setForm(null);
              },
            },
            tr("action.cancel"),
          ),
          h(
            "button",
            {
              type: "button",
              className: "smm-btn smm-btn-primary",
              onClick: submit,
              disabled: busy,
            },
            tr("action.save"),
          ),
        ),
      );
    }

    // ── mcp tab ───────────────────────────────────────────────────────────
    function emptyServerForm() {
      return {
        name: "",
        transport: "stdio",
        command: "",
        args: "",
        env: "",
        cwd: "",
        url: "",
        headers: "",
        notes: "",
        enabled: true,
        editing: false,
      };
    }

    function lineToPairs(text) {
      var out = {};
      String(text || "")
        .split("\n")
        .forEach(function (line) {
          var trimmed = line.trim();
          if (trimmed === "") return;
          var colon = trimmed.indexOf("=");
          if (colon === -1) colon = trimmed.indexOf(":");
          if (colon <= 0) return;
          var key = trimmed.slice(0, colon).trim();
          var value = trimmed.slice(colon + 1).trim();
          if (key !== "") out[key] = value;
        });
      return out;
    }

    function pairsToLines(value) {
      if (!value || typeof value !== "object") return "";
      return Object.keys(value)
        .map(function (key) {
          return key + "=" + value[key];
        })
        .join("\n");
    }

    function headersToLines(value) {
      if (!value || typeof value !== "object") return "";
      return Object.keys(value)
        .map(function (key) {
          return key + ": " + value[key];
        })
        .join("\n");
    }

    function stateTone(state) {
      if (state === "connected") return "on";
      if (state === "failed") return "err";
      if (state === "connecting" || state === "reconnecting" || state === "waiting-credentials") return "warn";
      return "off";
    }

    function stateText(state) {
      if (state === "waiting-credentials") return tr("mcp.state.waiting");
      var key = "mcp.state." + state;
      return tr(key);
    }

    function McpTab(props) {
      var state = props.state;
      var [query, setQuery] = useState("");
      var [form, setForm] = useState(null);
      var [busy, setBusy] = useState(false);
      var [actionError, setActionError] = useState("");
      var [notice, setNotice] = useState("");

      var rows = useMemo(function () {
        return (state.servers || []).filter(function (row) {
          return matches(row, query);
        });
      }, [state.servers, query]);

      function run(path, body, doneText) {
        setBusy(true);
        setActionError("");
        return request(path, body)
          .then(function (result) {
            if (!result.ok) setActionError(result.error);
            else {
              if (doneText) setNotice(doneText);
              if (form !== null && (body.op === "add" || body.op === "update")) setForm(null);
              props.refresh();
            }
            return result;
          })
          .finally(function () {
            setBusy(false);
          });
      }

      function beginEdit(row) {
        var entry = row.entry || {};
        setForm({
          name: row.name,
          transport: entry.transport === "streamable-http" ? "streamable-http" : "stdio",
          command: entry.command || "",
          args: Array.isArray(entry.args) ? entry.args.join("\n") : "",
          env: pairsToLines(entry.env),
          cwd: entry.cwd || "",
          url: entry.url || "",
          headers: headersToLines(entry.headers),
          notes: entry.notes || row.notes || "",
          enabled: row.enabled !== false,
          editing: true,
        });
      }

      function submit() {
        if (!form) return;
        var payload = {
          op: form.editing ? "update" : "add",
          name: form.name.trim(),
          transport: form.transport,
          notes: form.notes,
          enabled: form.enabled,
        };
        if (form.transport === "stdio") {
          payload.command = form.command;
          payload.args = form.args.split("\n").map(function (line) {
            return line.trim();
          }).filter(Boolean);
          payload.env = lineToPairs(form.env);
          if (form.cwd.trim() !== "") payload.cwd = form.cwd.trim();
        } else {
          payload.url = form.url;
          payload.headers = lineToPairs(form.headers.replace(/:/g, "="));
        }
        run("/skill-mcp/server", payload, tr("action.save"));
      }

      function probe(row) {
        setBusy(true);
        setActionError("");
        setNotice("");
        request("/skill-mcp/server/probe", { name: row.name })
          .then(function (result) {
            if (!result.ok) setActionError(result.error);
            else setNotice(probeText(result.result));
          })
          .finally(function () {
            setBusy(false);
          });
      }

      function restart(row) {
        run("/skill-mcp/server/restart", { name: row.name }, "restarted " + row.name);
      }

      function remove(row) {
        if (typeof window !== "undefined" && typeof window.confirm === "function") {
          if (!window.confirm(tr("action.delete") + " " + row.name + "?")) return;
        }
        run("/skill-mcp/server", { op: "remove", name: row.name }, "removed " + row.name);
      }

      function toggle(row) {
        if (row.origin !== "store" && row.origin !== "manager") return;
        run(
          "/skill-mcp/server",
          { op: row.enabled === false ? "enable" : "disable", name: row.name },
          undefined,
        );
      }

      var unavailable = state.mcpAvailable === false;
      var compact = rows.length > COMPACT_AT;
      return h(
        "div",
        { className: "smm-tabpanel" },
        h(
          "div",
          { className: "smm-toolbar" },
          h("div", { className: "smm-spacer" }),
          query ? h("span", { className: "smm-note" }, tr("search.matches", { n: rows.length })) : null,
          h(SearchField, { value: query, onChange: setQuery }),
          h(
            "button",
            {
              type: "button",
              className: "smm-btn smm-btn-primary",
              onClick: function () {
                setForm(emptyServerForm());
              },
              disabled: unavailable,
            },
            tr("action.addServer"),
          ),
        ),
        unavailable ? h("div", { className: "smm-empty" }, tr("mcp.unavailable")) : null,
        h(ErrorLine, { error: actionError }),
        notice ? h("div", { className: "smm-note" }, notice) : null,
        form !== null ? serverForm(form, setForm, submit, busy) : null,
        rows.length === 0
          ? h("div", { className: "smm-empty" }, tr("mcp.empty"))
          : h(
              "div",
              { className: "smm-list" + (compact ? " smm-list-compact" : "") },
              rows.map(function (row) {
                var managed = row.origin === "store" || row.origin === "manager";
                var toolCount = row.status && typeof row.status.toolCount === "number" ? row.status.toolCount : undefined;
                return h(
                  "div",
                  { className: "smm-row", key: row.name },
                  h(
                    "div",
                    { style: { minWidth: 0 } },
                    h(
                      "div",
                      { className: "smm-name" },
                      h("span", { className: "smm-dot " + (row.status ? row.status.state : "") }),
                      h("span", { className: "smm-name-text" }, row.name),
                      h(Badge, { tone: stateTone(row.status ? row.status.state : "") }, stateText(row.status ? row.status.state : "closed")),
                      h(Badge, null, tr("mcp.origin." + row.origin)),
                      toolCount !== undefined ? h(Badge, null, tr("mcp.tools", { n: toolCount })) : null,
                    ),
                    !managed ? h("div", { className: "smm-desc" }, tr("mcp.externalNote")) : null,
                    row.notes && managed ? h("div", { className: "smm-desc" }, row.notes) : null,
                    row.lastError ? h("div", { className: "smm-desc", style: { color: "var(--dsw-alias-state-error-primary)" } }, row.lastError) : null,
                  ),
                  h(
                    "div",
                    { className: "smm-actions" },
                    managed
                      ? h(Switch, {
                          checked: row.enabled !== false,
                          disabled: busy,
                          label: row.name,
                          onClick: function () {
                            toggle(row);
                          },
                        })
                      : null,
                    h(
                      "button",
                      {
                        type: "button",
                        className: "smm-btn",
                        onClick: function () {
                          probe(row);
                        },
                        disabled: busy || unavailable,
                      },
                      tr("action.probe"),
                    ),
                    h(
                      "button",
                      {
                        type: "button",
                        className: "smm-btn",
                        onClick: function () {
                          restart(row);
                        },
                        disabled: busy || unavailable,
                      },
                      tr("action.restart"),
                    ),
                    managed
                      ? h(
                          "button",
                          {
                            type: "button",
                            className: "smm-btn",
                            onClick: function () {
                              beginEdit(row);
                            },
                            disabled: busy,
                          },
                          tr("action.edit"),
                        )
                      : null,
                    managed
                      ? h(
                          "button",
                          {
                            type: "button",
                            className: "smm-btn smm-btn-danger",
                            onClick: function () {
                              remove(row);
                            },
                            disabled: busy,
                          },
                          tr("action.delete"),
                        )
                      : null,
                  ),
                );
              }),
            ),
      );
    }

    function probeText(result) {
      if (!result) return "";
      if (result.ok === true) {
        var names = Array.isArray(result.toolNames) ? result.toolNames : [];
        return (
          "probe ok · " +
          Math.round(result.durationMs || 0) +
          " ms · " +
          names.length +
          " tools" +
          (result.truncated ? " (truncated)" : "") +
          (result.closeConfirmed === false ? " · closure unconfirmed" : "") +
          (result.toolNames && result.toolNames.length ? ": " + result.toolNames.join(", ") : "")
        );
      }
      return "probe failed at " + (result.stage || "connect") + ": " + (result.message || "unknown error");
    }

    function serverForm(form, setForm, submit, busy) {
      function update(key, value) {
        setForm(Object.assign({}, form, { [key]: value }));
      }
      var isStdio = form.transport === "stdio";
      return h(
        "div",
        { className: "smm-form" },
        field(
          tr("skill.form.name"),
          h("input", {
            className: "smm-input",
            value: form.name,
            disabled: form.editing,
            onChange: function (event) {
              update("name", event.target.value);
            },
          }),
        ),
        field(
          tr("mcp.form.transport"),
          h(Picker, {
            block: true,
            items: [
              { id: "stdio", label: "stdio" },
              { id: "streamable-http", label: "streamable-http" },
            ],
            value: form.transport,
            ariaLabel: tr("mcp.form.transport"),
            onChange: function (next) {
              update("transport", next);
            },
          }),
        ),
        isStdio
          ? field(
              tr("mcp.form.command"),
              h("input", {
                className: "smm-input",
                value: form.command,
                onChange: function (event) {
                  update("command", event.target.value);
                },
              }),
            )
          : field(
              tr("mcp.form.url"),
              h("input", {
                className: "smm-input",
                value: form.url,
                onChange: function (event) {
                  update("url", event.target.value);
                },
              }),
            ),
        isStdio
          ? field(
              tr("mcp.form.args"),
              h("textarea", {
                className: "smm-textarea",
                style: { minHeight: 80 },
                value: form.args,
                onChange: function (event) {
                  update("args", event.target.value);
                },
              }),
            )
          : field(
              tr("mcp.form.headers"),
              h("textarea", {
                className: "smm-textarea",
                style: { minHeight: 80 },
                value: form.headers,
                onChange: function (event) {
                  update("headers", event.target.value);
                },
              }),
            ),
        isStdio
          ? field(
              tr("mcp.form.env"),
              h("textarea", {
                className: "smm-textarea",
                style: { minHeight: 80 },
                value: form.env,
                onChange: function (event) {
                  update("env", event.target.value);
                },
              }),
            )
          : null,
        isStdio
          ? field(
              tr("mcp.form.cwd"),
              h("input", {
                className: "smm-input",
                value: form.cwd,
                onChange: function (event) {
                  update("cwd", event.target.value);
                },
              }),
            )
          : null,
        field(
          tr("mcp.form.notes"),
          h("input", {
            className: "smm-input",
            value: form.notes,
            onChange: function (event) {
              update("notes", event.target.value);
            },
          }),
        ),
        h(
          "div",
          { className: "smm-form-actions" },
          h(
            "button",
            {
              type: "button",
              className: "smm-btn",
              onClick: function () {
                setForm(null);
              },
            },
            tr("action.cancel"),
          ),
          h(
            "button",
            {
              type: "button",
              className: "smm-btn smm-btn-primary",
              onClick: submit,
              disabled: busy,
            },
            tr("action.save"),
          ),
        ),
      );
    }

    // ── page ──────────────────────────────────────────────────────────────
    // The preset whose layer the panel reads through. Empty means "the
    // registry's current default". Persisted so a reload keeps the same view.
    var PRESET_STORAGE_KEY = NS + ":preset";

    function readStoredPreset() {
      try {
        var value = window.localStorage.getItem(PRESET_STORAGE_KEY);
        return typeof value === "string" ? value : "";
      } catch (e) {
        return "";
      }
    }

    function writeStoredPreset(value) {
      try {
        if (value) window.localStorage.setItem(PRESET_STORAGE_KEY, value);
        else window.localStorage.removeItem(PRESET_STORAGE_KEY);
      } catch (e) {
        // Storage unavailable; the choice simply does not persist.
      }
    }

    function useSnapshot(preset) {
      var [snapshot, setSnapshot] = useState({ phase: "idle", skills: [], servers: [], error: "" });
      var refresh = React.useCallback(function () {
        setSnapshot(function (current) {
          return Object.assign({}, current, { phase: current.phase === "ready" ? "refreshing" : "loading" });
        });
        var url = preset ? "/skill-mcp/state?preset=" + encodeURIComponent(preset) : "/skill-mcp/state";
        request(url).then(function (result) {
          if (!result.ok) {
            setSnapshot(function (current) {
              return Object.assign({}, current, { phase: "error", error: result.error });
            });
            return;
          }
          setSnapshot({
            phase: "ready",
            skills: Array.isArray(result.skills) ? result.skills : [],
            servers: Array.isArray(result.servers) ? result.servers : [],
            skillsAvailable: result.skillsAvailable !== false,
            mcpAvailable: result.mcpAvailable !== false,
            skillsError: result.skillsError,
            serversError: result.serversError,
            preset: result.preset,
            presets: result.presets,
            // Which preset this snapshot was fetched with, so a stale snapshot
            // is never mistaken for the answer to a newer choice.
            askedFor: preset || "",
            error: "",
          });
        });
      }, [preset]);
      useEffect(function () {
        refresh();
        function onVisible() {
          if (typeof document !== "undefined" && document.visibilityState === "visible") refresh();
        }
        if (typeof document !== "undefined") document.addEventListener("visibilitychange", onVisible);
        return function () {
          if (typeof document !== "undefined") document.removeEventListener("visibilitychange", onVisible);
        };
      }, [refresh]);
      return [snapshot, refresh];
    }

    // A `<select>` popup is drawn by the browser as its own window: it ignores the
    // page background, so in this dark UI the unselected rows render
    // light-on-white and are invisible. It also could not be screenshotted, so
    // there was no way to verify it. This is a small listbox we own instead.
    function Picker(props) {
      var [open, setOpen] = useState(false);
      var items = Array.isArray(props.items) ? props.items : [];

      useEffect(function () {
        if (!open) return undefined;
        function onPointerDown(event) {
          var target = event.target;
          if (target && typeof target.closest === "function" && target.closest(".smm-picker") !== null) return;
          setOpen(false);
        }
        function onKeyDown(event) {
          if (event.key === "Escape") setOpen(false);
        }
        document.addEventListener("mousedown", onPointerDown);
        document.addEventListener("keydown", onKeyDown);
        return function () {
          document.removeEventListener("mousedown", onPointerDown);
          document.removeEventListener("keydown", onKeyDown);
        };
      }, [open]);

      if (items.length === 0) return null;

      var current = items.filter(function (item) {
        return item.id === props.value;
      })[0];
      var text = current ? current.label : String(props.value || "");

      // Arrow keys walk the open menu; from the trigger they enter it.
      function moveFocus(delta) {
        var nodes = document.querySelectorAll(".smm-menu-item");
        if (nodes.length === 0) return;
        var index = Array.prototype.indexOf.call(nodes, document.activeElement);
        var next = index === -1 ? (delta > 0 ? 0 : nodes.length - 1) : (index + delta + nodes.length) % nodes.length;
        nodes[next].focus();
      }

      return h(
        "div",
        { className: props.block === true ? "smm-picker smm-picker-block" : "smm-picker" },
        props.label ? h("span", { className: "smm-preset-label" }, props.label) : null,
        h(
          "button",
          {
            type: "button",
            className: "smm-preset",
            "aria-haspopup": "listbox",
            "aria-expanded": open ? "true" : "false",
            "aria-label": props.ariaLabel || text,
            title: props.title,
            onClick: function () {
              setOpen(!open);
            },
            onKeyDown: function (event) {
              if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
              event.preventDefault();
              if (!open) {
                setOpen(true);
                return;
              }
              moveFocus(event.key === "ArrowDown" ? 1 : -1);
            },
          },
          h("span", { className: "smm-preset-value" }, text),
          h("span", { "aria-hidden": "true" }, "\u25be"),
        ),
        open
          ? h(
              "div",
              { className: "smm-menu", role: "listbox", "aria-label": props.ariaLabel || text },
              items.map(function (item) {
                return h(
                  "button",
                  {
                    key: item.id,
                    type: "button",
                    role: "option",
                    className: "smm-menu-item",
                    "aria-selected": item.id === props.value ? "true" : "false",
                    onClick: function () {
                      setOpen(false);
                      props.onChange(item.id);
                    },
                  },
                  h("span", null, item.label),
                  item.tag ? h("span", { className: "smm-menu-tag" }, item.tag) : null,
                );
              }),
            )
          : null,
      );
    }

    function PresetPicker(props) {
      var snapshot = props.snapshot;
      var presets = snapshot.presets;
      var raw = presets && Array.isArray(presets.items) ? presets.items : [];
      var items = raw.map(function (item) {
        var row = { id: item.id, label: item.name ? item.name + " (" + item.id + ")" : item.id };
        if (item.isDefault === true) row.tag = tr("preset.default");
        return row;
      });
      // Show the preset the last read actually used, so the control never lies
      // about which scope produced the list underneath it.
      var applied = snapshot.preset && snapshot.preset.applied ? snapshot.preset.applied : "";
      return h(Picker, {
        items: items,
        value: props.selected || applied,
        label: tr("preset.label"),
        title: tr("preset.hint"),
        ariaLabel: tr("preset.label") + " — " + tr("preset.hint"),
        onChange: props.onChange,
      });
    }

    function Panel() {
      var [preset, setPreset] = useState(readStoredPreset);
      var [snapshot, refresh] = useSnapshot(preset);
      var [tab, setTab] = useState("skills");
      var loading = snapshot.phase === "loading" || snapshot.phase === "refreshing";

      function choosePreset(next) {
        if (next === preset) return;
        writeStoredPreset(next);
        setPreset(next);
      }

      // A remembered preset can disappear (the profile was edited). The Host
      // answers such a read with the default scope and says so, so forget the
      // dead choice instead of sending it on every open.
      var appliedPreset = snapshot.preset && snapshot.preset.applied ? snapshot.preset.applied : "";
      useEffect(function () {
        if (snapshot.phase !== "ready") return;
        if (snapshot.askedFor !== preset) return;
        if (!preset || appliedPreset === preset) return;
        writeStoredPreset("");
        setPreset("");
      }, [preset, appliedPreset, snapshot.phase, snapshot.askedFor]);

      // The scroller reserves a scrollbar gutter (`scrollbar-gutter:stable`) but the
      // fixed header does not, so measure it and hand it to the header's
      // `padding-right`; otherwise the two columns sit half a gutter apart. Re-measure
      // on resize, where zoom or an overlay scrollbar can change the gutter width.
      useEffect(function () {
        function measure() {
          var root = document.querySelector(".smm-root");
          if (!root) return;
          var scroller = root.querySelector(".smm-scroll");
          if (!scroller) return;
          var gutter = scroller.offsetWidth - scroller.clientWidth;
          root.style.setProperty("--smm-sb", (gutter > 0 ? gutter : 0) + "px");
        }
        measure();
        window.addEventListener("resize", measure);
        return function () {
          window.removeEventListener("resize", measure);
        };
      }, [tab, loading]);

      return h(
        "div",
        { className: "smm-root", role: "region", "aria-label": tr("title") },
        h(
          "div",
          { className: "smm-topbar" },
          h(
            "div",
            { className: "smm-col" },
            h(
              "div",
              { className: "smm-head" },
              h("h1", { className: "smm-title" }, tr("title")),
              h("div", { className: "smm-spacer" }),
              h(PresetPicker, { snapshot: snapshot, selected: preset, onChange: choosePreset }),
              loading ? h("span", { className: "smm-note" }, tr("loading")) : null,
              h(
                "button",
                {
                  type: "button",
                  className: "smm-btn",
                  onClick: refresh,
                  disabled: loading,
                },
                tr("action.refresh"),
              ),
            ),
            h(
              "div",
              { className: "smm-tabs", role: "tablist" },
              h(
                "button",
                {
                  type: "button",
                  role: "tab",
                  className: "smm-tab",
                  "aria-selected": tab === "skills" ? "true" : "false",
                  onClick: function () {
                    setTab("skills");
                  },
                },
                tr("tab.skills") + " (" + (snapshot.skills ? snapshot.skills.length : 0) + ")",
              ),
              h(
                "button",
                {
                  type: "button",
                  role: "tab",
                  className: "smm-tab",
                  "aria-selected": tab === "mcp" ? "true" : "false",
                  onClick: function () {
                    setTab("mcp");
                  },
                },
                tr("tab.mcp") + " (" + (snapshot.servers ? snapshot.servers.length : 0) + ")",
              ),
            ),
          ),
        ),
        // THE only scroller in the panel. Anything that needs to scroll goes in here.
        h(
          "div",
          { className: "smm-scroll" },
          h(
            "div",
            { className: "smm-col" },
            snapshot.error ? h(ErrorLine, { error: snapshot.error + " " + tr("error.load") }) : null,
            tab === "skills"
              ? h(SkillsTab, { state: snapshot, refresh: refresh })
              : h(McpTab, { state: snapshot, refresh: refresh }),
          ),
        ),
      );
    }

    // ── sidebar glyph ─────────────────────────────────────────────────────
    var GLYPH =
      '<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><path d="M2.5 4.5h6M2.5 8h4M2.5 11.5h5"/><circle cx="11.2" cy="10.4" r="2.6"/><path d="M11.2 9.1v1.4l.9.6"/></svg>';

    function Glyph(props) {
      var size = props && typeof props.size === "number" ? props.size : 16;
      return h("span", {
        className: "smm-glyph",
        "aria-hidden": "true",
        dangerouslySetInnerHTML: { __html: GLYPH.replace('width="16" height="16"', 'width="' + size + '" height="' + size + '"') },
      });
    }

    // ── plugin body ───────────────────────────────────────────────────────
    var inject = ["slots"];

    function apply(ctx) {
      ctxRef = ctx;
      ctx.effect(installStyles, "skill-mcp-manager: styles");
      ctx.inject(["slots"], function (scope) {
        if (!scope || !scope.slots) return;
        var disposeRow = null;
        var disposePage = null;
        try {
          disposeRow = scope.slots.inject("sidebar.panellist", function () {
            return scope.slots.register(
              {
                name: "sidebar.panellist",
                id: PANEL_ID,
                order: PANEL_ORDER,
                label: function () {
                  return tr("title");
                },
              },
              Glyph,
            );
          });
          disposePage = scope.slots.inject("main", function () {
            return scope.slots.register({ name: "main", key: PANEL_ID }, Panel);
          });
        } catch (e) {
          if (disposePage !== null) {
            try {
              disposePage();
            } catch (e2) {}
          }
          if (disposeRow !== null) {
            try {
              disposeRow();
            } catch (e2) {}
          }
          disposeRow = null;
          disposePage = null;
        }
        ctx.effect(function () {
          return function () {
            if (disposePage !== null) {
              try {
                disposePage();
              } catch (e) {}
            }
            if (disposeRow !== null) {
              try {
                disposeRow();
              } catch (e) {}
            }
          };
        }, "skill-mcp-manager: panel");
      });
    }

    var exp = {};
    exp.name = "skill-mcp-manager";
    exp.inject = inject;
    exp.apply = apply;
    return exp;
  },
});
