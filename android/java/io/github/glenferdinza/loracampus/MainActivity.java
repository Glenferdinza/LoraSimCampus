package io.github.glenferdinza.loracampus;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Intent;
import android.content.res.Configuration;
import android.graphics.Color;
import android.graphics.Insets;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.print.PrintAttributes;
import android.print.PrintManager;
import android.provider.MediaStore;
import android.util.Base64;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.webkit.JavascriptInterface;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;

import org.json.JSONException;
import org.json.JSONObject;

import java.io.ByteArrayInputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.Collections;

/** Pembungkus tipis: tampilan dan mesin ada di assets/www. Kelas ini hanya mengurus berkas, cetak, dan tombol kembali. */
public class MainActivity extends Activity {
    private static final String ASAL = "https://appassets.androidplatform.net/";
    private static final int PILIH = 1, SIMPAN = 2;

    private FrameLayout akar;
    private WebView web, webCetak;
    private ValueCallback<Uri[]> tungguFile;
    private String nama, mime, idSimpan;
    private OutputStream tulisan;
    private volatile Uri terakhir;
    private volatile String mimeTerakhir;

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        web = new WebView(this);
        akar = new FrameLayout(this);
        akar.addView(web);
        if (Build.VERSION.SDK_INT >= 30) {      // Android 15 menggambar aplikasi sampai ke balik bar sistem
            getWindow().setDecorFitsSystemWindows(false);
            akar.setOnApplyWindowInsetsListener((v, w) -> {
                Insets i = w.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
                v.setPadding(i.left, i.top, i.right, i.bottom);
                return WindowInsets.CONSUMED;
            });
        }
        setContentView(akar);
        String tema = getPreferences(MODE_PRIVATE).getString("tema", "sistem");
        warnaBar("gelap".equals(tema) || (!"terang".equals(tema) && sistemGelap(getResources().getConfiguration())));

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        ukuranHuruf(getResources().getConfiguration());
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        WebView.setWebContentsDebuggingEnabled((getApplicationInfo().flags & android.content.pm.ApplicationInfo.FLAG_DEBUGGABLE) != 0);
        web.addJavascriptInterface(new Jembatan(), "Android");
        web.setWebViewClient(new Klien());
        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams p) {
                if (tungguFile != null) tungguFile.onReceiveValue(null);
                tungguFile = cb;
                // Banyak pengelola file tidak mengenali tipe CSV dan JSON, jadi semua file ditampilkan
                Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*");
                try {
                    startActivityForResult(i, PILIH);
                } catch (ActivityNotFoundException e) {
                    tungguFile = null;
                    return false;
                }
                return true;
            }
        });
        web.loadUrl(ASAL + "index.html");
    }

    private class Klien extends WebViewClient {
        @Override
        public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
            String u = r.getUrl().toString();
            if (u.startsWith("blob:") || u.startsWith("data:")) return null;
            if (u.startsWith(ASAL)) {
                String p = r.getUrl().getPath().substring(1);
                try {
                    return new WebResourceResponse(tipe(p), "utf-8", 200, "OK", Collections.singletonMap("Cache-Control", "no-store"), getAssets().open("www/" + p));
                } catch (IOException e) {
                    // jatuh ke 404
                }
            }
            return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", Collections.<String, String>emptyMap(), new ByteArrayInputStream(new byte[0]));
        }

        @Override
        public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
            Uri u = r.getUrl();
            if (u.toString().startsWith(ASAL)) return false;
            if ("https".equals(u.getScheme()) && r.hasGesture()) buka(new Intent(Intent.ACTION_VIEW, u));
            return true;
        }

        @Override
        public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) {
            recreate();      // kehabisan memori: buka ulang, bukan ikut mati
            return true;
        }
    }

    private static boolean sistemGelap(Configuration c) {
        return (c.uiMode & Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES;
    }

    /** Latar dan bar sistem mengikuti tema halaman. Ikon jam dan baterai gelap di tema terang, putih di tema gelap. */
    @SuppressWarnings("deprecation")
    private void warnaBar(boolean gelap) {
        int w = gelap ? 0xFF18212B : Color.WHITE;
        akar.setBackgroundColor(w);
        web.setBackgroundColor(w);
        getWindow().setStatusBarColor(w);
        getWindow().setNavigationBarColor(w);
        if (Build.VERSION.SDK_INT >= 30) {
            int terang = WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS | WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS;
            getWindow().getInsetsController().setSystemBarsAppearance(gelap ? 0 : terang, terang);
        } else {
            getWindow().getDecorView().setSystemUiVisibility(gelap ? 0 : View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR);
        }
    }

    /** Ikuti ukuran huruf di setelan HP. Di atas 130% beberapa tabel tidak muat, jadi dibatasi. */
    private void ukuranHuruf(Configuration c) {
        web.getSettings().setTextZoom(Math.round(100 * Math.max(0.85f, Math.min(c.fontScale, 1.3f))));
    }

    @Override
    public void onConfigurationChanged(Configuration c) {
        super.onConfigurationChanged(c);
        ukuranHuruf(c);
        web.evaluateJavascript("window.TEMA && TEMA.pasang()", null);      // mode gelap HP bisa berganti saat aplikasi terbuka
    }

    /** localStorage ditulis ke disk belakangan dan bisa hilang kalau aplikasi dimatikan, jadi setelan disimpan di sini. */
    @Override
    protected void onPause() {
        super.onPause();
        web.evaluateJavascript("window.simpanSetelan && simpanSetelan()", null);
    }

    private static String tipe(String p) {
        return p.endsWith(".html") ? "text/html" : p.endsWith(".js") ? "text/javascript" : p.endsWith(".css") ? "text/css"
            : p.endsWith(".png") ? "image/png" : p.endsWith(".pdf") ? "application/pdf" : "application/octet-stream";
    }

    private boolean buka(Intent i) {
        try {
            startActivity(i);
            return true;
        } catch (ActivityNotFoundException e) {
            return false;
        }
    }

    private File sementara() {
        return new File(getCacheDir(), "simpan.tmp");
    }

    private void jawab(String id, String kunci, String isi) {
        JSONObject j = new JSONObject();
        try {
            if (kunci != null) j.put(kunci, isi);
        } catch (JSONException e) {
            throw new IllegalStateException(e);
        }
        runOnUiThread(() -> web.evaluateJavascript("jawabAndroid(" + JSONObject.quote(id) + "," + j + ")", null));
    }

    private void salin(Uri u) throws IOException {
        try (InputStream a = new FileInputStream(sementara()); OutputStream b = getContentResolver().openOutputStream(u)) {
            if (b == null) throw new IOException("output");
            byte[] q = new byte[65536];
            for (int n; (n = a.read(q)) > 0; ) b.write(q, 0, n);
        } finally {
            sementara().delete();
        }
        terakhir = u;
        mimeTerakhir = mime;
    }

    /** Dipanggil dari api.js. Isi berkas dikirim bertahap dalam base64. */
    private class Jembatan {
        @JavascriptInterface
        public void mulai(String n, String m) throws IOException {
            if (tulisan != null) tulisan.close();
            nama = n;
            mime = m;
            tulisan = new FileOutputStream(sementara());
        }

        @JavascriptInterface
        public void tulis(String b64) throws IOException {
            tulisan.write(Base64.decode(b64, Base64.DEFAULT));
        }

        @JavascriptInterface
        public void selesai(String id) {
            try {
                tulisan.close();
                tulisan = null;
                if (Build.VERSION.SDK_INT < 29) {      // Android 8 dan 9: pengguna memilih tempatnya
                    idSimpan = id;
                    Intent i = new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType(mime).putExtra(Intent.EXTRA_TITLE, nama);
                    runOnUiThread(() -> startActivityForResult(i, SIMPAN));
                    return;
                }
                ContentResolver cr = getContentResolver();
                ContentValues v = new ContentValues();
                v.put(MediaStore.Downloads.DISPLAY_NAME, nama);
                v.put(MediaStore.Downloads.MIME_TYPE, mime);
                v.put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS);
                v.put(MediaStore.Downloads.IS_PENDING, 1);
                Uri u = cr.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, v);
                if (u == null) throw new IOException("insert");
                try {
                    salin(u);
                } catch (IOException e) {
                    cr.delete(u, null, null);
                    throw e;
                }
                v.clear();
                v.put(MediaStore.Downloads.IS_PENDING, 0);
                cr.update(u, v, null, null);
                jawab(id, "lokasi", "Download/" + nama);
            } catch (IOException | RuntimeException e) {
                jawab(id, "galat", "gagal");
            }
        }

        @JavascriptInterface
        public void ingat(String kunci, String isi) {
            getPreferences(MODE_PRIVATE).edit().putString(kunci, isi).commit();
        }

        @JavascriptInterface
        public String ingatan(String kunci) {
            return getPreferences(MODE_PRIVATE).getString(kunci, null);
        }

        @JavascriptInterface
        public boolean gelap() {
            return sistemGelap(getResources().getConfiguration());
        }

        @JavascriptInterface
        public void bar(boolean gelap) {
            runOnUiThread(() -> warnaBar(gelap));
        }

        @JavascriptInterface
        public boolean buka() {
            return terakhir != null && MainActivity.this.buka(new Intent(Intent.ACTION_VIEW).setDataAndType(terakhir, mimeTerakhir).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION));
        }

        @JavascriptInterface
        public void cetak(String html, String judul) {
            runOnUiThread(() -> {
                webCetak = new WebView(MainActivity.this);      // disimpan supaya tidak dibuang sebelum selesai dicetak
                webCetak.setWebViewClient(new WebViewClient() {
                    @Override
                    public void onPageFinished(WebView v, String u) {
                        if (webCetak != v) return;
                        ((PrintManager) getSystemService(PRINT_SERVICE)).print(judul, v.createPrintDocumentAdapter(judul),
                            new PrintAttributes.Builder().setMediaSize(PrintAttributes.MediaSize.ISO_A4).build());
                        webCetak = null;
                    }
                });
                webCetak.loadDataWithBaseURL(null, html, "text/html", "utf-8", null);
            });
        }
    }

    @Override
    protected void onActivityResult(int kode, int hasil, Intent d) {
        Uri u = hasil == RESULT_OK && d != null ? d.getData() : null;
        if (kode == PILIH && tungguFile != null) {
            tungguFile.onReceiveValue(u == null ? null : new Uri[] {u});
            tungguFile = null;
        } else if (kode == SIMPAN && idSimpan != null) {
            String id = idSimpan;
            idSimpan = null;
            if (u == null) {
                sementara().delete();
                jawab(id, null, null);
                return;
            }
            try {
                salin(u);
                jawab(id, "lokasi", nama);
            } catch (IOException | RuntimeException e) {
                jawab(id, "galat", "gagal");
            }
        }
    }

    @Override
    public void onBackPressed() {
        web.evaluateJavascript("window.kembali ? kembali() : false", r -> {
            if (!"true".equals(r)) moveTaskToBack(true);      // hasil simulasi tetap ada saat aplikasi dibuka lagi
        });
    }

    @Override
    protected void onDestroy() {
        web.destroy();
        super.onDestroy();
    }
}
