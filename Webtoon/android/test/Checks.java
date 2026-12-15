package kr.harbor.lasttrain;

import java.io.*;
import java.nio.charset.StandardCharsets;
import java.nio.file.*;
import java.util.*;
import java.util.zip.*;

/** JVM checks on primitives and malformed input only. No catalog entries, episodes or artwork. */
public final class Checks {
    private interface Attempt { void run() throws Exception; }
    private static int checks;
    private static void expect(boolean ok) {
        if (!ok) throw new AssertionError("Check failed: "+(checks+1));
        checks++;
    }
    private static void rejects(Attempt test) throws Exception {
        try { test.run(); throw new AssertionError("Unexpected accept: "+(checks+1)); }
        catch (IOException expected) { checks++; }
    }
    private static byte[] archive(String... names) throws Exception {
        ByteArrayOutputStream buf=new ByteArrayOutputStream();
        try (ZipOutputStream zip=new ZipOutputStream(buf)) {
            for (String name:names) {
                zip.putNextEntry(new ZipEntry(name));
                if (name.equals("oversized.png")) zip.write(new byte[2*Archive.MB]);
                else if (!name.endsWith("/")) zip.write("{}".getBytes(StandardCharsets.UTF_8));
                zip.closeEntry();
            }
        }
        return buf.toByteArray();
    }
    private static Set<String> unpack(Path root,byte[] bytes) throws IOException {
        File stage=Files.createTempDirectory(root,"zip-").toFile();
        try { return Archive.unpack(new ByteArrayInputStream(bytes),stage); }
        finally { Library.discard(stage); }
    }

    public static void main(String[] args) throws Exception {
        Path root=Paths.get(args[0]);
        String a="aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa", b="bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb";
        for (String path:Arrays.asList("","/tmp/x.png","../x.png","a/../b.png","x//a.png",
            "C:/x.png","x\\a.png","..%2fx.png","./x.png","a.png?a=2","x.png#t",
            "javascript:foo.png","https://book.invalid/x.png","data:image/png","file:///a.png",
            "content://x.png","x.svg","x.js","a.png\u0000.jpg","a/ /2.png","a./x.png","x.png "))
            expect(!Episode.picture(path));
        for (String path:Arrays.asList("긴 그림/첫 컷 (1).webp","panels/001.png","a-1.JPG","a/b_2.jpeg"))
            expect(Episode.picture(path));
        expect(Episode.key("_-A") && !Episode.key("__defineGetter__"));
        expect(!Episode.key("__proto__") && !Episode.key("constructor") && !Episode.key("a/b"));
        for (String j:Arrays.asList("{'a':1}","{a:2}","[];alert(1)","/*x*/{}","[0,]","[01]","[1e400]",
            "{\"k\":null,\"k\":2}","\"\\ud800\"","\"\\udc01\"","\"a\nb\"","[NaN]","{}[]"))
            rejects(()->Json.read(j,100));
        rejects(()->Json.read("[1,2,3]",3));
        rejects(()->Json.read("[[[[[[[[[[[[[[[[[[[[[[[[[[]]]]]]]]]]]]]]]]]]]]]]]]]]",100));
        String s="한국어 🌓 \" </script>\u2028\n";
        expect(!Json.write(s).contains("<") && s.equals(Json.read(Json.write(s),5)));
        Episode.dimensions(1024,40000);
        rejects(()->Episode.dimensions(2048,40000));
        rejects(()->Episode.dimensions(100,65536));
        Episode.crop(Arrays.asList(24,39700,1000,300),1024,40000);
        for (String c:Arrays.asList("[]","[1,2,3]","[-1,0,4,4]","[0,0,0,1]","[0,0,10,20.5]",
            "[20,20,81,80]","[20,20,80,81]","[0,0,1e18,10]","[0,1,\"80\",2]"))
            rejects(()->Episode.crop(Json.read(c,10),100,100));
        Map<String,Object> line=new HashMap<>();
        line.put("type","sfx"); line.put("speaker",""); line.put("text","x"); line.put("x",50);
        line.put("align","center"); line.put("y",-2);
        Episode.line(line,Collections.emptySet());
        line.put("y",115);
        Episode.line(line,Collections.emptySet());
        line.put("text","\u3000");
        rejects(()->Episode.line(line,Collections.emptySet()));
        line.put("text","x"); line.put("x",101);
        rejects(()->Episode.line(line,Collections.emptySet()));
        line.put("x",10); line.put("speaker","000000000000");
        rejects(()->Episode.line(line,Collections.emptySet()));
        byte[] raw=archive("episode.json","dir/","dir/a.png");
        expect(unpack(root,raw).contains("dir/a.png"));
        for (String bad:Arrays.asList("../x.png","a/../../x.png","a.js","oversized.png",
            "/root.png","a.png#x","x\\y.png","A.PNG","dir/../x.png"))
            rejects(()->unpack(root,archive("episode.json","a.png",bad)));
        rejects(()->unpack(root,archive("a.png")));
        rejects(()->unpack(root,Arrays.copyOf(raw,raw.length-1)));
        byte[] broken=raw.clone();
        for (int i=0;i<broken.length-4;i++) if (broken[i]==80 && broken[i+1]==75 && broken[i+2]==1 && broken[i+3]==2) {
            broken[i+16]^=1;
            break;
        }
        rejects(()->unpack(root,broken));
        rejects(()->Archive.copy(new ByteArrayInputStream(raw),root.resolve("limit").toFile(),5,null));
        Path shelf=Files.createDirectory(root.resolve("atomic"));
        Library.switchVersion(shelf.toFile(),a,"");
        rejects(()->Library.switchVersion(shelf.toFile(),"../",a));
        expect(new String(Files.readAllBytes(shelf.resolve("active")),StandardCharsets.US_ASCII).equals(a+"\n\n"));
        Library.switchVersion(shelf.toFile(),b,a);
        expect(new String(Files.readAllBytes(shelf.resolve("active")),StandardCharsets.US_ASCII).equals(b+"\n"+a+"\n"));
        Library library=new Library(root.toFile(),Collections.emptySet(),Collections.singleton("base"),f->{ throw new IOException(); });
        expect(library.load()==0 && library.packages().equals("[]"));
        expect(library.exists("base") && !library.hasPrevious("base"));
        File bundled=Files.createDirectory(root.resolve("shelves/base")).toFile();
        Library.switchVersion(bundled,"bundled",b);
        expect(library.hasPrevious("base") && library.load()==0 && library.packages().equals("[]"));
        rejects(()->library.prepare(new ByteArrayInputStream(raw)));
        expect(library.packages().equals("[]") && Objects.requireNonNull(root.resolve("incoming").toFile().list()).length==0);
        rejects(()->library.open("a/"+a+"/episode.json"));
        rejects(()->library.open("a/"+a+"/../x.png"));
        System.out.println("JVM checks passed: "+checks);
    }
}
