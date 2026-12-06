package ml.centre.imammalik

import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.AddCircleOutline
import androidx.compose.material3.*
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

/** One line of the side menu. */
data class DrawerItem(val title: String, val icon: ImageVector, val selected: Boolean, val onClick: () -> Unit)

/** Side menu: centre header, a prominent "register a student" button, then grouped entries (selected one highlighted). */
@Composable
fun AppDrawer(sections: List<Pair<String, List<DrawerItem>>>, showAdd: Boolean, onAdd: () -> Unit, run: (() -> Unit) -> Unit) {
    ModalDrawerSheet(drawerContainerColor = CardBg, modifier = Modifier.width(310.dp)) {
        Column(Modifier.verticalScroll(rememberScrollState()).padding(bottom = 16.dp)) {
            Row(Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 18.dp), verticalAlignment = Alignment.CenterVertically) {
                Image(painterResource(R.drawable.centre_logo), null, Modifier.size(60.dp).clip(androidx.compose.foundation.shape.CircleShape))
                Spacer(Modifier.width(12.dp))
                Column(Modifier.weight(1f)) {
                    Text(Centre.name, fontWeight = FontWeight.Bold, color = Green, fontSize = 17.sp, lineHeight = 24.sp)
                    Text(Centre.address.ifBlank { "داودابوغو، باماكو" }, color = SubText, fontSize = 13.sp)
                }
            }
            if (showAdd) Button(onClick = onAdd, modifier = Modifier.fillMaxWidth().padding(horizontal = 14.dp).height(54.dp),
                shape = RoundedCornerShape(16.dp), colors = ButtonDefaults.buttonColors(containerColor = Green),
                elevation = ButtonDefaults.buttonElevation(6.dp)) {
                Icon(Icons.Default.AddCircleOutline, null); Spacer(Modifier.width(8.dp))
                Text("تسجيل طالب جديد", fontWeight = FontWeight.Bold, fontSize = 16.sp)
            }
            sections.filter { it.second.isNotEmpty() }.forEach { (head, items) ->
                Text(head, color = SubText, fontSize = 13.sp, fontWeight = FontWeight.Bold, modifier = Modifier.padding(start = 20.dp, end = 20.dp, top = 18.dp, bottom = 6.dp))
                items.forEach { it ->
                    val bg = if (it.selected) Green.copy(alpha = .14f) else Color.Transparent
                    Row(Modifier.fillMaxWidth().padding(horizontal = 8.dp, vertical = 2.dp).clip(RoundedCornerShape(14.dp)).background(bg)
                        .clickable { run(it.onClick) }.padding(horizontal = 14.dp, vertical = 13.dp), verticalAlignment = Alignment.CenterVertically) {
                        Icon(it.icon, null, tint = if (it.selected) Green else SubText, modifier = Modifier.size(24.dp))
                        Spacer(Modifier.width(16.dp))
                        Text(it.title, fontSize = 16.sp, fontWeight = if (it.selected) FontWeight.Bold else FontWeight.Medium,
                            color = if (it.selected) Green else MaterialTheme.colorScheme.onSurface)
                    }
                }
            }
        }
    }
}
