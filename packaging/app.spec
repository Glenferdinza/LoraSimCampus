# PyInstaller: satu folder (bukan satu file) supaya buka cepat dan tidak membongkar diri ke Temp.
import os

ROOT = os.path.dirname(SPECPATH)

a = Analysis(
    [os.path.join(ROOT, "app", "main.py")],
    pathex=[ROOT],
    datas=[(os.path.join(ROOT, "app", "ui"), "app/ui"), (os.path.join(ROOT, "app", "data"), "app/data"),
           (os.path.join(ROOT, "THIRD_PARTY.md"), ".")],
    excludes=["tkinter", "pytest", "playwright", "numpy", "PyQt5", "PyQt6", "PySide6", "gi"],
)
exe = EXE(
    PYZ(a.pure), a.scripts, [], exclude_binaries=True, name="LoRaCampusSimulator", console=False, upx=False,
    icon=os.path.join(ROOT, "packaging", "icon.ico"), version=os.path.join(ROOT, "packaging", "version.txt"),
)
COLLECT(exe, a.binaries, a.datas, name="LoRaCampusSimulator", upx=False)
