# dsh-skill-mcp-manager

A sidebar panel and a pair of agent tools that manage **skills** and **MCP
servers** for DeepSeek Harness — the two things you end up tuning most often, and
the two that normally mean hand-editing a composition file.

Plain JavaScript, no build step, no dependencies. One bundle, one install.

## Why

DeepSeek Harness discovers skills from several places at once: project roots,
user roots, bundled packages, and whatever an agent preset mounts. MCP servers
come from profile rows and from plugins that register their own. There is no
single place that answers "what does this session actually see, and can I turn
one of them off?"

This plugin is that place. It reads through the same public services the rest of
the Harness uses — `ctx.skills`, `ctx.mcpManager`, `ctx.tools`, `ctx.webServer` —
so it can never drift from what an agent is really offered.

## What you get

**A panel, one click away.** A sidebar icon opens a full page with a **Skills**
tab and an **MCP** tab. Both share search, refresh, and inline editing.

**The same operations for the agent.** `skill_manager` and `mcp_manager` expose
the same Host methods the panel calls. The model can inspect and change the same
state the panel shows, without a second implementation that could disagree.

**Skills you own, and skills you don't.** Skills created here are ordinary
`SKILL.md` files. Any *other* skill — project, user, bundled, or external — can
be enabled or disabled without its file being touched: the manager publishes a
closed shadow candidate under the same name and lets the registry's
lowest-rank-wins rule hide the real one. Deleting an external skill is refused.

**MCP without composition edits.** Add, edit, enable, disable, remove, probe, and
restart servers from the panel or the tool. Entries are registered through
`ctx.mcpManager`, so reconnect policy, credential templates, and tool namespacing
are the platform's own rather than a reimplementation.

## Install

The package is a bundle. Install this directory through the plugin manager:

```
plugin_manager install_bundle  target: <path to this directory>
```

Then reload the Web page once. The sidebar icon appears and no profile file
needs hand editing.

## Quick start

1. Open the panel from the sidebar.
2. **Skills** tab: every skill the current preset can see, with its source,
   provider, and two invocation flags. Toggle one off and it disappears from the
   agent's catalog on its next step.
3. **MCP** tab: servers from the profile, from plugins, and ones you added here,
   each with live connection state. Probe to test an entry without touching the
   running instance.
4. Or just ask the agent — "list my skills", "disable docx", "probe the
   chrome-devtools server".

## Agent tools

### `skill_manager`

`list` · `get` · `create` · `update` · `delete` · `enable` · `disable`

`list` returns name, description, source, provider, ownership, and invocation
flags — never bodies. `get` returns the body for managed skills and a path/hint
for external ones. Deleting is limited to managed skills.

### `mcp_manager`

`list` · `get` · `add` · `update` · `remove` · `enable` · `disable` · `probe` ·
`restart`

`list` returns name, origin, live state, tool count, and a truncated error —
never entry bodies. Mutations on profile- or plugin-owned names are refused with
the reason, so the model cannot fight the composition.

## Where state lives

| Path | Content |
|---|---|
| `<DSH_HOME>/skill-mcp-manager/state.json` | Disable overrides and managed MCP entries |
| `<DSH_HOME>/skill-mcp-manager/skills/<name>/SKILL.md` | Skills written from the panel or tool |

`state.json` is written atomically and serialized through one in-process queue. A
corrupt file is quarantined as `state.json.corrupt-<timestamp>` and the manager
starts empty instead of failing. The first run imports the previous plugin's
`registry.json` once, copying rather than moving it.

Secrets never enter that document. Use the platform's `${credential:REF}`
templates in `env`, `headers`, `url`, `command`, `args`, or `cwd`; the manager
never resolves or stores a credential value itself.

## A preset is a skill scope

The panel has no agent, so it reads through one agent preset's layer — and
presets mount their own providers. The shipped `cordis` preset adds creator
skills that `standard` never lists, and `minimal` has no filesystem provider at
all. The **Preset** selector in the panel header switches the read and remembers
it, so a skill that looks "missing" is one dropdown away from being explained
instead of silently absent.

An unknown or removed preset falls back to the default scope and says so, rather
than labelling the list with the id that was asked for.

## Compatibility and limits

- Plain JavaScript, no build step, no dependency on a Harness Client package.
- Public seams only: `ctx.skills.registerProvider`, `ctx.mcpManager`,
  `ctx.tools.register`, `ctx.webServer.register`, and the `sidebar.panellist` /
  `main` slots.
- A profile without `skills`, `mcpManager`, `tools`, or `webServer` still loads;
  the affected tab or tool reports the missing service.
- The panel does not subscribe to Host events. It refreshes on open, on tab
  actions, on `visibilitychange`, and on the Refresh button.
- The session skill catalog is a durable per-step message, so a toggle reaches
  the agent on its next step rather than mid-turn.
- No MCP OAuth, no per-server tool allowlist, and no rolling replacement; those
  are the manager package's own limits.

## Regression guards

Four scripts pin the behaviour that matters most, using the real Harness rather
than a re-implementation:

```
node verify-fix.mjs            # candidate contract + drift check vs the real validator
node verify-scope-merge.mjs    # the disable gate against the real SkillRegistry
node integration-test.mjs      # fleet operations and preset scope against fakes
node verify-client-layout.mjs  # the panel layout contract in client.js
```

They locate the Harness from `DSH_HARNESS_CHECKOUT`, then `DSH_INSTALL_DIR`, then
`DSH_PROFILE_DIR`; the two that import the real registry print `SKIP` and exit 0
when none is present, so a clone on a machine without DSH still passes.

## License

MIT.
