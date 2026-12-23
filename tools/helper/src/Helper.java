// 휴대폰에서 셸 권한으로 실행되는 작은 도우미 (app_process 로 실행)
// 사용: CLASSPATH=/data/local/tmp/adbblocks.dex app_process / Helper <명령> [인자]
//   clip-get           → 클립보드 글자를 base64 로 출력
//   clip-set <base64>  → 클립보드에 글자 넣기
import android.content.ClipData;
import android.os.IBinder;
import android.util.Base64;
import java.lang.reflect.Method;

public class Helper {
  static final String PKG = "com.android.shell";

  static Object clipboard() throws Exception {
    Class<?> sm = Class.forName("android.os.ServiceManager");
    IBinder b = (IBinder) sm.getMethod("getService", String.class).invoke(null, "clipboard");
    Class<?> stub = Class.forName("android.content.IClipboard$Stub");
    return stub.getMethod("asInterface", IBinder.class).invoke(null, b);
  }

  // 안드로이드 버전마다 인자가 다르므로 이름이 같은 메서드를 찾아 기본값으로 채워 호출
  static Object call(Object svc, String name, Object first) throws Exception {
    Exception last = null;
    for (Method m : svc.getClass().getMethods()) {
      if (!m.getName().equals(name)) continue;
      Class<?>[] t = m.getParameterTypes();
      Object[] a = new Object[t.length];
      boolean pkgSet = false;
      for (int i = 0; i < t.length; i++) {
        if (first != null && i == 0) { a[i] = first; continue; }
        if (t[i] == String.class) { a[i] = pkgSet ? null : PKG; pkgSet = true; }
        else if (t[i] == int.class) a[i] = 0;
        else if (t[i] == boolean.class) a[i] = false;
        else a[i] = null;
      }
      try { return m.invoke(svc, a); } catch (Exception e) { last = e; }
    }
    if (last != null) throw last;
    throw new Exception("no method " + name);
  }

  public static void main(String[] args) throws Exception {
    String cmd = args.length > 0 ? args[0] : "";
    if (cmd.equals("clip-get")) {
      ClipData c = (ClipData) call(clipboard(), "getPrimaryClip", null);
      String s = "";
      if (c != null && c.getItemCount() > 0 && c.getItemAt(0).getText() != null) s = c.getItemAt(0).getText().toString();
      System.out.println("CLIP:" + Base64.encodeToString(s.getBytes("UTF-8"), Base64.NO_WRAP));
    } else if (cmd.equals("clip-set")) {
      String s = new String(Base64.decode(args.length > 1 ? args[1] : "", Base64.DEFAULT), "UTF-8");
      call(clipboard(), "setPrimaryClip", ClipData.newPlainText("adbblocks", s));
      System.out.println("OK");
    } else {
      System.out.println("usage: clip-get | clip-set <base64>");
    }
  }
}
