package com.gnrmadlab42.spatialfocussanctuary

import android.app.Application
import com.pico.spatial.ui.foundation.dsl.DefaultWindowContainer
import com.pico.spatial.ui.foundation.dsl.Form
import com.pico.spatial.ui.foundation.dsl.SpatialAppScope
import com.pico.spatial.ui.foundation.dsl.WindowContainer
import com.pico.spatial.ui.foundation.dsl.WindowContainerSize
import com.pico.spatial.ui.foundation.dsl.WorldScale
import com.pico.spatial.ui.foundation.dsl.launch
import com.pico.spatial.ui.platform.resize.ContainerResizeType

/**
 * Registers the PICO OS 6 Spatial WindowContainers for Spatial Focus Sanctuary:
 *  - Primary spatial stage container (1600x900, resizable, world-scaled)
 *  - Companion spatial control drawer container (480x720)
 */
class SpatialApplication : Application() {
    override fun onCreate() {
        super.onCreate()
        SpatialAppScope.launch {
            DefaultWindowContainer(
                id = "spatial_focus_sanctuary",
                defaultSize = WindowContainerSize(1600, 900),
                resizeType = ContainerResizeType.FREE,
                worldScale = WorldScale.AUTO,
                form = Form.PANEL
            ) {
                SpatialStageScreen()
            }

            WindowContainer(
                id = "spatial_focus_sanctuary_controls",
                defaultSize = WindowContainerSize(480, 720),
                resizeType = ContainerResizeType.PROPORTIONAL,
                worldScale = WorldScale.AUTO,
                form = Form.PANEL
            ) {
                SpatialControlsPanel()
            }
        }
    }
}
