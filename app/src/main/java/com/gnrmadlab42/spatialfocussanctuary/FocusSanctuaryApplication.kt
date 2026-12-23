// Spatial Focus Sanctuary - Copyright (c) 2026 G&R Mad Lab 42 LLC. MIT License.
package com.gnrmadlab42.spatialfocussanctuary

import android.app.Application
import androidx.compose.ui.unit.dp
import com.gnrmadlab42.spatialfocussanctuary.ui.SanctuaryRoomScreen
import com.gnrmadlab42.spatialfocussanctuary.ui.SoundscapeMixerPanel
import com.pico.spatial.ui.design.PicoTheme
import com.pico.spatial.ui.foundation.dsl.DefaultWindowContainer
import com.pico.spatial.ui.foundation.dsl.Form
import com.pico.spatial.ui.foundation.dsl.WindowContainer
import com.pico.spatial.ui.foundation.dsl.WindowContainerSize
import com.pico.spatial.ui.foundation.dsl.WorldScale
import com.pico.spatial.ui.foundation.dsl.launch
import com.pico.spatial.ui.platform.resize.ContainerResizeType

/** Id of the main sanctuary room panel (1600 x 900 dp). */
const val WINDOW_ROOM_ID = "spatial_focus_sanctuary"

/** Id of the companion soundscape and timer panel (520 x 760 dp). */
const val WINDOW_MIXER_ID = "spatial_focus_mixer"

/**
 * Registers the two native PICO OS 6 Spatial WindowContainers:
 *  - [WINDOW_ROOM_ID]: the sanctuary room with the breathing timer orb and four sound orbs.
 *  - [WINDOW_MIXER_ID]: a companion panel for timer presets and soundscape levels.
 */
class FocusSanctuaryApplication : Application() {
    override fun onCreate() {
        super.onCreate()
        launch {
            DefaultWindowContainer {
                PicoTheme {
                    SanctuaryRoomScreen()
                }
            }

            WindowContainer(
                id = WINDOW_MIXER_ID,
                defaultSize = WindowContainerSize(520.dp, 760.dp),
                resizeType = ContainerResizeType.ContentSize,
                worldScale = WorldScale.Dynamic,
                form = Form.Planar,
                enableMaterialBackground = true,
            ) {
                PicoTheme {
                    SoundscapeMixerPanel()
                }
            }
        }
    }
}
