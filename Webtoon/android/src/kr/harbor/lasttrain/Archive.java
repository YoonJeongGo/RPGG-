package kr.harbor.lasttrain;

import java.io.*;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.util.*;
import java.util.zip.*;

final class Archive {
    static final int MB=1024*1024;
    static final int META=2*MB;
    private static final long ZIP=512L*MB, EXPANDED=768L*MB, SINGLE=64L*MB;
    private static final int COUNT=1024;

    static File child(File dir,String relative) throws IOException {
        if (!Episode.path(relative)) throw new IOException("잘못된 파일 경로입니다.");
        File path=new File(dir,relative).getCanonicalFile();
        if (!path.getPath().startsWith(dir.getCanonicalPath()+File.separator))
            throw new IOException("폴더 밖의 파일은 열 수 없습니다.");
        return path;
    }

    static String metadata(File file) throws IOException {
        if (!file.isFile() || file.length()>META) throw new IOException("episode.json 파일을 확인해 주세요.");
        ByteBuffer data=ByteBuffer.wrap(Files.readAllBytes(file.toPath()));
        String value=StandardCharsets.UTF_8.newDecoder().decode(data).toString();
        return value.startsWith("\ufeff") ? value.substring(1) : value;
    }

    static void copy(InputStream in, File target, long max, ZipEntry entry) throws IOException {
        byte[] buffer=new byte[64*1024];
        long total=0;
        CRC32 crc=new CRC32();
        if (!target.createNewFile()) throw new IOException("파일 경로가 중복됩니다.");
        try (FileOutputStream out=new FileOutputStream(target)) {
            int count;
            while ((count=in.read(buffer))!=-1) {
                total+=count;
                if (total>max) throw new IOException("파일이 제한 크기를 초과했습니다.");
                if (entry!=null) crc.update(buffer,0,count);
                out.write(buffer,0,count);
            }
            if (entry!=null) {
                if (total!=entry.getSize() || crc.getValue()!=entry.getCrc()) throw bad("그림 검증");
                out.getFD().sync();
            }
        }
    }

    private static IOException bad(String step) {
        return new IOException("손상되었거나 지원하지 않는 ZIP 파일입니다. ("+step+")");
    }

    // Bound the central directory before ZipFile allocates its entry table. No split files or ZIP64.
    private static int entryCount(File zip) throws IOException {
        try (RandomAccessFile f=new RandomAccessFile(zip,"r")) {
            int size=(int)Math.min(f.length(),65557);
            byte[] tail=new byte[size];
            f.seek(f.length()-size);
            f.readFully(tail);
            ByteBuffer b=ByteBuffer.wrap(tail).order(ByteOrder.LITTLE_ENDIAN);
            for (int i=size-22;i>=0;i--) {
                if (b.getInt(i)!=0x06054b50 || i+22+(b.getShort(i+20)&65535)!=size) continue;
                int count=b.getShort(i+10)&65535;
                int len=b.getInt(i+12), start=b.getInt(i+16);
                if (b.getInt(i+4)!=0 || count<1 || count>COUNT || b.getShort(i+8)!=count ||
                    len<46*count || len>2*MB || start<0 || (long)start+len!=f.length()-size+i) throw bad("디렉터리 크기");
                byte[] directory=new byte[len];
                f.seek(start);
                f.readFully(directory);
                ByteBuffer d=ByteBuffer.wrap(directory).order(ByteOrder.LITTLE_ENDIAN);
                int off=0;
                for (int n=0;n<count;n++) {
                    if (off>len-46 || d.getInt(off)!=0x02014b50 || (d.getShort(off+8)&1)!=0 ||
                        d.getInt(off+20)<0 || d.getInt(off+24)<0 || d.getInt(off+42)<0 ||
                        d.getInt(off+42)>=start || (d.getShort(off+40)&0xf000)==0xa000) throw bad("파일 속성");
                    off+=46+(d.getShort(off+28)&65535)+(d.getShort(off+30)&65535)+(d.getShort(off+32)&65535);
                }
                if (off!=len) throw bad("목록 길이");
                return count;
            }
            throw bad("목록 끝");
        }
    }

    static Set<String> unpack(InputStream in, File stage) throws IOException {
        File zip=new File(stage,"input.zip"), data=new File(stage,"data");
        copy(in,zip,ZIP,null);
        int count=entryCount(zip);
        if (!data.mkdir()) throw bad("임시 폴더");
        Set<String> seen=new HashSet<>(), images=new HashSet<>();
        try (ZipFile z=new ZipFile(zip,StandardCharsets.UTF_8)) {
            if (z.size()!=count) throw bad("파일 개수");
            long total=0;
            List<? extends ZipEntry> entries=Collections.list(z.entries());
            if (entries.size()!=count) throw bad("목록 개수");
            for (ZipEntry e:entries) {
                String name=e.getName();
                if (e.isDirectory()) name=name.substring(0,name.length()-1);
                if (!Episode.path(name) || !seen.add(name.toLowerCase(Locale.ROOT)))
                    throw new IOException("ZIP에 잘못되거나 중복된 경로가 있습니다.");
                if (e.getMethod()!=ZipEntry.STORED && e.getMethod()!=ZipEntry.DEFLATED) throw bad("압축 방식");
                long size=e.getSize(), compressed=e.getCompressedSize();
                if (compressed<0 || compressed>zip.length() || size<0 || size>SINGLE ||
                    (total+=size)>EXPANDED || size>Math.max(MB,compressed*250L))
                    throw new IOException("ZIP 파일 크기나 압축률이 제한을 초과했습니다.");
                if (e.isDirectory()) {
                    if (size!=0) throw bad("디렉터리 항목");
                } else if ("episode.json".equals(name)) {
                    if (size<2 || size>META) throw bad("원고 용량");
                } else {
                    if (!Episode.picture(name) || size==0) throw new IOException("ZIP에는 회차 정보와 그림만 넣어 주세요.");
                    images.add(name);
                }
            }
            if (!seen.contains("episode.json") || images.isEmpty()) throw new IOException("ZIP 최상위에 episode.json과 그림이 필요합니다.");
            if (total+32L*MB>stage.getUsableSpace()) throw new IOException("기기 저장 공간이 부족합니다.");
            for (ZipEntry e:entries) {
                if (e.isDirectory()) continue;
                File target=child(data,e.getName());
                File parent=target.getParentFile();
                if (!parent.isDirectory() && !parent.mkdirs()) throw bad("하위 폴더");
                try (InputStream input=z.getInputStream(e)) { copy(input,target,e.getSize(),e); }
            }
        }
        return images;
    }
}
