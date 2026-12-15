package kr.harbor.lasttrain;

import android.app.*;
import android.content.*;
import android.content.pm.ActivityInfo;
import android.graphics.Color;
import android.net.Uri;
import android.os.*;
import android.view.*;
import android.webkit.*;
import android.widget.*;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.util.HashSet;
import java.util.Set;
import java.util.concurrent.*;

public final class MainActivity extends Activity {
    private static final int PICK=30, EXPORT=31;
    private static final int NIGHT=Color.rgb(17,18,22);
    private static final ExecutorService IO=Executors.newSingleThreadExecutor();
    private FrameLayout root;
    private WebView web;
    private LocalWeb client;
    private Library library;
    private boolean immersive, busy, backPending;
    private long interaction=-10000;
    private int waiting;
    private byte[] exportBytes;
    private Library.Entry asking;

    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        if (getResources().getConfiguration().smallestScreenWidthDp<600 && !isInMultiWindowMode())
            setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_SENSOR_PORTRAIT);
        if (Build.VERSION.SDK_INT>=30) getWindow().setDecorFitsSystemWindows(false);
        if (Build.VERSION.SDK_INT>=33) getOnBackInvokedDispatcher().registerOnBackInvokedCallback(
            android.window.OnBackInvokedDispatcher.PRIORITY_DEFAULT,this::back);
        root=new FrameLayout(this);
        root.setBackgroundColor(NIGHT);
        if (Build.VERSION.SDK_INT>=30) root.setOnApplyWindowInsetsListener((v,insets)->{
            android.graphics.Insets safe=insets.getInsets(WindowInsets.Type.displayCutout() |
                WindowInsets.Type.systemBars() | WindowInsets.Type.ime());
            v.setPadding(safe.left,safe.top,safe.right,safe.bottom);
            return WindowInsets.CONSUMED;
        });
        setContentView(root);
        root.addView(new ProgressBar(this),new FrameLayout.LayoutParams(-2,-2,Gravity.CENTER));
        IO.execute(()->{
            try {
                Set<String> people=new HashSet<>(), bundled=new HashSet<>();
                DeviceFiles.catalog(getAssets(),people,bundled);
                Library l=new Library(getNoBackupFilesDir(),people,bundled,DeviceFiles::inspect);
                int issues=l.load();
                runOnUiThread(()->{
                    if (!alive()) return;
                    library=l;
                    openWeb();
                    if (issues>0) notice("일부 저장 회차를 읽지 못해 사용 가능한 판을 열었습니다.");
                });
            } catch (IOException | RuntimeException bad) {
                runOnUiThread(()->errorView("서재 정보를 읽지 못했습니다."));
            }
        });
    }

    private boolean alive() { return !isFinishing() && !isDestroyed(); }

    private void openWeb() {
        try {
            root.removeAllViews();
            client=new LocalWeb(this,library);
            web=new WebView(this);
            web.setBackgroundColor(NIGHT);
            client.configure(web);
            web.addJavascriptInterface(new Bridge(client),"Android");
            root.addView(web,new FrameLayout.LayoutParams(-1,-1));
            web.loadUrl(LocalWeb.INDEX);
            root.requestApplyInsets();
        } catch (IOException | RuntimeException unavailable) {
            errorView("Android System WebView와 앱 설치 상태를 확인해 주세요.");
        }
    }

    private void errorView(String message) {
        if (!alive()) return;
        root.removeAllViews();
        Button again=new Button(this);
        again.setText(message+"\n다시 열기");
        again.setOnClickListener(v->recreate());
        root.addView(again,new FrameLayout.LayoutParams(-2,-2,Gravity.CENTER));
    }

    void rendererStopped(WebView view) {
        root.removeView(view);
        view.destroy();
        web=null;
        errorView("서재 화면이 종료되었습니다.");
    }

    @Override public void onUserInteraction() {
        super.onUserInteraction();
        interaction=SystemClock.uptimeMillis();
    }

    private boolean local() {
        return alive() && web!=null && client.trusted && LocalWeb.home(web.getUrl());
    }

    private void notice(String message) {
        if (!alive()) return;
        if (local()) web.evaluateJavascript("if(typeof window.onNativeMessage==='function')window.onNativeMessage("+
            Json.write(message)+");",null);
        else Toast.makeText(this,message,Toast.LENGTH_LONG).show();
    }

    private void back() {
        if (!local()) { finish(); return; }
        if (backPending) return;
        backPending=true;
        web.evaluateJavascript("typeof window.onBookBack==='function' && window.onBookBack()===true",handled->{
            backPending=false;
            if (!"true".equals(handled) && alive()) finish();
        });
    }

    @SuppressWarnings("deprecation")
    @Override public void onBackPressed() { back(); }

    @SuppressWarnings("deprecation")
    private void fullscreen(boolean hide) {
        immersive=hide;
        if (Build.VERSION.SDK_INT>=30) {
            WindowInsetsController c=getWindow().getInsetsController();
            if (c==null) return;
            c.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
            if (hide) c.hide(WindowInsets.Type.systemBars());
            else c.show(WindowInsets.Type.systemBars());
        } else {
            getWindow().getDecorView().setSystemUiVisibility(hide ? View.SYSTEM_UI_FLAG_FULLSCREEN |
                View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY : View.SYSTEM_UI_FLAG_VISIBLE);
        }
        root.requestApplyInsets();
    }

    @Override public void onWindowFocusChanged(boolean focus) {
        super.onWindowFocusChanged(focus);
        if (focus && immersive) fullscreen(true);
    }

    // JavaScript interfaces run off the UI thread. Recheck the current document on the UI thread.
    private final class Bridge {
        private final LocalWeb origin;
        Bridge(LocalWeb origin) { this.origin=origin; }
        private void ui(Runnable action) {
            if (origin.trusted) runOnUiThread(()->{ if (origin==client && local()) action.run(); });
        }
        @JavascriptInterface public String packages() { return origin.trusted ? library.packages() : "[]"; }
        @JavascriptInterface public void pickZip() { ui(()->choose(PICK,null)); }
        @JavascriptInterface public void exportJson(String json) { ui(()->choose(EXPORT,json)); }
        @JavascriptInterface public void immersive(boolean hide) { ui(()->fullscreen(hide)); }
        @JavascriptInterface public void setBrightness(double fraction) {
            if (!Double.isFinite(fraction)) return;
            ui(()->{
                WindowManager.LayoutParams p=getWindow().getAttributes();
                p.screenBrightness=(float)Math.max(0.01,Math.min(1,fraction));
                getWindow().setAttributes(p);
            });
        }
    }

    private void choose(int action,String json) {
        if (busy) { notice("파일 작업이 진행 중입니다."); return; }
        if (SystemClock.uptimeMillis()-interaction>5000) { notice("파일 버튼을 다시 눌러 주세요."); return; }
        interaction=-10000;
        busy=true;
        if (action==PICK) {
            // Providers often mark locally copied ZIPs as application/octet-stream.
            launch(PICK,new Intent(Intent.ACTION_OPEN_DOCUMENT).setType("*/*")
                .putExtra(Intent.EXTRA_MIME_TYPES,new String[]{"application/zip","application/x-zip","application/x-zip-compressed","application/octet-stream"})
                .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION));
        } else {
            if (json==null || json.length()>8*Archive.MB) { done("평가 파일의 크기를 확인해 주세요."); return; }
            IO.execute(()->{
                try {
                    if (!DeviceFiles.review(json)) throw new IOException();
                    byte[] bytes=json.getBytes(StandardCharsets.UTF_8);
                    if (bytes.length>16*Archive.MB) throw new IOException();
                    runOnUiThread(()->{
                        if (!local()) { done(null); return; }
                        exportBytes=bytes;
                        launch(EXPORT,new Intent(Intent.ACTION_CREATE_DOCUMENT).setType("application/json")
                            .addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION)
                            .putExtra(Intent.EXTRA_TITLE,"막차서재_평가_"+LocalDate.now()+".json"));
                    });
                } catch (IOException | RuntimeException bad) {
                    runOnUiThread(()->done("평가 JSON의 형식과 크기를 확인해 주세요."));
                }
            });
        }
    }

    @SuppressWarnings("deprecation")
    private void launch(int action,Intent intent) {
        waiting=action;
        try {
            startActivityForResult(intent.addCategory(Intent.CATEGORY_OPENABLE)
                .putExtra(Intent.EXTRA_LOCAL_ONLY,true),action);
        } catch (RuntimeException bad) { done("기기에서 파일 선택기를 열 수 없습니다."); }
    }

    private void done(String message) {
        waiting=0;
        exportBytes=null;
        busy=false;
        if (message!=null) notice(message);
    }

    @SuppressWarnings("deprecation")
    @Override protected void onActivityResult(int request,int result,Intent data) {
        super.onActivityResult(request,result,data);
        if (request!=PICK && request!=EXPORT) return;
        if (request!=waiting) { notice("파일 작업을 다시 시작해 주세요."); return; }
        waiting=0;
        if (result!=RESULT_OK) { done(null); return; }
        Uri uri=data==null ? null : data.getData();
        if (uri==null || !"content".equals(uri.getScheme()) || uri.getAuthority()==null) {
            done("기기의 문서 선택기로 파일을 선택해 주세요.");
            return;
        }
        if (request==EXPORT) {
            byte[] bytes=exportBytes;
            IO.execute(()->{
                try {
                    try (OutputStream out=getContentResolver().openOutputStream(uri,"wt")) {
                        if (out==null || bytes==null) throw new IOException();
                        out.write(bytes);
                        out.flush();
                    }
                    runOnUiThread(()->done("평가 JSON을 저장했습니다."));
                } catch (IOException | RuntimeException bad) {
                    runOnUiThread(()->done("저장 위치와 남은 공간을 확인해 주세요."));
                }
            });
        } else {
            notice("회차 파일을 확인하고 있습니다.");
            IO.execute(()->prepare(uri));
        }
    }

    private void prepare(Uri uri) {
        Library.Entry temp=null;
        try {
            try (InputStream in=getContentResolver().openInputStream(uri)) {
                if (in==null) throw new IOException();
                temp=library.prepare(in);
            }
            Library.Entry item=temp;
            String id=item.episode.id;
            boolean duplicate=library.exists(id);
            boolean previous=duplicate && library.hasPrevious(id);
            runOnUiThread(()->confirm(item,duplicate,previous));
        } catch (IOException | RuntimeException bad) {
            if (temp!=null) Library.discard(temp.data.getParentFile());
            String reason=bad.getClass()==IOException.class && bad.getMessage()!=null ?
                bad.getMessage() : "ZIP 파일을 읽을 수 없습니다. 형식과 저장 공간을 확인해 주세요.";
            runOnUiThread(()->done(reason));
        }
    }

    private void confirm(Library.Entry item,boolean duplicate,boolean previous) {
        if (!local()) { release(item); done(null); return; }
        asking=item;
        AlertDialog.Builder prompt=new AlertDialog.Builder(this)
            .setTitle(duplicate ? "같은 회차를 교체할까요?" : "회차를 추가할까요?")
            .setMessage(item.episode.title+"\n"+item.episode.id+(duplicate ?
                "\n\n현재 판과 감상 기록은 보관합니다. 컷 순서가 바뀌면 저장 위치가 달라질 수 있습니다." : ""))
            .setPositiveButton(duplicate ? "새 판 적용" : "추가",(d,w)->commit(item,false))
            .setNegativeButton("취소",(d,w)->cancel(item))
            .setOnCancelListener(d->cancel(item));
        if (previous) prompt.setNeutralButton("이전 판 복원",(d,w)->commit(item,true));
        prompt.show();
    }

    private void release(Library.Entry item) { IO.execute(()->Library.discard(item.data.getParentFile())); }
    private void cancel(Library.Entry item) { asking=null; release(item); done(null); }

    private void commit(Library.Entry item,boolean restore) {
        asking=null;
        IO.execute(()->{
            try {
                library.publish(item,restore);
                runOnUiThread(()->{
                    done(null);
                    if (local()) web.evaluateJavascript(
                        "if(typeof window.onPackageChange==='function')window.onPackageChange();",null);
                    notice(restore ? "이전 판을 복원했습니다." : "회차를 등록했습니다.");
                });
            } catch (IOException | RuntimeException bad) {
                runOnUiThread(()->done("저장하지 못했습니다. 기존 회차를 유지합니다."));
            } finally { Library.discard(item.data.getParentFile()); }
        });
    }

    @Override protected void onPause() { if (web!=null) web.onPause(); super.onPause(); }
    @Override protected void onResume() { super.onResume(); if (web!=null) web.onResume(); }
    @Override protected void onDestroy() {
        if (asking!=null) release(asking);
        if (client!=null) client.trusted=false;
        if (web!=null) {
            root.removeView(web);
            web.removeJavascriptInterface("Android");
            web.destroy();
            web=null;
        }
        super.onDestroy();
    }
}
