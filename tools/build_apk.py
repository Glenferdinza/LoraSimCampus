"""Buat APK tanpa Gradle.

python tools/build_apk.py            dist/LoRaCampusSimulator-<versi>.apk
python tools/build_apk.py --debug    build/apk/debug.apk, WebView bisa diperiksa dari komputer

Butuh Android SDK (platform 35, build-tools 35.0.0) dan JDK 17. Lokasinya dari ANDROID_HOME dan JAVA_HOME.
Kunci tanda tangan disimpan di luar repo (LORA_KEYS, bawaan ~/.lora-campus-keys) dan dibuat sekali kalau belum ada.
Kunci yang hilang berarti aplikasi yang sudah terpasang tidak bisa diperbarui, jadi buat cadangannya.
"""
import glob
import os
import secrets
import shutil
import subprocess
import sys
import zipfile

import build_mobile
from build_mobile import ROOT, VERSI

LOKAL = os.environ.get("LOCALAPPDATA", os.path.expanduser("~"))
SDK = os.environ.get("ANDROID_HOME") or os.path.join(LOKAL, "Android", "Sdk")
JDK = os.environ.get("JAVA_HOME") or os.path.join(LOKAL, "Programs", "jdk-17")
BT = os.path.join(SDK, "build-tools", "35.0.0")
JAR = os.path.join(SDK, "platforms", "android-35", "android.jar")
KUNCI = os.environ.get("LORA_KEYS") or os.path.join(os.path.expanduser("~"), ".lora-campus-keys")


def jalan(*a):
    a = [str(x) for x in a]
    r = subprocess.run(a, capture_output=True, text=True)
    if r.returncode:
        sys.exit("%s gagal:\n%s%s" % (os.path.basename(a[0]), r.stdout, r.stderr))
    return r.stdout


def java(alat, *a):
    return jalan(os.path.join(JDK, "bin", alat), *a)


def kunci():
    ks, pw = os.path.join(KUNCI, "rilis.p12"), os.path.join(KUNCI, "sandi.txt")
    if not os.path.exists(ks):
        os.makedirs(KUNCI, exist_ok=True)
        with open(pw, "x", encoding="ascii") as f:
            f.write(secrets.token_urlsafe(24))
        java("keytool", "-genkeypair", "-keystore", ks, "-storetype", "PKCS12", "-storepass:file", pw, "-alias", "rilis",
             "-keyalg", "RSA", "-keysize", "3072", "-validity", "10950", "-dname", "CN=LoRa Campus Simulator")
        print("Kunci baru dibuat di", KUNCI)
    return ks, pw


def main(debug=False):
    out = os.path.join(ROOT, "build", "apk")
    shutil.rmtree(out, ignore_errors=True)
    os.makedirs(os.path.join(out, "kelas"))
    p = lambda *a: os.path.join(out, *a)
    build_mobile.main(p("assets", "www"))
    a, b, c = map(int, VERSI.split("."))
    jalan(os.path.join(BT, "aapt2"), "compile", "--dir", os.path.join(ROOT, "android", "res"), "-o", p("res.zip"))
    jalan(os.path.join(BT, "aapt2"), "link", "-I", JAR, "--manifest", os.path.join(ROOT, "android", "AndroidManifest.xml"), "-A", p("assets"),
          "--min-sdk-version", 26, "--target-sdk-version", 35, "--version-code", a * 10000 + b * 100 + c, "--version-name", VERSI,
          *(["--debug-mode"] if debug else []), "-o", p("dasar.apk"), p("res.zip"))
    java("javac", "-Xlint:-options", "-encoding", "utf-8", "-source", 11, "-target", 11, "-classpath", JAR, "-d", p("kelas"),
         *glob.glob(os.path.join(ROOT, "android", "java", "**", "*.java"), recursive=True))
    java("java", "-cp", os.path.join(BT, "lib", "d8.jar"), "com.android.tools.r8.D8", "--release", "--min-api", 26, "--lib", JAR, "--output", out,
         *glob.glob(p("kelas", "**", "*.class"), recursive=True))
    with zipfile.ZipFile(p("dasar.apk"), "a", zipfile.ZIP_DEFLATED) as z:
        z.write(p("classes.dex"), "classes.dex")
    tujuan = p("debug.apk") if debug else os.path.join(ROOT, "dist", "LoRaCampusSimulator-%s.apk" % VERSI)
    os.makedirs(os.path.dirname(tujuan), exist_ok=True)
    jalan(os.path.join(BT, "zipalign"), "-f", 4, p("dasar.apk"), p("rata.apk"))
    ks, pw = kunci()
    signer = os.path.join(BT, "lib", "apksigner.jar")
    java("java", "-jar", signer, "sign", "--ks", ks, "--ks-pass", "file:" + pw, "--v4-signing-enabled", "false", "--out", tujuan, p("rata.apk"))
    java("java", "-jar", signer, "verify", "--min-sdk-version", 26, tujuan)
    print("%s, %.2f MB" % (tujuan, os.path.getsize(tujuan) / 1e6))
    return tujuan


if __name__ == "__main__":
    main("--debug" in sys.argv)
