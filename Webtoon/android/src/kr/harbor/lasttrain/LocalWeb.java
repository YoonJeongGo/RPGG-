package kr.harbor.lasttrain;

import android.content.res.AssetManager;
import android.graphics.Bitmap;
import android.net.Uri;
import android.webkit.*;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.util.*;

final class LocalWeb extends WebViewClient {
    static final String HOME="https://book.invalid/";
    static final String INDEX=HOME+"index.html";
    private final MainActivity activity;
    private final AssetManager assets;
    private final Library library;
    private final String policy;
    volatile boolean trusted;

    LocalWeb(MainActivity activity,Library library) throws IOException {
        this.activity=activity;
        this.library=library;
        assets=activity.getAssets();
        try (BufferedReader r=new BufferedReader(new InputStreamReader(assets.open("csp.txt"),StandardCharsets.US_ASCII))) {
            policy=r.readLine();
            if (policy==null || !policy.startsWith("default-src 'none'")) throw new IOException("보안 설정을 읽을 수 없습니다.");
        }
    }

    @SuppressWarnings("deprecation")
    void configure(WebView w) {
        WebView.setWebContentsDebuggingEnabled(false);
        CookieManager.getInstance().setAcceptCookie(false);
        CookieManager.getInstance().setAcceptThirdPartyCookies(w,false);
        WebSettings s=w.getSettings();
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setAllowFileAccessFromFileURLs(false);
        s.setAllowUniversalAccessFromFileURLs(false);
        s.setBlockNetworkLoads(true);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        s.setGeolocationEnabled(false);
        s.setSaveFormData(false);
        s.setJavaScriptCanOpenWindowsAutomatically(false);
        s.setSupportMultipleWindows(false);
        s.setDomStorageEnabled(true);
        s.setJavaScriptEnabled(true);
        s.setTextZoom(100);
        s.setSupportZoom(true);
        s.setBuiltInZoomControls(true);
        s.setDisplayZoomControls(false);
        s.setMediaPlaybackRequiresUserGesture(true);
        s.setCacheMode(WebSettings.LOAD_DEFAULT);
        w.setWebViewClient(this);
        w.setDownloadListener((url,agent,disposition,type,length)->{});
        w.setWebChromeClient(new WebChromeClient(){
            @Override public void onPermissionRequest(PermissionRequest request) { request.deny(); }
            @Override public boolean onShowFileChooser(WebView view,android.webkit.ValueCallback<Uri[]> callback,
                                                       FileChooserParams params) {
                callback.onReceiveValue(null);
                return true;
            }
        });
    }

    static boolean home(String url) { return INDEX.equals(url) || HOME.equals(url); }

    @Override public void onPageStarted(WebView view,String url,Bitmap icon) {
        trusted=home(url);
        if (!trusted) view.stopLoading();
    }

    @Override public boolean shouldOverrideUrlLoading(WebView view,WebResourceRequest request) {
        return !request.isForMainFrame() || !home(request.getUrl().toString());
    }

    private static String mime(String path) {
        String p=path.toLowerCase(Locale.ROOT);
        if (p.endsWith(".png")) return "image/png";
        if (p.endsWith(".webp")) return "image/webp";
        if (p.endsWith(".jpg") || p.endsWith(".jpeg")) return "image/jpeg";
        if (p.endsWith(".woff2")) return "font/woff2";
        if (p.endsWith(".css")) return "text/css";
        if (p.equals("app.js") || p.equals("review.js") || p.equals("reader.js")) return "application/javascript";
        if (p.equals("catalog.json")) return "application/json";
        if (p.equals("index.html")) return "text/html";
        return null;
    }

    private static WebResourceResponse denied() {
        return new WebResourceResponse("text/plain","UTF-8",403,"Forbidden",
            Collections.singletonMap("Cache-Control","no-store"),new ByteArrayInputStream(new byte[0]));
    }

    @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
        Uri uri=request.getUrl();
        if (!"GET".equals(request.getMethod()) || !"https".equals(uri.getScheme()) ||
            !"book.invalid".equals(uri.getEncodedAuthority())) return denied();
        String raw=uri.getPath();
        if (raw==null || !raw.startsWith("/")) return denied();
        String name=raw.equals("/") ? "index.html" : raw.substring(1);
        boolean imported=name.startsWith("pkg/");
        if (request.isForMainFrame()!=name.equals("index.html") ||
            (request.isForMainFrame() && !home(uri.toString())) ||
            (!imported && !Episode.path(name))) return denied();
        String type=mime(name);
        if (type==null || (imported && !type.startsWith("image/"))) return denied();
        try {
            InputStream data=imported ? library.open(name.substring(4)) :
                assets.open("www/"+name,AssetManager.ACCESS_STREAMING);
            boolean image=type.startsWith("image/");
            Map<String,String> h=new HashMap<>();
            h.put("Content-Security-Policy",policy);
            h.put("X-Content-Type-Options","nosniff");
            h.put("X-Frame-Options","DENY");
            h.put("Referrer-Policy","no-referrer");
            h.put("Cross-Origin-Resource-Policy","same-origin");
            h.put("Cache-Control",image && imported ? "private, max-age=31536000, immutable" :
                image ? "private, no-cache" : "no-store");
            return new WebResourceResponse(type,image || type.startsWith("font/") ? null : "UTF-8",200,"OK",h,data);
        } catch (IOException | RuntimeException bad) { return denied(); }
    }

    @Override public boolean onRenderProcessGone(WebView view,RenderProcessGoneDetail detail) {
        trusted=false;
        activity.rendererStopped(view);
        return true;
    }
}
