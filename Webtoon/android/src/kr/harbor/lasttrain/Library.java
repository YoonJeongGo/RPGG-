package kr.harbor.lasttrain;

import java.io.*;
import java.nio.charset.StandardCharsets;
import java.nio.file.*;
import java.util.*;

/** One writer on the I/O executor. Readers only see a complete catalog and immutable media. */
final class Library {
    interface Probe { int[] inspect(File file) throws IOException; }

    static final class Entry {
        final Episode episode;
        final String version;
        final File data;
        Entry(Episode ep,String version,File data) {
            episode=ep; this.version=version; this.data=data;
        }
    }

    private final File shelves, staging;
    private static final String BASE="bundled";
    private final Set<String> people, bundled;
    private final Probe probe;
    private final Map<String,Entry> active=new TreeMap<>();
    private volatile String snapshot="[]";

    Library(File root, Set<String> people, Set<String> bundled, Probe probe) throws IOException {
        shelves=new File(root,"shelves");
        staging=new File(root,"incoming");
        Files.createDirectories(shelves.toPath());
        Files.createDirectories(staging.toPath());
        this.people=people;
        this.bundled=bundled;
        this.probe=probe;
    }

    String packages() { return snapshot; }

    private static boolean version(String v) { return v.matches("[0-9a-f]{32}"); }

    // This function is called only for a private, unpublished staging directory.
    static void discard(File stage) {
        if (stage==null) return;
        File[] files=stage.listFiles();
        if (files!=null) for (File f:files) discard(f);
        stage.delete();
    }

    private Entry read(File folder,String id,String rev,boolean checkImages) throws IOException {
        Map<String,int[]> checked=new HashMap<>();
        String raw=Archive.metadata(new File(folder,"episode.json"));
        Episode ep=new Episode(raw,rev,people,(path,w,h)->{
            int[] info=checked.get(path);
            if (info==null) {
                File f=Archive.child(folder,path);
                if (!f.isFile() || f.length()==0) throw new IOException("참조한 그림이 없습니다.");
                info=checkImages ? probe.inspect(f) : new int[]{w,h};
                checked.put(path,info);
            }
            if (checkImages && w>0 && (info[0]!=w || info[1]!=h))
                throw new IOException("그림 원본 크기와 컷의 w, h가 다릅니다.");
        });
        if (id!=null && !ep.id.equals(id)) throw new IOException("회차 ID가 다릅니다.");
        return new Entry(ep,rev,folder);
    }

    private static String build(Map<String,Entry> books) throws IOException {
        StringBuilder s=new StringBuilder("[");
        for (Entry e:books.values()) {
            if (s.length()+e.episode.json.length()>12*Archive.MB)
                throw new IOException("추가 회차의 정보 용량이 너무 큽니다.");
            if (s.length()>1) s.append(',');
            s.append(e.episode.json);
        }
        return s.append(']').toString();
    }

    private String[] pointers(File dir) throws IOException {
        File marker=new File(dir,"active");
        if (!marker.isFile() || marker.length()>80) throw new IOException("회차 버전 정보를 확인할 수 없습니다.");
        return new String(Files.readAllBytes(marker.toPath()),StandardCharsets.US_ASCII).split("\n");
    }

    int load() throws IOException {
        File[] pending=staging.listFiles();
        if (pending!=null) for (File f:pending) discard(f);
        File[] dirs=shelves.listFiles();
        if (dirs==null) throw new IOException("저장된 회차를 읽을 수 없습니다.");
        int issues=0;
        for (File dir:dirs) {
            String id=dir.getName();
            if (!Episode.key(id) || !dir.isDirectory()) continue;
            try {
                for (String rev:pointers(dir)) {
                    if (BASE.equals(rev) && bundled.contains(id)) break;
                    if (!version(rev)) continue;
                    try {
                        active.put(id,read(new File(dir,rev),id,rev,false));
                        break;
                    } catch (IOException | RuntimeException bad) { issues++; }
                }
            } catch (IOException bad) { issues++; }
        }
        snapshot=build(active);
        return issues;
    }

    Entry prepare(InputStream input) throws IOException {
        File stage=Files.createTempDirectory(staging.toPath(),"import-").toFile();
        boolean ready=false;
        try {
            Set<String> images=Archive.unpack(input,stage);
            String rev=UUID.randomUUID().toString().replace("-","");
            Entry entry=read(new File(stage,"data"),null,rev,true);
            if (!images.equals(entry.episode.paths)) throw new IOException("회차에서 사용하지 않는 그림이 포함되어 있습니다.");
            ready=true;
            return entry;
        } finally {
            if (!ready) discard(stage);
        }
    }

    boolean exists(String id) { return active.containsKey(id) || bundled.contains(id); }

    private String prior(String id) throws IOException {
        Entry now=active.get(id);
        File dir=new File(shelves,id);
        if (!new File(dir,"active").isFile()) return null;
        String selected=now==null ? BASE : now.version;
        for (String rev:pointers(dir))
            if (!rev.equals(selected) && (version(rev) || (BASE.equals(rev) && bundled.contains(id)))) return rev;
        return null;
    }

    boolean hasPrevious(String id) throws IOException { return prior(id)!=null; }

    static void switchVersion(File dir,String current,String previous) throws IOException {
        if ((!BASE.equals(current) && !version(current)) ||
            (!previous.isEmpty() && !BASE.equals(previous) && !version(previous))) throw new IOException("버전 오류");
        File temp=File.createTempFile("next-",".tmp",dir);
        try {
            try (FileOutputStream out=new FileOutputStream(temp)) {
                out.write((current+"\n"+previous+"\n").getBytes(StandardCharsets.US_ASCII));
                out.getFD().sync();
            }
            Files.move(temp.toPath(),new File(dir,"active").toPath(),
                StandardCopyOption.ATOMIC_MOVE,StandardCopyOption.REPLACE_EXISTING);
        } finally { temp.delete(); }
    }

    void publish(Entry prepared,boolean restore) throws IOException {
        String id=prepared.episode.id;
        File dir=new File(shelves,id);
        Files.createDirectories(dir.toPath());
        Entry old=active.get(id);
        String previous=old!=null ? old.version : bundled.contains(id) ? BASE : "";
        Entry next=prepared;
        if (restore) {
            String rev=prior(id);
            if (rev==null) throw new IOException("복원할 이전 판이 없습니다.");
            if (BASE.equals(rev)) {
                Map<String,Entry> remaining=new TreeMap<>(active);
                remaining.remove(id);
                String restored=build(remaining);
                switchVersion(dir,BASE,previous);
                active.remove(id);
                snapshot=restored;
                return;
            }
            next=read(new File(dir,rev),id,rev,true);
        }
        File target=new File(dir,next.version);
        Entry installed=new Entry(next.episode,next.version,target);
        Map<String,Entry> copy=new TreeMap<>(active);
        copy.put(id,installed);
        String json=build(copy);
        if (!restore) Files.move(prepared.data.toPath(),target.toPath(),StandardCopyOption.ATOMIC_MOVE);
        // Commit point. Never modify a published revision, even if its filename is reused by an update.
        switchVersion(dir,installed.version,previous);
        active.put(id,installed);
        snapshot=json;
    }

    InputStream open(String relative) throws IOException {
        String[] part=relative.split("/",3);
        if (part.length!=3 || !Episode.key(part[0]) || !version(part[1]) || !Episode.picture(part[2]))
            throw new FileNotFoundException();
        File dir=new File(new File(shelves,part[0]),part[1]);
        return new FileInputStream(Archive.child(dir,part[2]));
    }
}
