package ml.centre.imammalik

import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

/** Next mark when tapping a cell: empty -> took part ("p") -> absent ("a") -> empty. */
fun nextFollowMark(cur: String): String = when (cur) { "" -> "p"; "p" -> "a"; else -> "" }

/** Totals of a student's daily follow-up: item -> (days took part, days absent), from the day documents' marks. */
fun followTotals(days: List<Map<String, String>>): Map<String, Pair<Int, Int>> {
    val out = linkedMapOf<String, Pair<Int, Int>>()
    for (d in days) for ((item, m) in d) {
        val cur = out[item] ?: (0 to 0)
        when (m) { "p" -> out[item] = cur.first + 1 to cur.second; "a" -> out[item] = cur.first to cur.second + 1 }
    }
    return out
}

/** Daily follow-up: Quran (read from the recitation log), subjects and activities, per student according to the attendance type. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun FollowScreen(state: AppState) {
    var date by remember { mutableStateOf(today()) }
    var group by remember { mutableStateOf<String?>(null) }
    var boarding by remember { mutableStateOf<String?>(null) }
    var marks by remember { mutableStateOf(mapOf<String, Map<String, String>>()) }
    var quran by remember { mutableStateOf(setOf<String>()) }
    LaunchedEffect(date) {
        state.loadFollow(date) { marks = it }
        state.loadLogs(date, date) { l -> quran = l.map { it.studentId }.toSet() }
    }
    val columns = Centre.followSubjects + Centre.followActivities
    val groups = state.students.map { it.group }.filter { it.isNotBlank() }.distinct().sorted()
    val list = state.students.filter { it.status == "نشط" && (group == null || it.group == group) && (boarding == null || it.boarding == boarding) }
    Column(Modifier.fillMaxSize().padding(horizontal = 12.dp)) {
        DateField(date, { if (it.isNotBlank() && it <= today()) date = it }, "التاريخ", Modifier.fillMaxWidth().padding(top = 10.dp))
        if (groups.isNotEmpty()) Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            FilterChip(group == null, { group = null }, { Text("كل الحلقات") })
            groups.forEach { g -> FilterChip(group == g, { group = if (group == g) null else g }, { Text(g) }) }
        }
        Row(Modifier.horizontalScroll(rememberScrollState()).padding(vertical = 6.dp), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            Boarding.all.forEach { b -> FilterChip(boarding == b, { boarding = if (boarding == b) null else b }, { Text(b) }) }
        }
        Text("اضغط على المادة: ✓ شارك ← ✗ غاب ← فارغ. الحفظ يُقرأ من «الحفظ».", fontSize = 12.sp, color = SubText)
        LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(vertical = 8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            if (list.isEmpty()) item { Text("لا يوجد طلاب", color = Color.Gray) }
            items(list, key = { it.id }) { s ->
                Card(Modifier.fillMaxWidth(), colors = CardDefaults.cardColors(containerColor = CardBg)) {
                    Column(Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Text(s.name, fontWeight = FontWeight.Bold, modifier = Modifier.weight(1f))
                            fun setAll(mark: String) {
                                marks = marks + (s.id to columns.associateWith { mark })
                                columns.forEach { state.saveFollowMark(s, date, it, mark) }
                            }
                            TextButton(onClick = { setAll("p") }) { Text("✓ الكل") }
                            TextButton(onClick = { setAll("") }) { Text("🧹") }
                        }
                        Text(listOf(s.group, s.boarding).filter { it.isNotBlank() }.joinToString(" • ").ifBlank { "—" } +
                            "  |  الحفظ: " + (if (s.id in quran) "سُجّل ✓" else "لم يُسجَّل"), fontSize = 12.sp, color = SubText)
                        Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                            columns.forEach { item ->
                                val m = marks[s.id]?.get(item).orEmpty()
                                FilterChip(selected = m.isNotEmpty(), onClick = {
                                    val next = nextFollowMark(m)
                                    marks = marks + (s.id to ((marks[s.id] ?: emptyMap()) + (item to next)))
                                    state.saveFollowMark(s, date, item, next)
                                }, label = { Text(item + when (m) { "p" -> " ✓"; "a" -> " ✗"; else -> "" }) },
                                    colors = FilterChipDefaults.filterChipColors(
                                        selectedContainerColor = if (m == "a") Color(0xFFF8D7D7) else Color(0xFFD7F0E1)))
                            }
                        }
                    }
                }
            }
        }
    }
}
