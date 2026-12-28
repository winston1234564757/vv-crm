package com.vvcrm.lifeos.system

import android.os.Build
import android.service.quicksettings.Tile
import android.service.quicksettings.TileService

internal class LifeQuickTile : TileService() {
    override fun onStartListening() {
        super.onStartListening()
        qsTile?.let { tile ->
            tile.state = Tile.STATE_INACTIVE
            tile.updateTile()
        }
    }

    override fun onClick() {
        super.onClick()
        if (isLocked) unlockAndRun(::openCapture)
        else openCapture()
    }

    @Suppress("DEPRECATION")
    private fun openCapture() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
            startActivityAndCollapse(LifeShortcutIntents.pending(this, LifeDestination.Capture))
        } else {
            startActivityAndCollapse(
                LifeShortcutIntents.intent(this, LifeDestination.Capture).addFlags(android.content.Intent.FLAG_ACTIVITY_NEW_TASK),
            )
        }
    }
}
