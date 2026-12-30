package info.inok.helper;

import android.app.Activity;
import android.os.Bundle;
import android.util.Log;
import android.widget.TextView;

/** stands on top with the address it was given: `dumpsys activity` names it, the log keeps the address */
public class LinkActivity extends Activity {
    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        Log.i("InokHelper", "link " + getIntent().getDataString());
        TextView t = new TextView(this);
        t.setText(String.valueOf(getIntent().getDataString()));
        setContentView(t);
    }
}
