// Spatial Focus Sanctuary - Copyright (c) 2026 G&R Mad Lab 42 LLC. MIT License.
package com.gnrmadlab42.spatialfocussanctuary.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.pico.spatial.ui.design.Switch
import com.pico.spatial.ui.design.Text

/** Large, gaze-and-pinch friendly button used on both sanctuary panels. */
@Composable
fun SanctuaryButton(label: String, selected: Boolean = false, onClick: () -> Unit) {
    val shape = RoundedCornerShape(14.dp)
    Row(
        modifier = Modifier
            .background(if (selected) Color(0xCC3F7F8C) else Color(0x99202A55), shape)
            .border(1.dp, Color(0x66AAB6FF), shape)
            .clickable(onClick = onClick)
            .padding(horizontal = 18.dp, vertical = 10.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Text(text = label, fontSize = 16.sp, fontWeight = FontWeight.SemiBold, color = Color.White)
    }
}

/** Label + PICO Spatial UI [Switch] row. */
@Composable
fun SanctuaryToggleRow(label: String, checked: Boolean, onChange: (Boolean) -> Unit) {
    Row(
        modifier = Modifier.fillMaxWidth().padding(vertical = 6.dp),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Text(text = label, fontSize = 16.sp, color = Color(0xFFE6EAFF))
        Switch(checked = checked, onCheckedChange = onChange)
    }
}
