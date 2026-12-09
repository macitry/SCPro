<div align="center">

# SCPro

**VS Code 风格的机器人代码部署控制台。**

选 Host、勾项目、点上传 —— SCPro 只打包该打包的内容，先检查目标机，
再用 rsync 传过去。

[![Python](https://img.shields.io/badge/Python-3.8%2B-3776AB?logo=python&logoColor=white)](https://www.python.org/)
[![PyQt5](https://img.shields.io/badge/PyQt5-5.15-41CD52?logo=qt&logoColor=white)](https://riverbankcomputing.com/software/pyqt/)
[![Platform](https://img.shields.io/badge/Platform-Linux-FCC624?logo=linux&logoColor=black)](#快速开始)
[![License](https://img.shields.io/badge/License-MIT-blue)](LICENSE)

[English](README.md) · 简体中文

</div>

![SCPro 主界面](docs/screenshot.png)

## 为什么用 SCPro

手动部署一个 ROS 2 工作区，意味着你要同时记住六个路径、一个 SSH 别名、一个端口、
一个密码和一堆 `--exclude` 参数，而且每块板子都要重来一遍。
SCPro 把它变成：**选 Host、勾项目、上传**。

- **单一事实来源** —— Host 来自 `~/.ssh/config`，项目集中在 `projects.yaml`，
  不用在终端之间复制粘贴路径。
- **按规则分发** —— `*-mc` 和 `*-ai` 可以落到不同目录，第一条命中的规则生效；
  上传前就能看到解析出的远端路径。
- **默认安全** —— 远端删除默认关闭；传输前先检查远端目录写权限；
  清理本地包之前校验路径，绝不动源码目录。
- **自包含** —— 界面、部署引擎和配置模板放在一起，整个目录可以单独拷走运行。

## 功能

**部署**

- 串行任务队列、实时日志、逐项成功/失败统计，失败的可以直接一键重试
- 预检：必需命令、源码目录、Host 规则命中、远端目录写权限
- `rsync` 增量上传；超过阈值（默认 10 MB）的文件显示百分比、速度、已传大小和剩余时间
- 停止时先向整个进程组发 `SIGTERM`，5 秒后 `SIGKILL`；连续 10 分钟无输出自动停止

**Host 与项目**

- Host 列表从 `~/.ssh/config` 同步，支持忽略名单、端口覆盖、在线/离线状态
- 顶部实时显示当前 Host 的 **ping 延迟**（优先 ICMP，被防火墙挡掉时自动回退到
  TCP 握手），绿 / 黄 / 红三档；点一下标签立刻重测。间隔与开关见
  `settings.json` 的 `ping_interval_ms`（默认 3000）和 `ping_enabled`
- 侧栏可直接新增 / 删除 Host，改动写入 `~/.ssh/config`（自动备份 `.bak`）并同步项目副本
- 项目库用卡片网格展示全部项目，支持搜索与「已在工作台 / 有错误 / 无规则」筛选
- 工作台只放常用项目：左侧 32px 紧凑列表，右侧详情展示本地源码、远端路径、
  命中的 Host 规则与排除项；同一屏能看到的项目数是旧布局的两倍
- 每个项目可配多条通配规则，编辑器里实时预览命中结果
- 远端目录浏览：以项目的远端落地目录为起点，按需展开子目录、逐级向上、随时刷新，
  并能就地重命名文件或目录
- HTML 项目编辑器：选择源码目录、远端目录名、按顺序排列的 Host 规则、
  排除模板与按需展开的排除文件树
- 工作台顺序可拖拽调整，勾选与当前项目跨重启记忆

**界面**

- 跟随本机 VS Code 配色与文件图标（读取 `~/.config/Code/User/settings.json`，
  读不到时回退内置浅色/深色配色）
- 无边框窗口 + 自绘标题栏 + 悬浮拉伸手柄 + 系统托盘
- 中英文界面运行时切换；日志、队列、面板高度都会持久化

## 工作原理

```
┌──────────────────────────────┐
│ web/  (HTML · CSS · JS)      │  纯界面，无构建步骤
└───────────┬──────────────────┘
            │ scpro:// 命令              ▲ window.scpro* 回调
┌───────────▼──────────────────┐         │
│ main.py — Bridge             │─────────┘
│  队列 · QProcess · 日志       │
├──────────────────────────────┤
│ backend.py → deploy_core.py  │  配置、Host、项目、密码
├──────────────────────────────┤
│ deploy/deploy_one.sh         │  打包 → SSH 检查 → rsync → 清理
└──────────────────────────────┘
```

界面本身不实现部署逻辑：它拼出的命令与你在终端手敲的完全一致，
再把子进程输出实时送回日志面板。

## 插件

插件就是一个目录，放进 `plugins/`（安装模式下也可放 `~/.config/scpro/plugins/`），重启即生效：

```
plugins/mem-monitor/
├── plugin.json    # id、名称、图标、入口、面板
├── plugin.py      # class Plugin：on_load / handle / on_unload
└── panel.html     # 可选，在 iframe 里运行的 webview 面板
```

每个插件在活动栏有一个图标和一个全尺寸面板。前端用 `plugin/<id>/<action>` 命令调用 Python，
Python 用 `context.ui(event, data)` 推事件回面板；宿主还会推送 `theme` 事件让面板跟随 VS Code 主题。
完整约定见 [plugins/README.md](plugins/README.md)。

![内存监控插件](docs/plugin-memory.png)

内置的 **mem-monitor** 读取 cgroup v2 的 `memory.current` / `memory.peak` / `memory.swap.current`
和 `/proc/meminfo`，把同名多进程（比如飞书 3 个进程）合并成一行；点「清理」会往目标 cgroup 的
`memory.reclaim` 写值回收页缓存（失败时回退到 `pkexec` / `sudo -n`），「整机清理缓存」执行
`sync` + `drop_caches`。注意：回收页缓存不会释放应用堆内存，Electron 应用要重启才会真正降下来。

![文件传输插件](docs/plugin-transfer.png)

内置的 **file-transfer** 左边是本地目录、右边是当前 Host 的目录（走 `ssh` + `find` 实时读取），
在任意一栏勾选条目，点「→ 上传」或「← 下载」，目标就是对面那一栏当前所在的路径。传输用 `rsync`
（保留时间戳和权限、单文件也带进度），双向都不限文件类型。认证直接复用部署那套：`~/.ssh/config`
里的 Host 加 `deploy_secrets.yaml` 里的密码（走 `sshpass`），没存密码就用密钥；远端只要装了
`rsync` 即可。

上传前会先查远端有没有同名条目，有就只问一次：确认后把原件就地改名成 `<名字>.bak_<时间戳>`，
再开始传；传失败会自动把备份改回原名。本次运行里传上去的文件可以再删掉——删除时把 `.bak_`
备份还原回原名，上传前就已经存在的文件不在可删范围里。

## 快速开始

```bash
git clone https://github.com/<your-org>/SCPro.git
cd SCPro

sudo apt install python3-pyqt5.qtwebengine python3-yaml rsync openssh-client
# 可选：使用密码认证的 Host 需要 sshpass
sudo apt install sshpass

./main.py            # 启动界面
./main.py --check    # 不开窗口，打印解析后的 Host / 项目
```

可选的桌面集成（便携安装）：

```bash
./install.sh               # 安装到应用菜单
./install.sh --autostart   # 同时开启开机自启
```

### 安装 deb 包

每次打 tag 发布时都会自动构建 `.deb`，从
[Releases](https://github.com/macitry/SCPro/releases) 下载后：

```bash
sudo apt install ./scpro_2.2.1_all.deb
scpro
```

程序安装到 `/usr/share/scpro`，用户数据分别放在
`~/.config/scpro`、`~/.local/state/scpro` 和 `~/.cache/scpro`。
打包与 PPA 流程见 [docs/PACKAGING.md](docs/PACKAGING.md)。

### 首次运行

真实配置**不会**进仓库。首次启动时把内置的 `*.example.*` 模板复制到当前配置目录
（便携模式是 `deploy/`，安装模式是 `~/.config/scpro`），这些副本都写进了 `.gitignore`：

| 配置文件 | 模板 | 用途 |
| --- | --- | --- |
| `projects.yaml` | `projects.example.yaml` | 项目、Host 规则、排除模板 |
| `deploy_config.yaml` | `deploy_config.example.yaml` | 当前 Host、目录后缀、`workspace_root` |
| `deploy_secrets.yaml` | `deploy_secrets.example.yaml` | SSH 密码（生成时权限 `600`） |
| `ssh_config` | `ssh_config.example` | `~/.ssh/config` 的镜像 / 兜底 |
| `robot_connections.yaml` | `robot_connections.example.yaml` | 老配置的密码键映射（可选） |

### 文件位置

| 模式 | 触发条件 | 配置 | 日志 | 缓存 |
| --- | --- | --- | --- | --- |
| 便携 | 程序目录可写（git clone、拷贝的文件夹） | `deploy/` | `logs/` | `upload_tmp/`、`web/assets/` |
| 安装 | 程序目录只读（deb 包） | `~/.config/scpro` | `~/.local/state/scpro/logs` | `~/.cache/scpro` |

支持 `XDG_CONFIG_HOME`、`XDG_STATE_HOME`、`XDG_CACHE_HOME`；
`SCPRO_PORTABLE=0` 或 `1` 可强制指定模式。

## 配置

一个项目 = 一个本地目录 + 若干条 Host 规则：

```yaml
projects:
  demo_repo:
    local_src: "demo/robot_ws"        # 相对 workspace_root，也可写绝对路径或 ~
    remote_name: "demo_repo"          # 远端目录名
    targets:                          # 按顺序匹配，第一条命中即用
      - match: "*-mc"
        base: "/home/robot/workspace"
        subdir: "."
      - match: "*-ai"
        base: "/home/robot/workspace"
        subdir: "."
    excludes:
      use: ros2_pkg                   # build/、log/、.git、缓存等
      add: ["*.deb"]
```

最终远端路径为 `<base>/<subdir>/<remote_name><后缀>/`，
后缀由 `deploy_config.yaml` 决定（`-` 表示不加，留空则用当天日期）。

### SSH 配置同步

点界面上的刷新按钮时：

| `~/.ssh/config` | 行为 |
| --- | --- |
| 存在 | 以它为准，并覆盖项目内 `deploy/ssh_config` |
| 不存在 | 用项目内 `deploy/ssh_config` 初始化它（`~/.ssh` 0700，文件 0600） |

`deploy/deploy_one.sh` 直接用 `deploy_core.py` 解析 Host（规则只有一份实现），
所以 GUI 和命令行不可能走偏。需要时可用 `DEPLOY_SSH_CONFIG=/path/to/config` 显式指定。

## 命令行

部署引擎可以脱离界面单独使用：

```bash
./deploy/deploy_one.sh demo_repo --host demo-mc --plan      # 只解析
./deploy/deploy_one.sh demo_repo --host demo-mc --dry-run   # 预演，不写文件
./deploy/deploy_one.sh demo_repo --host demo-mc --pack-only # 只做本地打包
./deploy/deploy_one.sh demo_repo --host demo-mc --yes       # 真正上传
```

| 参数 | 说明 |
| --- | --- |
| `--host <别名>` | 目标 Host（默认取 `current_host`） |
| `--plan` | 只打印解析结果 |
| `--dry-run` | 预演本地/远端变化 |
| `--pack-only` | 只生成本地包 |
| `--skip-copy` | 跳过打包，直接上传已有包 |
| `--keep-package` | 上传后保留本地包 |
| `--delete-remote` | 删除远端多余文件（默认关闭） |
| `--suffix <值>` / `--no-suffix` | 覆盖目录后缀 |
| `--src <目录>` / `--dst <目录>` | 覆盖源码 / 打包目录 |
| `--yes` | 跳过交互确认 |

## 目录结构

```
SCPro/
├── main.py                  # 窗口、标题栏、托盘、队列、scpro:// 桥
├── backend.py               # 界面与部署核心之间的适配层
├── deploy_core.py           # 配置、Host、项目、密码（无 Qt）
├── vscode_theme.py          # 读取 VS Code 主题/图标到 web/assets
├── install.sh               # 应用菜单 / 开机自启（便携安装）
├── scpro.svg                # 应用与托盘图标
├── LICENSE                  # MIT
├── debian/                  # Debian/Ubuntu 打包（不依赖 debhelper）
├── docs/                    # 截图、社交预览、打包说明
├── deploy/
│   ├── deploy_one.sh        # 部署引擎
│   ├── resolve.py           # shell 适配层：复用 deploy_core 的规则，不重写一遍
│   ├── rsync_progress.py    # 大文件进度
│   └── *.example.*          # 配置模板（本地副本已被 gitignore）
├── logs/                    # 运行日志，保留最近 30 份
├── upload_tmp/              # 本地打包目录，可随时清空
└── web/                     # HTML/CSS/JS 界面
```

## 安全说明

- 密码保存在本地 `deploy/deploy_secrets.yaml`（权限 `600`），运行时通过
  `SSHPASS` 环境变量交给 `sshpass`，不会出现在命令行参数里。
- 敏感内容不进仓库：本地配置、密码、日志、打包缓存、界面设置都被 `.gitignore` 排除。
- `--delete-remote` 默认关闭，只能在设置里显式开启。
- 主机密钥变更时会先确认，再删除旧记录并接受新密钥。

## 开发

- `./main.py --check` 打印解析后的 Host / 项目，排查 YAML 很方便。
- **部署规则只有一份实现**：Host 解析、ignore 过滤、端口覆盖、排除模板展开、
  目录后缀、源码路径全在 `deploy_core.py`；`deploy/deploy_one.sh` 通过
  `deploy/resolve.py` 复用，不要在 shell 里再写一份。
- 日志写到 `logs/scpro_<时间戳>.log`，自动只保留最近 30 份。
- 没有构建步骤：改完 `web/*` 重启应用即可。
- JS → Python 走 `scpro://` 导航协议，Python → JS 用 `runJavaScript`；
  不需要 QWebChannel，也不需要 Node 工具链。
- 本地构建 deb：`dpkg-buildpackage -b -us -uc -d`（构建规则不依赖 debhelper）。

## 许可证

[MIT](LICENSE) © 2026 macitry。

第三方资源：codicon 字体与样式表来自 Visual Studio Code（MIT），详见
`debian/copyright`。folder/file 图标**不随包分发**——运行时从用户本机的
VS Code 图标主题生成。
