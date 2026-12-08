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
import sys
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
        self.direction = direction
        self.out_tail = ""
        self.err_tail = ""
        self.last_percent = -1
        self.cancelled = False
        self.ctx.log("[INFO] %s %d 项 → %s (%s)" % (
            "上传" if direction == "upload" else "下载",
            len(sources), dest, core.describe(host)))

        proc = QProcess(self)
        proc.setProcessEnvironment(self._env(env))
        proc.readyReadStandardOutput.connect(lambda p=proc: self._on_output(p))
        proc.readyReadStandardError.connect(lambda p=proc: self._on_error(p))

        def done(code, status):
            self.transfer = None
            proc.deleteLater()
            ok = code == 0 and status == QProcess.NormalExit
            if self.cancelled:
                self.ctx.log("[取消] %s 已中断" % (
                    "上传" if direction == "upload" else "下载"))
                self.ctx.ui("done", {"ok": False, "canceled": True,
                                     "direction": direction, "error": "已取消"})
                return
            error = ""
            if not ok:
                lines = [line for line in self.err_tail.strip().splitlines() if line.strip()]
                error = lines[-1] if lines else "传输失败（退出码 %d）" % code
            else:
                percent = 100
                self.ctx.ui("progress", {"percent": percent, "text": ""})
            self.ctx.log("[%s] %s %d 项：%s" % (
                "OK" if ok else "失败", "上传" if direction == "upload" else "下载",
                len(sources), "完成" if ok else error))
            self.ctx.ui("done", {
                "ok": ok, "direction": direction, "error": error,
                "count": len(sources), "dest": dest,
            })

        proc.finished.connect(done)
        proc.errorOccurred.connect(
            lambda err, p=proc: self._on_start_error(err, p, "done", direction))
        proc.start(argv[0], argv[1:])
        self.transfer = proc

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
