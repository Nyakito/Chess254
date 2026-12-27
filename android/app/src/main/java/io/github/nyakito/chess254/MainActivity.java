package io.github.nyakito.chess254;

import android.content.Intent;
import android.os.Bundle;
import androidx.activity.EdgeToEdge;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(ShareInPlugin.class);
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
        // A share that started the app. Not when Android recreates the activity, or it would open twice.
        if (savedInstanceState == null) ShareInPlugin.handle(getContentResolver(), getIntent());
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        ShareInPlugin.handle(getContentResolver(), intent);
    }
}
