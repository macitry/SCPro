#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""文件传输插件：在本地和当前 Host 之间互传文件/目录。

宿主约定（见 plugin_host.py）：
    Plugin(context)
        on_load()            加载完成
        handle(action, p)    前端 plugin/file-transfer/<action> 命令
        on_unload()          退出时收尾

远端命令全部走 ssh/rsync，认证方式与主程序的连接测试一致：
有密码且装了 sshpass 时用 `sshpass -e`，否则走 `BatchMode=yes`。
"""

from __future__ import annotations

import os
import posixpath
import sys
from datetime import datetime
from pathlib import Path

from PyQt5.QtCore import QObject, QProcess, QProcessEnvironment

PLUGIN_DIR = Path(__file__).resolve().parent
APP_DIR = PLUGIN_DIR.parents[1]
if str(APP_DIR) not in sys.path:
    sys.path.insert(0, str(APP_DIR))

import backend  # noqa: E402 - 先注册 app 目录
import transfer_core as core  # noqa: E402


class Plugin(QObject):
    def __init__(self, context) -> None:
        super().__init__()
        self.ctx = context
        self.host = None
        self.list_proc = None
        self.list_seq = 0
        self.transfer = None
        # (host 别名, 远端绝对路径) -> {"backup": 备份的绝对路径或 ""}
        # 只存内存：重启后就不再认为自己删过任何东西
        self.uploads = {}
        self.direction = ""
        self.out_tail = ""
        self.err_tail = ""
        self.last_percent = -1

    # ---- 生命周期 ----
    def on_load(self) -> None:
        self.ctx.log("[INFO] 文件传输插件已就绪")

    def on_unload(self) -> None:
        self._kill_all()

    def _kill_all(self) -> None:
        for proc in (self.list_proc, self.transfer):
            if proc is not None:
                proc.kill()
        self.list_proc = None
        self.transfer = None

    # ---- 命令入口 ----
    def handle(self, action: str, payload: dict) -> None:
        if action == "activate":
            self._activate()
        elif action == "deactivate":
            # 面板关掉不等于任务要停，传输继续跑，日志里还有记录
            pass
        elif action == "refresh":
            self._activate()
        elif action == "local-list":
            self._local_list(payload)
        elif action == "remote-list":
            self._remote_list(payload)
        elif action == "upload-check":
            self._check_conflicts(payload)
        elif action == "delete-uploads":
            self._delete_uploads(payload)
        elif action == "upload":
            self._start("upload", payload)
        elif action == "download":
            self._start("download", payload)
        elif action == "cancel":
            self._cancel()
        else:
            self.ctx.log("[WARN] 文件传输插件收到未知命令: %s" % action)

    # ---- 主机 ----
    def _read_host(self):
        """按当前选中的 Host 取连接信息，取不到返回 None。"""
        try:
            state = backend.snapshot()
        except Exception as exc:  # 配置读坏了也要给前端一个说法
            self.ctx.log("[ERROR] 读取 Host 失败: %s" % exc)
            return None
        alias = state.get("current_host") or ""
        info = next((h for h in state.get("hosts", []) if h["alias"] == alias), None)
        if not info:
            return None
        secret = str(backend.core.read_secrets().get(
            backend.host_secret_key(alias)) or "")
        return {
            "alias": alias,
            "user": info.get("user") or "",
            "host": info.get("host") or "",
            "port": info.get("port") or 22,
            "secret": secret,
        }

    def _activate(self) -> None:
        self.host = self._read_host()
        if self.host is None:
            self.ctx.ui("init", {"host": None, "error": "当前没有可选 Host"})
            return
        local_dir = str(self.ctx.settings.get("local_dir") or Path.home())
        remote_dir = str(self.ctx.settings.get("remote_dir") or "~")
        self.ctx.ui("init", {
            "host": {
                "alias": self.host["alias"],
                "label": core.describe(self.host),
                "user": self.host["user"],
                "host": self.host["host"],
                "port": self.host["port"],
                "auth": "password" if self.host["secret"] else "key",
            },
            "local_dir": local_dir,
            "remote_dir": remote_dir,
        })
        self._emit_uploads()
        self._local_list({"path": local_dir})
        self._remote_list({"path": remote_dir})

    # ---- 目录 ----
    def _local_list(self, payload: dict) -> None:
        path, parent, entries, error = core.list_local(str(payload.get("path") or "~"))
        if not error:
            self.ctx.save_settings({"local_dir": path})
        self.ctx.ui("local", {
            "path": path, "parent": parent, "entries": entries, "error": error,
        })

    def _remote_list(self, payload: dict) -> None:
        path = str(payload.get("path") or "~").strip() or "~"
        host = self._read_host()
        if host is None:
            self.ctx.ui("remote", {"path": path, "parent": "", "entries": [],
                                   "error": "当前没有可选 Host"})
            return
        self.host = host
        if self.list_proc is not None:
            self.list_proc.kill()
            self.list_proc = None
        self.list_seq += 1
        seq = self.list_seq

        argv, env = core.ssh_command(host, core.remote_list_command(path))
        proc = QProcess(self)
        proc.setProcessEnvironment(self._env(env))
        out = []
        err = []
        proc.readyReadStandardOutput.connect(
            lambda p=proc: out.append(bytes(p.readAllStandardOutput())))
        proc.readyReadStandardError.connect(
            lambda p=proc: err.append(bytes(p.readAllStandardError())))

        def done(code, _status):
            if seq != self.list_seq:  # 已被更新的请求取代，静默丢弃
                proc.deleteLater()
                return
            self.list_proc = None
            proc.deleteLater()
            absolute, entries, error = core.parse_remote_listing(
                code == 0,
                b"".join(out).decode("utf-8", "replace"),
                b"".join(err).decode("utf-8", "replace"))
            if absolute:
                self.ctx.save_settings({"remote_dir": absolute})
            self.ctx.ui("remote", {
                "path": absolute or path,
                "parent": core.parent_of(absolute) if absolute else "",
                "entries": entries,
                "error": error,
            })

        proc.finished.connect(done)
        proc.errorOccurred.connect(
            lambda err, p=proc: self._on_start_error(err, p, "remote", path))
        proc.start(argv[0], argv[1:])
        self.list_proc = proc

    # ---- 传输 ----
    def _start(self, direction: str, payload: dict) -> None:
        if self.transfer is not None:
            self.ctx.ui("done", {"ok": False, "direction": direction,
                                 "error": "已有传输在进行中"})
            return
        sources = [str(item) for item in (payload.get("sources") or [])
                   if str(item).strip()]
        dest = str(payload.get("dest") or "").strip()
        if not sources or not dest:
            self.ctx.ui("done", {"ok": False, "direction": direction,
                                 "error": "没有选择文件或目标目录"})
            return

        host = self._read_host()
        if host is None:
            self.ctx.ui("done", {"ok": False, "direction": direction,
                                 "error": "当前没有可选 Host"})
            return
        self.host = host

        if direction == "upload":
            missing = [item for item in sources if not os.path.exists(item)]
            if missing:
                self.ctx.ui("done", {"ok": False, "direction": direction,
                                     "error": "本地路径不存在: %s" % missing[0]})
                return
        if not dest.startswith("/"):
            self.ctx.ui("done", {"ok": False, "direction": direction,
                                 "error": "目标目录必须是绝对路径"})
            return

        argv, env = core.rsync_command(host, sources, dest, direction)
        if direction == "upload" and payload.get("backup"):
            self._backup_then_upload(sources, dest, argv, env)
        else:
            self._spawn_rsync(direction, sources, dest, argv, env, {})

    def _backup_then_upload(self, sources: list, dest: str, argv: list, env: dict) -> None:
        """同名条目先就地改名成 <名字>.bak_<时间戳>，再去传。"""
        names = core.remote_names(sources)
        stamp = datetime.now().strftime("%Y%m%d-%H%M%S")
        self.ctx.ui("progress", {"percent": 0, "text": "正在备份远端同名条目…"})

        def done(ok, _out, err):
            if not ok:
                line = (err.strip().splitlines() or ["未知错误"])[-1]
                self.ctx.ui("done", {"ok": False, "direction": "upload",
                                     "error": "远端备份失败：%s" % line})
                return
            backups = {name: posixpath.join(dest, rel)
                       for name, rel in core.parse_backups(_out).items()}
            if backups:
                self.ctx.log("[INFO] 已备份 %d 项：%s" % (
                    len(backups),
                    "、".join("%s → %s" % (name, posixpath.basename(path))
                              for name, path in backups.items())))
            self._spawn_rsync("upload", sources, dest, argv, env, backups)

        self._exec(core.backup_command(dest, names, stamp), done)

    def _spawn_rsync(self, direction: str, sources: list, dest: str,
                     argv: list, env: dict, backups: dict) -> None:
        self.direction = direction
        self.out_tail = ""
        self.err_tail = ""
        self.last_percent = -1
        self.cancelled = False
        self.ctx.log("[INFO] %s %d 项 → %s (%s)" % (
            "上传" if direction == "upload" else "下载",
            len(sources), dest, core.describe(self.host)))

        proc = QProcess(self)
        proc.setProcessEnvironment(self._env(env))
        proc.readyReadStandardOutput.connect(lambda p=proc: self._on_output(p))
        proc.readyReadStandardError.connect(lambda p=proc: self._on_error(p))

        def done(code, status):
            self.transfer = None
            proc.deleteLater()
            if code != 0 or status != QProcess.NormalExit:
                self._rollback(direction, sources, dest, backups, self.cancelled)
                return
            if direction == "upload":
                self._remember(dest, sources, backups)
            self.ctx.ui("progress", {"percent": 100, "text": ""})
            self.ctx.log("[OK] %s %d 项：完成" % (
                "上传" if direction == "upload" else "下载", len(sources)))
            self.ctx.ui("done", {
                "ok": True, "direction": direction, "error": "",
                "count": len(sources), "dest": dest,
            })

        proc.finished.connect(done)
        proc.errorOccurred.connect(
            lambda err, p=proc: self._on_start_error(err, p, "done", direction))
        proc.start(argv[0], argv[1:])
        self.transfer = proc

    def _rollback(self, direction: str, sources: list, dest: str,
                  backups: dict, canceled: bool) -> None:
        """没传成功就把刚改名的原件放回原位，别让远端停在半截状态。"""
        error = "已取消" if canceled else self._last_error()
        items = [(posixpath.join(dest, name), path) for name, path in backups.items()]
        if not items:
            self.ctx.log("[%s] %s %d 项：%s" % (
                "取消" if canceled else "失败",
                "上传" if direction == "upload" else "下载", len(sources), error))
            self.ctx.ui("done", {"ok": False, "canceled": canceled,
                                 "direction": direction, "error": error})
            return

        def done(ok, _out, _err):
            suffix = "，远端原件已还原" if ok else "，还原备份失败，请手动检查"
            self.ctx.log("[%s] %s：%s%s" % (
                "取消" if canceled else "失败",
                "上传" if direction == "upload" else "下载", error, suffix))
            self.ctx.ui("done", {"ok": False, "canceled": canceled,
                                 "direction": direction, "error": error + suffix})

        self._exec(core.restore_command(items), done)

    def _last_error(self) -> str:
        lines = [line for line in self.err_tail.strip().splitlines() if line.strip()]
        return lines[-1] if lines else "传输失败"

    # ---- 上传记录 ----
    def _remember(self, dest: str, sources: list, backups: dict) -> None:
        alias = (self.host or {}).get("alias", "")
        for name in core.remote_names(sources):
            key = (alias, posixpath.join(dest, name))
            if key in self.uploads:
                continue  # 之前传过，保留最早的备份信息
            self.uploads[key] = {"backup": backups.get(name, "")}
        self._emit_uploads()

    def _emit_uploads(self) -> None:
        alias = (self.host or {}).get("alias", "")
        items = {path: record.get("backup", "")
                 for (owner, path), record in self.uploads.items() if owner == alias}
        self.ctx.ui("uploads", {"paths": sorted(items), "backups": items})

    # ---- 同名检查 ----
    def _check_conflicts(self, payload: dict) -> None:
        sources = [str(item) for item in (payload.get("sources") or [])
                   if str(item).strip()]
        dest = str(payload.get("dest") or "").strip()
        if not sources or not dest.startswith("/"):
            self.ctx.ui("upload-check", {"error": "没有选择文件或目标目录",
                                         "dest": dest})
            return
        if self.transfer is not None:
            self.ctx.ui("upload-check", {"error": "已有传输在进行中", "dest": dest})
            return
        host = self._read_host()
        if host is None:
            self.ctx.ui("upload-check", {"error": "当前没有可选 Host", "dest": dest})
            return
        self.host = host
        alias = host["alias"]
        names = core.remote_names(sources)
        # 自己传过的路径不算冲突，避免反复备份自己的文件
        mine = {posixpath.join(dest, name) for name in names
                if (alias, posixpath.join(dest, name)) in self.uploads}

        def done(ok, out, err):
            if not ok:
                line = (err.strip().splitlines() or ["未知错误"])[-1]
                self.ctx.ui("upload-check", {"error": "检查远端失败：%s" % line,
                                             "dest": dest})
                return
            exists, _fresh = core.parse_conflicts(out)
            exists = [name for name in exists if posixpath.join(dest, name) not in mine]
            self.ctx.ui("upload-check", {"dest": dest, "exists": exists})

        self._exec(core.conflict_check_command(dest, names), done)

    # ---- 删除本次上传（只认记录里的路径） ----
    def _delete_uploads(self, payload: dict) -> None:
        if self.transfer is not None:
            self.ctx.ui("done-delete", {"ok": False, "error": "传输进行中，先等它结束"})
            return
        alias = (self.host or {}).get("alias", "")
        wanted = [str(item) for item in (payload.get("paths") or []) if str(item).strip()]
        items = []
        for path in wanted:
            record = self.uploads.get((alias, path))
            if record is not None:
                items.append((path, record.get("backup") or ""))
        if not items:
            self.ctx.ui("done-delete", {"ok": False, "error": "没有可删除的上传记录"})
            return
        restored = sum(1 for _path, backup in items if backup)

        def done(ok, _out, err):
            if not ok:
                line = (err.strip().splitlines() or ["未知错误"])[-1]
                self.ctx.ui("done-delete", {"ok": False, "error": "删除失败：%s" % line})
                return
            for path, _backup in items:
                self.uploads.pop((alias, path), None)
            self._emit_uploads()
            self.ctx.log("[INFO] 删除本次上传 %d 项%s" % (
                len(items), "，还原备份 %d 项" % restored if restored else ""))
            self.ctx.ui("done-delete", {"ok": True, "count": len(items),
                                        "restored": restored})

        self._exec(core.restore_command(items), done)

    # ---- 一次性远端命令 ----
    def _exec(self, remote_cmd: str, callback) -> None:
        host = self.host
        if host is None:
            callback(False, "", "当前没有可选 Host")
            return
        argv, env = core.ssh_command(host, remote_cmd)
        proc = QProcess(self)
        proc.setProcessEnvironment(self._env(env))
        out, err = [], []
        proc.readyReadStandardOutput.connect(
            lambda p=proc: out.append(bytes(p.readAllStandardOutput())))
        proc.readyReadStandardError.connect(
            lambda p=proc: err.append(bytes(p.readAllStandardError())))

        def done(code, _status):
            callback(code == 0,
                     b"".join(out).decode("utf-8", "replace"),
                     b"".join(err).decode("utf-8", "replace"))
            proc.deleteLater()

        proc.finished.connect(done)
        proc.start(argv[0], argv[1:])

    def _on_start_error(self, error, proc, kind, context) -> None:
        """QProcess 连命令都起不来（比如 sshpass 被卸了）。"""
        if error != QProcess.FailedToStart:
            return  # 其它错误交给 finished 处理
        if kind == "remote":
            self.list_proc = None
            self.ctx.ui("remote", {"path": context, "parent": "", "entries": [],
                                   "error": "无法启动 ssh/sshpass: %s"
                                            % proc.errorString()})
        else:
            self.transfer = None
            self.ctx.ui("done", {"ok": False, "direction": context,
                                 "error": "无法启动 rsync: %s" % proc.errorString()})

    def _on_output(self, proc: QProcess) -> None:
        chunk = bytes(proc.readAllStandardOutput()).decode("utf-8", "replace")
        self.out_tail = (self.out_tail + chunk)[-400:]
        percent, line = core.parse_progress(self.out_tail)
        if percent is not None and percent != self.last_percent:
            self.last_percent = percent
            self.ctx.ui("progress", {"percent": percent, "text": line})

    def _on_error(self, proc: QProcess) -> None:
        chunk = bytes(proc.readAllStandardError()).decode("utf-8", "replace")
        self.err_tail = (self.err_tail + chunk)[-400:]

    def _cancel(self) -> None:
        if self.transfer is None:
            return
        self.cancelled = True
        self.ctx.ui("progress", {"percent": max(self.last_percent, 0), "text": "正在取消…"})
        self.transfer.kill()

    @staticmethod
    def _env(extra: dict) -> QProcessEnvironment:
        env = QProcessEnvironment.systemEnvironment()
        for key, value in (extra or {}).items():
            env.insert(str(key), str(value))
        return env
