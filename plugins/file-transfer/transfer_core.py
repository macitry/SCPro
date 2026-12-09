#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""文件传输插件的纯函数层：远端命令构造、列表/进度解析。

不依赖 Qt，也不碰网络，方便单独测试。真正的进程由 plugin.py 起。
"""

from __future__ import annotations

import os
import re
import shlex
import shutil

# 和远端目录树用的是同一套 find 格式：类型 \t 大小 \t mtime \t 名字
REMOTE_LIST_FORMAT = r"%y\t%s\t%T@\t%f\n"

# 传输时保留 递归/链接/时间/权限，但不带 -o/-g（非 root 会一堆 chown 警告）
RSYNC_FLAGS = ["-rltp", "-s", "--info=progress2", "--human-readable", "--partial"]


# ---------------------------------------------------------------- 主机 / 认证
def ssh_options(host: dict) -> list:
    """和主程序的连接测试保持同一套参数。"""
    opts = [
        "-p", str(host.get("port") or 22),
        "-o", "ConnectTimeout=8",
        "-o", "StrictHostKeyChecking=accept-new",
        "-o", "LogLevel=ERROR",
    ]
    if host.get("secret"):
        opts += ["-o", "NumberOfPasswordPrompts=1"]
    else:
        opts += ["-o", "BatchMode=yes"]
    return opts


def target(host: dict) -> str:
    user = str(host.get("user") or "")
    name = str(host.get("host") or "")
    return "%s@%s" % (user, name) if user else name


def describe(host: dict) -> str:
    return "%s:%s" % (target(host), host.get("port") or 22)


def ssh_command(host: dict, remote_cmd: str):
    """返回 (argv, env)。有密码且装了 sshpass 时走 sshpass -e。"""
    args = ssh_options(host) + [target(host), remote_cmd]
    if host.get("secret") and shutil.which("sshpass"):
        return ["sshpass", "-e", "ssh"] + args, {"SSHPASS": host["secret"]}
    return ["ssh"] + args, {}


# ---------------------------------------------------------------- 远端目录
# 只认 ~、~/… 和 ~user/…，其它以 ~ 开头的怪东西一律按普通路径加引号（避免注入）
_TILDE_RE = re.compile(r"^(~[A-Za-z0-9_.\-]*)(/.*)?$")


def shell_ref(path: str) -> str:
    """把路径变成远端 shell 里的一个安全词。

    注意 ~ 不能走 shlex.quote（引号会阻止波浪号展开）：~ 换成 "$HOME"，
    ~user 保持原样交给 shell 展开。
    """
    path = (path or "~").strip() or "~"
    match = _TILDE_RE.match(path)
    if match:
        head = match.group(1)
        rest = (match.group(2) or "")[1:]
        prefix = '"$HOME"' if head == "~" else head
        return prefix if not rest else prefix + "/" + shlex.quote(rest)
    return shlex.quote(path)


def remote_list_command(path: str) -> str:
    """先 cd 到目标目录并打印规范化后的绝对路径，再列一层。

    一行命令拿到「真实路径 + 条目」，少一次往返；~ 的展开交给远端 shell。
    """
    return ("cd -- %s && pwd && find . -mindepth 1 -maxdepth 1 -printf %s"
            % (shell_ref(path), shlex.quote(REMOTE_LIST_FORMAT)))


def parse_remote_listing(ok: bool, stdout: str, stderr: str):
    """返回 (绝对路径, 条目列表, 错误)。"""
    if not ok:
        message = stderr.strip().splitlines()
        return "", [], (message[-1] if message else "读取远端目录失败")
    lines = stdout.splitlines()
    path = lines[0].strip() if lines else ""
    entries = []
    for line in lines[1:]:
        if not line.strip():
            continue
        parts = line.split("\t", 3)
        if len(parts) != 4:
            continue
        kind, size, mtime, name = parts
        if name in ("", ".", ".."):
            continue
        try:
            size_value = int(size)
        except ValueError:
            size_value = 0
        try:
            mtime_value = int(float(mtime))
        except ValueError:
            mtime_value = 0
        entries.append({
            "name": name,
            "dir": kind == "d",
            "link": kind == "l",
            "size": size_value,
            "mtime": mtime_value,
        })
    entries.sort(key=lambda item: (not item["dir"], item["name"].lower()))
    return path, entries, ""


# ---------------------------------------------------------------- 本地目录
def parent_of(path: str) -> str:
    clean = (path or "/").rstrip("/") or "/"
    parent = os.path.dirname(clean)
    return parent or "/"


def list_local(path: str):
    """返回 (绝对路径, 父目录, 条目列表, 错误)。"""
    real = os.path.abspath(os.path.expanduser(path or "~"))
    entries = []
    error = ""
    try:
        with os.scandir(real) as scanner:
            for entry in scanner:
                try:
                    is_dir = entry.is_dir(follow_symlinks=False)
                    stat = entry.stat(follow_symlinks=False)
                except OSError:
                    is_dir, stat = False, None
                entries.append({
                    "name": entry.name,
                    "dir": is_dir,
                    "link": entry.is_symlink(),
                    "size": 0 if (is_dir or stat is None) else stat.st_size,
                    "mtime": int(stat.st_mtime) if stat else 0,
                })
    except OSError as exc:
        error = "读取目录失败: %s" % (exc.strerror or exc)
    entries.sort(key=lambda item: (not item["dir"], item["name"].lower()))
    return real, parent_of(real), entries, error


# ---------------------------------------------------------------- 传输
def rsync_command(host: dict, sources: list, dest: str, direction: str):
    """返回 (argv, env)。direction 是 upload（本地→远端）或 download。"""
    e = " ".join(["ssh"] + ssh_options(host))
    env = {}
    if host.get("secret") and shutil.which("sshpass"):
        e = "sshpass -e " + e
        env = {"SSHPASS": host["secret"]}

    argv = ["rsync"] + RSYNC_FLAGS + ["-e", e]
    if direction == "upload":
        base = (dest or "/").rstrip("/") or "/"
        remote_dest = "%s:%s" % (target(host), base)
        if not remote_dest.endswith("/"):
            remote_dest += "/"
        argv += list(sources) + [remote_dest]
    else:
        argv += ["%s:%s" % (target(host), item) for item in sources] + [dest]
    return argv, env


# ---------------------------------------------------------------- 同名检查 / 备份
def remote_names(sources: list) -> list:
    """本地源在远端对应的名字（basename），去重保序。"""
    names = []
    for item in sources:
        name = os.path.basename(str(item).rstrip("/"))
        if name and name not in names:
            names.append(name)
    return names


def conflict_check_command(dest: str, names: list) -> str:
    """逐项判断远端是否已存在，输出 EXIST/NEW 两列。"""
    if not names:
        return "true"
    listing = " ".join(shlex.quote(name) for name in names)
    return (
        "cd -- %s && for p in %s; do "
        "if [ -e \"$p\" ] || [ -L \"$p\" ]; then printf 'EXIST\\t%%s\\n' \"$p\"; "
        "else printf 'NEW\\t%%s\\n' \"$p\"; fi; done"
        % (shell_ref(dest), listing)
    )


def parse_conflicts(stdout: str):
    """返回 (已存在的名字列表, 不存在的名字列表)。"""
    exists, fresh = [], []
    for line in stdout.splitlines():
        kind, _sep, name = line.partition("\t")
        if not name:
            continue
        if kind == "EXIST":
            exists.append(name)
        elif kind == "NEW":
            fresh.append(name)
    return exists, fresh


def backup_name(name: str, stamp: str) -> str:
    return "%s.bak_%s" % (name, stamp)


def backup_command(dest: str, names: list, stamp: str) -> str:
    """把同名条目就地改名成 <名字>.bak_<时间戳>，输出 BAK\t原名\t备份名。"""
    if not names:
        return "true"
    listing = " ".join(shlex.quote(name) for name in names)
    base = "\"$p.bak_%s\"" % stamp
    return (
        "cd -- %s && for p in %s; do "
        "if [ -e \"$p\" ] || [ -L \"$p\" ]; then "
        "b=%s; n=1; while [ -e \"$b\" ] || [ -L \"$b\" ]; do b=\"${b}_$n\"; n=$((n+1)); done; "
        "if mv -- \"$p\" \"$b\"; then printf 'BAK\\t%%s\\t%%s\\n' \"$p\" \"$b\"; fi; fi; done"
        % (shell_ref(dest), listing, base)
    )


def parse_backups(stdout: str) -> dict:
    """BAK\t原名\t备份名 → {原名: 备份名}。"""
    backups = {}
    for line in stdout.splitlines():
        parts = line.split("\t")
        if len(parts) == 3 and parts[0] == "BAK" and parts[1] and parts[2]:
            backups[parts[1]] = parts[2]
    return backups


def restore_command(items: list) -> str:
    """items: [(目标绝对路径, 备份绝对路径或 "")]。先删再还原，链式执行。"""
    steps = []
    for path, backup in items:
        steps.append("rm -rf -- %s" % shlex.quote(path))
        if backup:
            steps.append("mv -- %s %s" % (shlex.quote(backup), shlex.quote(path)))
    return " && ".join(steps) if steps else "true"


def parse_progress(text: str):
    """从 rsync 的输出里取「最新一条带百分比的进度」。

    --info=progress2 用 \\r 覆盖同一行，所以按 \\r 和 \\n 一起切。
    返回 (percent 或 None, 该行文本)。
    """
    for raw in reversed(re.split(r"[\r\n]+", text)):
        line = raw.strip()
        if not line:
            continue
        match = re.search(r"(\d+)%", line)
        if match:
            return int(match.group(1)), line
    return None, ""


def progress_summary(text: str) -> str:
    """把 rsync 最后一行进度整理成简短的展示文本。"""
    percent, line = parse_progress(text)
    if percent is None:
        return ""
    line = re.sub(r"\s+", " ", line).strip()
    return line
