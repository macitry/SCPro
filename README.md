<div align="center">

# SCPro

**A VS Code–styled deployment console for robot software.**

Pick a host, tick the packages, press upload — SCPro packs only what matters,
verifies the target, and streams it over rsync.

[![Python](https://img.shields.io/badge/Python-3.8%2B-3776AB?logo=python&logoColor=white)](https://www.python.org/)
[![PyQt5](https://img.shields.io/badge/PyQt5-5.15-41CD52?logo=qt&logoColor=white)](https://riverbankcomputing.com/software/pyqt/)
[![Platform](https://img.shields.io/badge/Platform-Linux-FCC624?logo=linux&logoColor=black)](#quick-start)
[![License](https://img.shields.io/badge/License-MIT-blue)](LICENSE)

[English](README.md) · [简体中文](README.zh-CN.md)

</div>

![SCPro main window](docs/screenshot-en.png)

## Why SCPro

Deploying a ROS 2 workspace by hand means keeping six paths, an SSH alias, a port,
a password and a list of `--exclude` flags in your head — and repeating the whole
ritual for every board. SCPro turns that into: **pick a host, tick projects, upload**.

- **One source of truth** — hosts come from `~/.ssh/config`, projects live in a single
  `projects.yaml`. No more copying paths between terminals.
- **Rule-based routing** — `*-mc` and `*-ai` hosts can land in different directories;
  the first matching rule wins, and you see the resolved remote path before uploading.
- **Safe by default** — remote deletion is opt-in, the remote directory is checked for
  write access *before* transfer, and local package paths are validated before cleanup.
- **Self-contained** — GUI, deploy engine and config templates ship together. Copy the
  folder anywhere and it still runs.

## Features

**Deployment**

- Serial queue with live log streaming, per-project success/failure summary and one-click
  retry of failed items
- Preflight checks: required commands, source directory, host rule match, remote write
  access
- Incremental upload via `rsync`; big files (> 10 MB by default) show percentage, speed,
  transferred size and ETA
- Stop sends `SIGTERM` to the whole process group, then `SIGKILL` after 5 s; a task that
  produces no output for 10 minutes is stopped automatically

**Hosts & projects**

- Host list synced from `~/.ssh/config`, with ignore patterns, port overrides and live
  online/offline status
- **Live ping latency** for the selected host in the toolbar (ICMP first, automatic
  TCP-handshake fallback when ICMP is firewalled), colour-coded green / yellow / red;
  click the badge to re-measure. Tune with `ping_interval_ms` (default 3000) and
  `ping_enabled` in `settings.json`
- Add or remove hosts from the sidebar; changes go to `~/.ssh/config` with a `.bak`
  backup and are mirrored to the project copy
- A project library shows every project as a card grid, with search and
  "in workspace / with errors / no rule" filters
- The workspace keeps only the projects you care about: a compact 32 px list on the
  left, a detail pane on the right showing local source, remote path, matched host rule
  and excludes — twice as many projects fit on screen as in the old layout
- Wildcard target rules per project, with a hit preview in the editor
- Remote browser: starts at the project's remote directory, expands subdirectories
  on demand, walks up level by level, refreshes, and renames files or folders in place
- HTML project editor: local source picker, remote directory name, ordered host rules,
  exclude profiles and a lazily expanded exclusion tree
- Drag to reorder the workspace; the selection and active project are remembered across
  restarts

**Plugins**

- Plug-in directory with a `plugin.json` manifest: drop a folder into `plugins/`, no build step
- Plugins contribute an activity-bar icon and an isolated webview panel (iframe), like a tiny VS Code extension
- Bundled **Memory Monitor**: per-app memory usage from cgroup v2, one-click reclaim of a single
  app's file cache, and a system-wide `drop_caches` action

**Look & feel**

- VS Code color themes and file icons, resolved from your own
  `~/.config/Code/User/settings.json` (falls back to a built-in light/dark palette)
- Frameless window with a self-drawn title bar, floating resize handles, system tray
- Chinese / English UI, switchable at runtime; logs, queue state and panel height persist

## How it works

```
┌──────────────────────────────┐
│ web/  (HTML · CSS · JS)      │  UI only — no build step
└───────────┬──────────────────┘
            │ scpro:// commands          ▲ window.scpro* callbacks
┌───────────▼──────────────────┐         │
│ main.py — Bridge             │─────────┘
│  queue · QProcess · logging  │
├──────────────────────────────┤
│ backend.py → deploy_core.py  │  config, hosts, projects, secrets
├──────────────────────────────┤
│ deploy/deploy_one.sh         │  pack → SSH check → rsync → cleanup
└──────────────────────────────┘
```

The GUI never implements deployment logic itself: it builds exactly the same command
line you would run in a terminal and streams its output back into the log panel.

## Plugins

A plugin is a folder — drop it into `plugins/` (or `~/.config/scpro/plugins/`) and restart:

```
plugins/mem-monitor/
├── plugin.json    # id, name, icon, entry, panel
├── plugin.py      # class Plugin: on_load / handle / on_unload
└── panel.html     # optional webview panel, runs in an iframe
```

Each plugin gets an activity-bar icon and a full-size panel. The UI talks to Python through
`plugin/<id>/<action>` commands; Python pushes events back with `context.ui(event, data)`,
and a `theme` event keeps the panel in sync with the VS Code theme. The full contract lives in
[plugins/README.md](plugins/README.md).

![Memory monitor plugin](docs/plugin-memory.png)

The bundled **mem-monitor** plugin samples cgroup v2 (`memory.current`, `memory.peak`,
`memory.swap.current`) plus `/proc/meminfo`, merges multi-process apps (three Feishu processes
become one row), and reclaims a chosen app's page cache by writing to `memory.reclaim`
(falls back to `pkexec` / `sudo -n`). The system-wide button runs `sync` + `drop_caches`.
Note that page-cache reclaim does not shrink an app's heap — Electron apps need a restart for that.

![File transfer plugin](docs/plugin-transfer.png)

The bundled **file-transfer** plugin puts your local disk on the left and the current host on the
right; tick items in one pane and push them to the directory open in the other. Transfers run on
`rsync` (timestamps and permissions preserved, per-file progress), so anything can be moved in both
directions without leaving the app. It reuses the deploy credentials — the `~/.ssh/config` alias plus
the password from `deploy_secrets.yaml` through `sshpass`, or the key when no password is stored —
and only asks for `rsync` on the remote side.

Before an upload it checks the host for same-named entries and asks once; confirming renames each
one in place to `<name>.bak_<timestamp>` and only then uploads, so a failed transfer rolls the
original back. Files uploaded during the current run can be deleted again — deleting restores the
`.bak_` copy, and anything that already existed on the host before the upload is never touched.

## Quick start

```bash
git clone https://github.com/<your-org>/SCPro.git
cd SCPro

sudo apt install python3-pyqt5.qtwebengine python3-yaml rsync openssh-client
# optional: password-based SSH hosts need sshpass
sudo apt install sshpass

./main.py            # launch
./main.py --check    # print resolved hosts/projects without opening a window
```

Optional desktop integration (portable install):

```bash
./install.sh               # application menu entry
./install.sh --autostart   # also start on login
```

### Install from a package

A `.deb` is built automatically for every tagged release — grab it from
[Releases](https://github.com/macitry/SCPro/releases), then:

```bash
sudo apt install ./scpro_2.2.1_all.deb
scpro
```

The package installs the program to `/usr/share/scpro` and keeps per-user data in
`~/.config/scpro`, `~/.local/state/scpro` and `~/.cache/scpro`.
See [docs/PACKAGING.md](docs/PACKAGING.md) for building packages and the PPA workflow.

### First run

Real configuration is **never** committed. On first launch the bundled
`*.example.*` templates are copied into the active configuration directory
(`deploy/` in portable mode, `~/.config/scpro` when installed), and those copies
are listed in `.gitignore`:

| Config file | Template | Purpose |
| --- | --- | --- |
| `projects.yaml` | `projects.example.yaml` | Projects, host rules, exclude profiles |
| `deploy_config.yaml` | `deploy_config.example.yaml` | Current host, directory suffix, `workspace_root` |
| `deploy_secrets.yaml` | `deploy_secrets.example.yaml` | SSH passwords (created with mode `600`) |
| `ssh_config` | `ssh_config.example` | Mirror / fallback of `~/.ssh/config` |
| `robot_connections.yaml` | `robot_connections.example.yaml` | Legacy password-key mapping (optional) |

### Where files live

| Mode | Selected when | Configuration | Logs | Cache |
| --- | --- | --- | --- | --- |
| Portable | the program directory is writable (git clone, copied folder) | `deploy/` | `logs/` | `upload_tmp/` and `web/assets/` |
| Installed | the program directory is read-only (deb package) | `~/.config/scpro` | `~/.local/state/scpro/logs` | `~/.cache/scpro` |

`XDG_CONFIG_HOME`, `XDG_STATE_HOME` and `XDG_CACHE_HOME` are honoured;
`SCPRO_PORTABLE=0` or `1` forces a mode.

## Configuration

A project is a local directory plus one or more host rules:

```yaml
projects:
  demo_repo:
    local_src: "demo/robot_ws"        # relative to workspace_root, or absolute / ~
    remote_name: "demo_repo"          # target directory name
    targets:                          # first matching rule wins
      - match: "*-mc"
        base: "/home/robot/workspace"
        subdir: "."
      - match: "*-ai"
        base: "/home/robot/workspace"
        subdir: "."
    excludes:
      use: ros2_pkg                   # build/, log/, .git, caches ...
      add: ["*.deb"]
```

The resolved remote path is `<base>/<subdir>/<remote_name><suffix>/`, where the suffix
comes from `deploy_config.yaml` (`-` means none, empty means today's date).

### SSH config sync

Clicking the refresh button in the header:

| `~/.ssh/config` | Behaviour |
| --- | --- |
| exists | Used as the source of truth, then copied to `deploy/ssh_config` |
| missing | `deploy/ssh_config` initializes it (`~/.ssh` 0700, file 0600) |

`deploy/deploy_one.sh` resolves hosts through `deploy_core.py` itself, so the GUI and
CLI cannot drift apart. Override with `DEPLOY_SSH_CONFIG=/path/to/config` if needed.

## Command line

The deploy engine works without the GUI:

```bash
./deploy/deploy_one.sh demo_repo --host demo-mc --plan      # resolve only
./deploy/deploy_one.sh demo_repo --host demo-mc --dry-run   # preview, write nothing
./deploy/deploy_one.sh demo_repo --host demo-mc --pack-only # local package only
./deploy/deploy_one.sh demo_repo --host demo-mc --yes       # upload
```

| Flag | Meaning |
| --- | --- |
| `--host <alias>` | Target host (defaults to `current_host`) |
| `--plan` | Print resolved paths, do nothing |
| `--dry-run` | Preview local/remote changes |
| `--pack-only` | Build the local package only |
| `--skip-copy` | Upload an existing package |
| `--keep-package` | Keep the local package after upload |
| `--delete-remote` | Delete remote files missing locally (opt-in) |
| `--suffix <v>` / `--no-suffix` | Override the directory suffix |
| `--src <dir>` / `--dst <dir>` | Override source / package directory |
| `--yes` | Skip interactive confirmation |

## Project structure

```
SCPro/
├── main.py                  # window, title bar, tray, queue, scpro:// bridge
├── backend.py               # adapter between UI and deploy core
├── deploy_core.py           # config, hosts, projects, secrets (no Qt)
├── vscode_theme.py          # reads VS Code theme/icons into web/assets
├── install.sh               # desktop entry / autostart (portable)
├── scpro.svg                # app and tray icon
├── LICENSE                  # MIT
├── debian/                  # Debian/Ubuntu packaging (no debhelper needed)
├── docs/                    # screenshots, social card, packaging guide
├── deploy/
│   ├── deploy_one.sh        # deployment engine
│   ├── resolve.py           # shell adapter: reuse deploy_core rules, no duplicates
│   ├── rsync_progress.py    # big-file progress for rsync
│   └── *.example.*          # config templates (local copies are gitignored)
├── logs/                    # runtime logs, last 30 kept
├── upload_tmp/              # local packages, safe to clear
└── web/                     # HTML/CSS/JS UI
```

## Security notes

- Passwords are stored locally in `deploy/deploy_secrets.yaml` (mode `600`) and passed to
  `sshpass` through the `SSHPASS` environment variable, not through `argv`.
- Nothing secret is committed: local configs, secrets, logs, cached packages and settings
  are all ignored by `.gitignore`.
- `--delete-remote` is disabled by default and can only be enabled from Settings.
- When a host key changes, SCPro asks before removing the old entry and accepting the new one.

## Development

- `./main.py --check` prints the resolved host/project state — handy for debugging YAML.
- **Deployment rules live in exactly one place**: host parsing, ignore filtering, port
  overrides, exclude-template expansion, name suffix and source paths are all in
  `deploy_core.py`. `deploy/deploy_one.sh` reuses them through `deploy/resolve.py`
  instead of keeping a second copy.
- Logs are written to `logs/scpro_<timestamp>.log` and rotated to the last 30 files.
- There is no build step: edit `web/*` and restart the app.
- JS → Python uses the `scpro://` navigation scheme; Python → JS uses `runJavaScript`.
  No QWebChannel, no bundler, no Node toolchain.
- Build a Debian package locally with `dpkg-buildpackage -b -us -uc -d`
  (the rules do not require debhelper).

## License

[MIT](LICENSE) © 2026 macitry.

Third-party assets: the codicon font and stylesheet come from Visual Studio Code (MIT)
and are documented in `debian/copyright`. The folder/file icons are **not** distributed
— they are generated at runtime from the VS Code icon theme installed on the user's
machine.
