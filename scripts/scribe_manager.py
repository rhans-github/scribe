#!/usr/bin/env python3
"""Desktop window for downloading Scribe notes and resetting the website database."""

from __future__ import annotations

import json
import os
import queue
import shutil
import subprocess
import sys
import threading
import tkinter as tk
from datetime import date
from pathlib import Path
from tkinter import filedialog, messagebox, ttk

APP_DIR = Path(__file__).resolve().parent
REPO_ROOT = APP_DIR.parent
CONFIG_PATH = APP_DIR / "config.json"
ICON_PATH = APP_DIR / "scribe_manager.ico"

CREATE_NO_WINDOW = 0x08000000


def load_config() -> dict[str, str]:
    empty = {"email": "", "downloadDir": "", "exportDir": "", "resetDir": ""}
    if not CONFIG_PATH.exists():
        return empty
    try:
        data = json.loads(CONFIG_PATH.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        return empty
    download_dir = str(data.get("downloadDir") or "")
    return {
        "email": str(data.get("email") or ""),
        "downloadDir": download_dir,
        "exportDir": str(data.get("exportDir") or download_dir),
        "resetDir": str(data.get("resetDir") or ""),
    }


def save_config(email: str, download_dir: str, export_dir: str, reset_dir: str) -> None:
    payload = {
        "email": email.strip(),
        "downloadDir": download_dir.strip(),
        "exportDir": export_dir.strip(),
        "resetDir": reset_dir.strip(),
    }
    CONFIG_PATH.write_text(json.dumps(payload, indent=2) + "\n", encoding="utf-8")


class ToolTip:
    def __init__(self, widget: tk.Widget, text: str) -> None:
        self.widget = widget
        self.text = text
        self.tip: tk.Toplevel | None = None
        widget.bind("<Enter>", self._show, add="+")
        widget.bind("<Leave>", self._hide, add="+")
        widget.bind("<ButtonPress>", self._hide, add="+")

    def _show(self, _event: tk.Event | None = None) -> None:
        if self.tip is not None or not self.text:
            return
        x = self.widget.winfo_rootx() + 12
        y = self.widget.winfo_rooty() + self.widget.winfo_height() + 6
        self.tip = tk.Toplevel(self.widget)
        self.tip.wm_overrideredirect(True)
        self.tip.wm_geometry(f"+{x}+{y}")
        label = tk.Label(
            self.tip,
            text=self.text,
            justify="left",
            background="#fffdf8",
            foreground="#1f2933",
            relief="solid",
            borderwidth=1,
            font=("Segoe UI", 9),
            padx=8,
            pady=4,
            wraplength=340,
        )
        label.pack()

    def _hide(self, _event: tk.Event | None = None) -> None:
        if self.tip is not None:
            self.tip.destroy()
            self.tip = None


def find_npm() -> str:
    for name in ("npm.cmd", "npm"):
        found = shutil.which(name)
        if found:
            return found
    fallback = Path(os.environ.get("ProgramFiles", r"C:\Program Files")) / "nodejs" / "npm.cmd"
    if fallback.exists():
        return str(fallback)
    raise FileNotFoundError("Could not find npm. Install Node.js and try again.")


def child_env(password: str) -> dict[str, str]:
    env = os.environ.copy()
    env["SCRIBE_PASSWORD"] = password
    node_dir = str(Path(find_npm()).resolve().parent)
    env["Path"] = node_dir + os.pathsep + env.get("Path", env.get("PATH", ""))
    env["PATH"] = env["Path"]
    return env


class ScribeManager(tk.Tk):
    def __init__(self) -> None:
        super().__init__()
        self.title("Scribe Manager")
        self.geometry("980x660")
        self.minsize(860, 560)
        if ICON_PATH.exists():
            try:
                self.iconbitmap(default=str(ICON_PATH))
            except tk.TclError:
                try:
                    self.iconbitmap(str(ICON_PATH))
                except tk.TclError:
                    pass

        self.log_queue: queue.Queue[str] = queue.Queue()
        self.running = False
        self.save_job: str | None = None
        self.tooltips: list[ToolTip] = []

        config = load_config()
        self.email_var = tk.StringVar(value=config["email"])
        self.password_var = tk.StringVar()
        self.download_var = tk.StringVar(value=config["downloadDir"])
        self.export_var = tk.StringVar(value=config["exportDir"])
        self.reset_var = tk.StringVar(value=config["resetDir"])

        self._build()
        for var in (self.email_var, self.download_var, self.export_var, self.reset_var):
            var.trace_add("write", self._schedule_save)
        self.after(80, self._drain_log)
        self.protocol("WM_DELETE_WINDOW", self._on_close)

    def _build(self) -> None:
        self.configure(bg="#f4f1ea")
        style = ttk.Style(self)
        style.theme_use("clam")
        style.configure("TFrame", background="#f4f1ea")
        style.configure("TLabel", background="#f4f1ea", foreground="#1f2933", font=("Segoe UI", 10))
        style.configure("Header.TLabel", background="#f4f1ea", foreground="#1f2933", font=("Segoe UI", 16, "bold"))
        style.configure("Hint.TLabel", background="#f4f1ea", foreground="#5c6b73", font=("Segoe UI", 9))
        style.configure("TButton", font=("Segoe UI", 10), padding=(10, 6))
        style.configure("Download.TButton", font=("Segoe UI", 10, "bold"), padding=(12, 8))
        style.configure(
            "Reset.TButton",
            font=("Segoe UI", 10, "bold"),
            padding=(12, 8),
            background="#c2410c",
            foreground="#ffffff",
        )
        style.map("Reset.TButton", background=[("active", "#9a3412"), ("disabled", "#d6d3d1")])

        root = ttk.Frame(self, padding=18)
        root.pack(fill="both", expand=True)

        ttk.Label(root, text="Scribe Manager", style="Header.TLabel").pack(anchor="w")
        ttk.Label(
            root,
            text="Download notes as XML, export them as text or one XML file, split that file, or reset the database.",
            style="Hint.TLabel",
        ).pack(anchor="w", pady=(2, 14))

        settings = ttk.LabelFrame(root, text="Settings", padding=12)
        settings.pack(fill="x")
        settings.columnconfigure(1, weight=1)

        self._add_labeled_entry(settings, 0, "Email address", self.email_var)
        self._add_labeled_entry(settings, 1, "Password", self.password_var, show="*")
        ttk.Label(settings, text="Password is used for this session only and is not saved.", style="Hint.TLabel").grid(
            row=2, column=1, sticky="w", pady=(0, 8)
        )
        self._add_path_row(
            settings,
            3,
            "Download directory",
            self.download_var,
            self._browse_download,
            "Choose the folder where downloaded per-book XML notes are saved.",
        )
        self._add_path_row(
            settings,
            4,
            "Export notes directory",
            self.export_var,
            self._browse_export,
            "Choose the folder used when exporting notes as text or one XML file.",
        )
        self._add_path_row(
            settings,
            5,
            "Reset / reload directory",
            self.reset_var,
            self._browse_reset,
            "Choose the folder of XML notes used to reload the database.",
        )

        actions = ttk.LabelFrame(root, text="Actions", padding=12)
        actions.pack(fill="x", pady=(14, 0))
        self.download_btn = ttk.Button(
            actions,
            text="Download Notes (XML)",
            style="Download.TButton",
            command=self._download,
        )
        self.download_btn.pack(side="left")
        self._add_tooltip(
            self.download_btn,
            "Download every note as per-book Java Scribe XML files into the download directory.",
        )
        self.export_btn = ttk.Button(
            actions,
            text="Export Notes (Text)",
            style="Download.TButton",
            command=self._export_text,
        )
        self.export_btn.pack(side="left", padx=(10, 0))
        self._add_tooltip(
            self.export_btn,
            "Save all notes as one text file in canonical order. The file starts in the export notes directory.",
        )
        self.export_xml_btn = ttk.Button(
            actions,
            text="Export Notes (XML)",
            style="Download.TButton",
            command=self._export_xml,
        )
        self.export_xml_btn.pack(side="left", padx=(10, 0))
        self._add_tooltip(
            self.export_xml_btn,
            "Save all notes as one combined XML file. The filename starts with today's date, and the file starts in the export notes directory.",
        )
        self.split_btn = ttk.Button(
            actions,
            text="Split XML File",
            style="Download.TButton",
            command=self._split_xml,
        )
        self.split_btn.pack(side="left", padx=(10, 0))
        self._add_tooltip(
            self.split_btn,
            "Split a combined notes XML file into the same per-book files the download writes.",
        )
        self.reset_btn = tk.Button(
            actions,
            text="Reset & Reload Database",
            command=self._reset,
            bg="#c2410c",
            fg="#ffffff",
            activebackground="#9a3412",
            activeforeground="#ffffff",
            relief="flat",
            padx=14,
            pady=7,
            font=("Segoe UI", 10, "bold"),
            cursor="hand2",
        )
        self.reset_btn.pack(side="left", padx=(10, 0))
        self._add_tooltip(
            self.reset_btn,
            "Wipe the website database and reload notes from the reset / reload directory. You will be asked to confirm first.",
        )

        log_frame = ttk.LabelFrame(root, text="Status / Log", padding=8)
        log_frame.pack(fill="both", expand=True, pady=(14, 0))
        self.log = tk.Text(
            log_frame,
            wrap="word",
            height=12,
            state="disabled",
            bg="#fffdf8",
            fg="#1f2933",
            relief="flat",
            font=("Consolas", 9),
        )
        scroll = ttk.Scrollbar(log_frame, command=self.log.yview)
        self.log.configure(yscrollcommand=scroll.set)
        self.log.pack(side="left", fill="both", expand=True)
        scroll.pack(side="right", fill="y")
        self._append_log("Ready.\n")

    def _add_labeled_entry(
        self,
        parent: ttk.LabelFrame,
        row: int,
        label: str,
        variable: tk.StringVar,
        show: str | None = None,
    ) -> None:
        ttk.Label(parent, text=label).grid(row=row, column=0, sticky="w", padx=(0, 10), pady=4)
        entry = ttk.Entry(parent, textvariable=variable, show=show or "")
        entry.grid(row=row, column=1, columnspan=2, sticky="ew", pady=4)

    def _add_path_row(
        self,
        parent: ttk.LabelFrame,
        row: int,
        label: str,
        variable: tk.StringVar,
        browse,
        tooltip: str,
    ) -> None:
        ttk.Label(parent, text=label).grid(row=row, column=0, sticky="w", padx=(0, 10), pady=4)
        ttk.Entry(parent, textvariable=variable).grid(row=row, column=1, sticky="ew", pady=4)
        browse_btn = ttk.Button(parent, text="Browse...", command=browse)
        browse_btn.grid(row=row, column=2, padx=(8, 0), pady=4)
        self._add_tooltip(browse_btn, tooltip)

    def _add_tooltip(self, widget: tk.Widget, text: str) -> None:
        self.tooltips.append(ToolTip(widget, text))

    def _export_start_dir(self) -> str | None:
        return self.export_var.get().strip() or self.download_var.get().strip() or None

    def _remember_export_path(self, chosen: str) -> None:
        folder = str(Path(chosen).resolve().parent)
        if folder:
            self.export_var.set(folder)
            self._persist_now()

    def _browse_download(self) -> None:
        chosen = filedialog.askdirectory(title="Choose download directory", initialdir=self.download_var.get() or None)
        if chosen:
            self.download_var.set(chosen)

    def _browse_export(self) -> None:
        chosen = filedialog.askdirectory(title="Choose export notes directory", initialdir=self._export_start_dir())
        if chosen:
            self.export_var.set(chosen)

    def _browse_reset(self) -> None:
        chosen = filedialog.askdirectory(title="Choose reset / reload directory", initialdir=self.reset_var.get() or None)
        if chosen:
            self.reset_var.set(chosen)

    def _schedule_save(self, *_args) -> None:
        if self.save_job is not None:
            self.after_cancel(self.save_job)
        self.save_job = self.after(250, self._save_settings)

    def _save_settings(self) -> None:
        self.save_job = None
        save_config(self.email_var.get(), self.download_var.get(), self.export_var.get(), self.reset_var.get())

    def _persist_now(self) -> None:
        if self.save_job is not None:
            self.after_cancel(self.save_job)
            self.save_job = None
        self._save_settings()

    def _download(self) -> None:
        self._persist_now()
        email = self.email_var.get().strip()
        password = self.password_var.get()
        out_dir = self.download_var.get().strip()
        if not email or not password or not out_dir:
            self._append_log("Email, password, and download directory are required.\n")
            return
        self._start_job(
            "Download Notes (XML)",
            ["run", "download-notes", "--", "--email", email, "--out", out_dir],
            password,
            send_reset=False,
        )

    def _export_text(self) -> None:
        self._persist_now()
        email = self.email_var.get().strip()
        password = self.password_var.get()
        if not email or not password:
            self._append_log("Email and password are required.\n")
            return
        chosen = filedialog.asksaveasfilename(
            title="Where should the notes text file go?",
            defaultextension=".txt",
            filetypes=[("Text files", "*.txt"), ("All files", "*.*")],
            initialfile="scribe-notes.txt",
            initialdir=self._export_start_dir(),
        )
        if not chosen:
            self._append_log("Text export cancelled.\n")
            return
        self._remember_export_path(chosen)
        self._start_job(
            "Export Notes (Text)",
            ["run", "export-notes-text", "--", "--email", email, "--out", chosen],
            password,
            send_reset=False,
        )

    def _export_xml(self) -> None:
        self._persist_now()
        email = self.email_var.get().strip()
        password = self.password_var.get()
        if not email or not password:
            self._append_log("Email and password are required.\n")
            return
        stamp = date.today().isoformat()
        chosen = filedialog.asksaveasfilename(
            title="Where should the notes XML file go?",
            defaultextension=".xml",
            filetypes=[("XML files", "*.xml"), ("All files", "*.*")],
            initialfile=f"{stamp}-scribe-notes.xml",
            initialdir=self._export_start_dir(),
        )
        if not chosen:
            self._append_log("XML export cancelled.\n")
            return
        chosen_path = Path(chosen)
        if not chosen_path.name.startswith(stamp):
            chosen = str(chosen_path.with_name(f"{stamp}-{chosen_path.name}"))
        self._remember_export_path(chosen)
        self._start_job(
            "Export Notes (XML)",
            ["run", "export-notes-xml", "--", "--email", email, "--out", chosen],
            password,
            send_reset=False,
        )

    def _split_xml(self) -> None:
        self._persist_now()
        source = filedialog.askopenfilename(
            title="Choose the single notes XML file",
            filetypes=[("XML files", "*.xml"), ("All files", "*.*")],
            initialdir=self._export_start_dir(),
        )
        if not source:
            self._append_log("XML split cancelled.\n")
            return
        out_dir = filedialog.askdirectory(
            title="Where should the split Scribe XML files go?",
            initialdir=self.download_var.get().strip() or None,
        )
        if not out_dir:
            self._append_log("XML split cancelled.\n")
            return
        self._start_job(
            "Split XML File",
            ["run", "split-notes-xml", "--", "--in", source, "--out", out_dir],
            "",
            send_reset=False,
        )

    def _reset(self) -> None:
        self._persist_now()
        email = self.email_var.get().strip()
        password = self.password_var.get()
        reset_dir = self.reset_var.get().strip()
        if not email or not password or not reset_dir:
            self._append_log("Email, password, and reset/reload directory are required.\n")
            return
        if len(password) < 8:
            self._append_log("Password must be at least 8 characters.\n")
            return
        if not Path(reset_dir).is_dir():
            self._append_log(f"Reset/reload directory not found: {reset_dir}\n")
            return
        confirmed = messagebox.askyesno(
            "Reset & Reload Database",
            f"Are you sure you want to reset the database and reload from {reset_dir}?",
            icon="warning",
            default=messagebox.NO,
        )
        if not confirmed:
            self._append_log("Reset cancelled.\n")
            return
        self._start_job(
            "Reset & Reload Database",
            ["run", "reset-website-db", "--", "--dir", reset_dir, "--email", email],
            password,
            send_reset=True,
        )

    def _start_job(self, title: str, npm_args: list[str], password: str, send_reset: bool) -> None:
        if self.running:
            return
        try:
            npm = find_npm()
            env = child_env(password)
        except FileNotFoundError as error:
            self._append_log(f"{error}\n")
            return

        self.running = True
        self._set_actions_enabled(False)
        self._append_log(f"\n=== {title} ===\n")
        thread = threading.Thread(
            target=self._run_command,
            args=(npm, npm_args, env, send_reset),
            daemon=True,
        )
        thread.start()

    def _run_command(self, npm: str, npm_args: list[str], env: dict[str, str], send_reset: bool) -> None:
        creationflags = CREATE_NO_WINDOW if sys.platform == "win32" else 0
        try:
            process = subprocess.Popen(
                [npm, *npm_args],
                cwd=str(REPO_ROOT),
                env=env,
                stdin=subprocess.PIPE,
                stdout=subprocess.PIPE,
                stderr=subprocess.STDOUT,
                text=True,
                bufsize=1,
                creationflags=creationflags,
            )
        except OSError as error:
            self.log_queue.put(f"Could not start the script: {error}\n")
            self.log_queue.put("__DONE_ERROR__")
            return

        if send_reset and process.stdin:
            try:
                process.stdin.write("RESET\n")
                process.stdin.flush()
            except OSError:
                pass
        if process.stdin:
            process.stdin.close()

        assert process.stdout is not None
        for line in process.stdout:
            self.log_queue.put(line)
        code = process.wait()
        if code == 0:
            self.log_queue.put("Finished successfully.\n")
            self.log_queue.put("__DONE_OK__")
        else:
            self.log_queue.put(f"Finished with error (exit {code}).\n")
            self.log_queue.put("__DONE_ERROR__")

    def _drain_log(self) -> None:
        try:
            while True:
                item = self.log_queue.get_nowait()
                if item == "__DONE_OK__":
                    self.running = False
                    self._set_actions_enabled(True)
                    self._append_log("Success.\n")
                elif item == "__DONE_ERROR__":
                    self.running = False
                    self._set_actions_enabled(True)
                    self._append_log("Error.\n")
                else:
                    self._append_log(item)
        except queue.Empty:
            pass
        self.after(80, self._drain_log)

    def _append_log(self, text: str) -> None:
        self.log.configure(state="normal")
        self.log.insert("end", text)
        self.log.see("end")
        self.log.configure(state="disabled")

    def _set_actions_enabled(self, enabled: bool) -> None:
        state = "normal" if enabled else "disabled"
        self.download_btn.configure(state=state)
        self.export_btn.configure(state=state)
        self.export_xml_btn.configure(state=state)
        self.split_btn.configure(state=state)
        self.reset_btn.configure(state=state)

    def _on_close(self) -> None:
        self._persist_now()
        self.destroy()


def main() -> None:
    app = ScribeManager()
    app.mainloop()


if __name__ == "__main__":
    main()
