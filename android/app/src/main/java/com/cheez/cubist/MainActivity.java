package com.cheez.cubist;

import android.content.pm.ActivityInfo;
import android.content.res.Configuration;
import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    public void onCreate(Bundle savedInstanceState) {
        keepPhoneUpright(getResources().getConfiguration());
        super.onCreate(savedInstanceState);
    }

    /** Also when a foldable is opened or closed. */
    @Override
    public void onConfigurationChanged(Configuration newConfig) {
        super.onConfigurationChanged(newConfig);
        keepPhoneUpright(newConfig);
    }

    /**
     * A phone lying on its side has no room for the cube and its moves together.
     * Tablets (at least 600dp on the short side) turn any way.
     */
    private void keepPhoneUpright(Configuration config) {
        setRequestedOrientation(
            config.smallestScreenWidthDp < 600
                ? ActivityInfo.SCREEN_ORIENTATION_PORTRAIT
                : ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED
        );
    }
}
