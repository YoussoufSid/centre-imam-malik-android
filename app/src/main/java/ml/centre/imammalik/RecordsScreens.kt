package ml.centre.imammalik

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.ui.draw.clip
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.horizontalScroll
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.window.Dialog

// ================= Attendance =================

private fun statusColor(st: String) = when (st) {
    AttendanceStatus.PRESENT -> Color(0xFF2E9E6A)
    AttendanceStatus.LATE -> Color(0xFFE0A100)
    AttendanceStatus.ABSENT -> Color(0xFFD64545)
    else -> Color(0xFF6B7FA8)
}

/** Daily attendance: compact header, colour-coded counts (the last one filters the not-yet-recorded), one row per student. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun AttendanceScreen(state: AppState) {
    var group by rememberSaveable { mutableStateOf("") }
    var boarding by rememberSaveable { mutableStateOf("") }
    var query by rememberSaveable { mutableStateOf("") }
    var onlyPending by rememberSaveable { mutableStateOf(false) }
    val allActive = state.students.filter { it.status == "نشط" }
    val groups = allActive.map { it.group }.filter { it.isNotBlank() }.distinct().sorted()
    val byStudent = state.dayAttendance.associateBy { it.studentId }
    val scoped = allActive.filter { (group == "" || it.group == group) && (boarding == "" || it.boarding == boarding) &&
        (query.isBlank() || it.name.contains(query.trim(), true) || it.nameFr.contains(query.trim(), true)) }
    val active = if (onlyPending) scoped.filter { it.id !in byStudent } else scoped
    val isToday = state.attendanceDate == today()
    val pending = scoped.count { it.id !in byStudent }
    Column(Modifier.fillMaxSize().padding(horizontal = 10.dp)) {
        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
            IconButton(onClick = { state.changeAttendanceDate(-1) }) { Icon(Icons.Default.ChevronRight, "اليوم السابق") }
            Column(Modifier.weight(1f), horizontalAlignment = Alignment.CenterHorizontally) {
                Text(if (isToday) "حضور اليوم" else "حضور يوم سابق", fontSize = 17.sp, fontWeight = FontWeight.Bold)
                Text(ltr(state.attendanceDate), color = SubText, fontSize = 13.sp)
            }
            IconButton(onClick = { state.changeAttendanceDate(1) }, enabled = !isToday) { Icon(Icons.Default.ChevronLeft, "اليوم التالي") }
        }
        // counts: coloured, always visible; the grey one filters the students still to record
        Row(Modifier.fillMaxWidth().padding(bottom = 6.dp), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            AttendanceStatus.all.forEach { st ->
                val n = scoped.count { byStudent[it.id]?.status == st }
                Column(Modifier.weight(1f).clip(RoundedCornerShape(12.dp)).background(statusColor(st).copy(alpha = .15f)).padding(vertical = 6.dp),
                    horizontalAlignment = Alignment.CenterHorizontally) {
                    Text("$n", fontWeight = FontWeight.Bold, fontSize = 18.sp, color = statusColor(st))
                    Text(st, fontSize = 11.sp, color = statusColor(st))
                }
            }
            Column(Modifier.weight(1f).clip(RoundedCornerShape(12.dp))
                .background(if (onlyPending) Color(0xFF455A64) else Color.Gray.copy(alpha = .15f)).clickable { onlyPending = !onlyPending }
                .padding(vertical = 6.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                Text("$pending", fontWeight = FontWeight.Bold, fontSize = 18.sp, color = if (onlyPending) Color.White else Color.DarkGray)
                Text("لم يُسجَّل", fontSize = 11.sp, color = if (onlyPending) Color.White else Color.DarkGray)
            }
        }
        OutlinedTextField(query, { query = it }, Modifier.fillMaxWidth(), placeholder = { Text("بحث بالاسم") }, singleLine = true,
            leadingIcon = { Icon(Icons.Default.Search, null) })
        if (groups.isNotEmpty()) Row(Modifier.horizontalScroll(rememberScrollState()).padding(top = 4.dp), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            FilterChip(group == "", { group = "" }, { Text("كل الحلقات") })
            groups.forEach { g -> FilterChip(group == g, { group = if (group == g) "" else g }, { Text(g, maxLines = 1) }) }
        }
        if (allActive.any { it.boarding.isNotBlank() }) BoardingChips(boarding, allActive) { boarding = it }
        if (pending > 0) TextButton(onClick = { state.markAllPresent(scoped) }, modifier = Modifier.align(Alignment.CenterHorizontally)) {
            Icon(Icons.Default.DoneAll, null); Spacer(Modifier.width(6.dp)); Text("تسجيل حضور الباقين ($pending)")
        }
        if (active.isEmpty()) Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
            Text(if (allActive.isEmpty()) "لا يوجد طلاب نشطون" else if (onlyPending && scoped.isNotEmpty()) "تم تسجيل الجميع ✅" else "لا توجد نتائج", color = Color.Gray)
        } else LazyColumn(contentPadding = PaddingValues(vertical = 6.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
            items(active, key = { it.id }) { s ->
                val current = byStudent[s.id]?.status
                Card(Modifier.fillMaxWidth(), colors = CardDefaults.cardColors(containerColor = CardBg)) {
                    Column(Modifier.padding(horizontal = 10.dp, vertical = 8.dp)) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            StudentAvatar(s, 32.dp); Spacer(Modifier.width(8.dp))
                            Text(s.name, Modifier.weight(1f), fontWeight = FontWeight.Bold, fontSize = 15.sp, maxLines = 1,
                                overflow = androidx.compose.ui.text.style.TextOverflow.Ellipsis)
                            Text(listOf(s.group.substringBefore(" –"), s.boarding).filter { it.isNotBlank() }.joinToString(" • "), color = Color.Gray, fontSize = 11.sp,
                                maxLines = 1, overflow = androidx.compose.ui.text.style.TextOverflow.Ellipsis, modifier = Modifier.widthIn(max = 120.dp))
                        }
                        Row(Modifier.fillMaxWidth().padding(top = 6.dp), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                            AttendanceStatus.all.forEach { st ->
                                val on = current == st
                                Box(Modifier.weight(1f).height(38.dp).clip(RoundedCornerShape(10.dp))
                                    .background(if (on) statusColor(st) else statusColor(st).copy(alpha = .1f))
                                    .clickable { state.setAttendance(s, st) }, contentAlignment = Alignment.Center) {
                                    Text(st, fontSize = 13.sp, fontWeight = if (on) FontWeight.Bold else FontWeight.Normal,
                                        color = if (on) Color.White else statusColor(st))
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}

// ================= Quran memorization =================

@Composable
fun LogCard(log: QuranLog, showStudent: Boolean, onDelete: (() -> Unit)? = null, onClick: (() -> Unit)? = null) {
    val gradeColor = when (log.grade) {
        "ممتاز", "جيد جدًا" -> Green
        "يحتاج إعادة" -> Color(0xFFC53030)
        else -> Color(0xFFB7791F)
    }
    Card(
        Modifier.fillMaxWidth().then(if (onClick != null) Modifier.clickable(onClick = onClick) else Modifier),
        colors = CardDefaults.cardColors(containerColor = CardBg)
    ) {
        Row(Modifier.padding(12.dp), verticalAlignment = Alignment.CenterVertically) {
            Icon(if (log.type == LogTypes.NEW) Icons.Default.MenuBook else Icons.Default.Replay, null,
                tint = if (log.type == LogTypes.NEW) Green else Gold)
            Spacer(Modifier.width(10.dp))
            Column(Modifier.weight(1f)) {
                if (showStudent) Text(log.studentName, fontWeight = FontWeight.Bold)
                Text("${log.type} • سورة ${log.surah} ${log.range}".trim(), fontWeight = if (showStudent) FontWeight.Normal else FontWeight.Bold)
                Text(listOf(ltr(log.date), log.teacherName).filter { it.isNotBlank() }.joinToString(" • "), fontSize = 12.sp, color = Color.Gray)
                if (log.notes.isNotBlank()) Text(log.notes, fontSize = 13.sp, color = SubText)
            }
            if (log.grade.isNotBlank()) Text(log.grade, color = gradeColor, fontWeight = FontWeight.Bold, fontSize = 13.sp)
            if (onDelete != null) IconButton(onClick = onDelete) { Icon(Icons.Default.Delete, "حذف", tint = Color.Gray) }
        }
    }
}

@Composable
fun LogDialog(state: AppState, initialStudent: Student?, close: () -> Unit) {
    var student by remember { mutableStateOf(initialStudent) }
    var type by remember { mutableStateOf(LogTypes.NEW) }
    var surah by remember { mutableStateOf("") }
    var from by remember { mutableStateOf("") }
    var to by remember { mutableStateOf("") }
    var grade by remember { mutableStateOf(Grades.first()) }
    var notes by remember { mutableStateOf("") }
    var date by remember { mutableStateOf(today()) }
    var pickStudent by remember { mutableStateOf(false) }
    var pickSurah by remember { mutableStateOf(false) }
    val maxAyah = Surahs.firstOrNull { it.first == surah }?.second

    AlertDialog(
        onDismissRequest = close,
        title = { Text("تسجيل تسميع") },
        text = {
            Column(Modifier.verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                OutlinedButton(onClick = { if (initialStudent == null) pickStudent = true }, modifier = Modifier.fillMaxWidth()) {
                    Icon(Icons.Default.Person, null); Spacer(Modifier.width(6.dp))
                    Text(student?.name ?: "اختر الطالب")
                }
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    LogTypes.all.forEach { t -> FilterChip(type == t, { type = t }, { Text(t) }) }
                }
                OutlinedButton(onClick = { pickSurah = true }, modifier = Modifier.fillMaxWidth()) {
                    Icon(Icons.Default.MenuBook, null); Spacer(Modifier.width(6.dp))
                    Text(if (surah.isBlank()) "اختر السورة" else "سورة $surah")
                }
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    NumberField(from, { from = it }, "من آية", Modifier.weight(1f))
                    NumberField(to, { to = it }, "إلى آية", Modifier.weight(1f))
                }
                if (maxAyah != null) Text("عدد آيات السورة: $maxAyah", fontSize = 12.sp, color = Color.Gray)
                Text("التقدير", fontWeight = FontWeight.Bold)
                Column {
                    Grades.chunked(3).forEach { row ->
                        Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                            row.forEach { g -> FilterChip(grade == g, { grade = g }, { Text(g, fontSize = 13.sp) }) }
                        }
                    }
                }
                DateField(date, { date = it }, "التاريخ")
                OutlinedTextField(notes, { notes = it }, label = { Text("ملاحظات المعلم") }, modifier = Modifier.fillMaxWidth(), minLines = 2)
            }
        },
        confirmButton = {
            Button(onClick = {
                val s = student
                state.saveLog(QuranLog(
                    studentId = s?.id ?: "", studentName = s?.name ?: "", date = date.trim().ifBlank { today() },
                    type = type, surah = surah, fromAyah = from.toIntOrNull() ?: 0, toAyah = to.toIntOrNull() ?: 0,
                    grade = grade, notes = notes
                ), close)
            }) { Text("حفظ") }
        },
        dismissButton = { TextButton(onClick = close) { Text("إلغاء") } }
    )
    if (pickStudent) PickerDialog("اختر الطالب", state.students.filter { it.status == "نشط" }.map { it.name to it }, { pickStudent = false }) {
        student = it; pickStudent = false
    }
    if (pickSurah) PickerDialog("اختر السورة", Surahs.mapIndexed { i, s -> "${i + 1}. ${s.first}" to s.first }, { pickSurah = false }) {
        surah = it; pickSurah = false
    }
}

@Composable
fun <T> PickerDialog(title: String, options: List<Pair<String, T>>, dismiss: () -> Unit, pick: (T) -> Unit) {
    var q by remember { mutableStateOf("") }
    Dialog(onDismissRequest = dismiss) {
        Card(Modifier.fillMaxWidth().heightIn(max = 520.dp), colors = CardDefaults.cardColors(containerColor = CardBg)) {
            Column(Modifier.padding(16.dp)) {
                Text(title, fontSize = 18.sp, fontWeight = FontWeight.Bold)
                OutlinedTextField(q, { q = it }, Modifier.fillMaxWidth().padding(vertical = 8.dp),
                    placeholder = { Text("بحث") }, singleLine = true, leadingIcon = { Icon(Icons.Default.Search, null) })
                val shown = options.filter { q.isBlank() || it.first.contains(q.trim()) }
                if (shown.isEmpty()) Text("لا توجد نتائج", color = Color.Gray, modifier = Modifier.padding(12.dp))
                LazyColumn(Modifier.weight(1f, fill = false)) {
                    items(shown.size) { i ->
                        Text(shown[i].first, Modifier.fillMaxWidth().clickable { pick(shown[i].second) }.padding(vertical = 12.dp, horizontal = 8.dp))
                        HorizontalDivider()
                    }
                }
                TextButton(onClick = dismiss, modifier = Modifier.align(Alignment.End)) { Text("إغلاق") }
            }
        }
    }
}

// ================= Users / accounts (admin) =================

@Composable
fun UsersScreen(state: AppState) {
    var editing by remember { mutableStateOf<AppUser?>(null) }
    Column(Modifier.fillMaxSize().padding(horizontal = 12.dp)) {
        Text("حسابات المستخدمين", fontSize = 20.sp, fontWeight = FontWeight.Bold, modifier = Modifier.padding(vertical = 10.dp))
        Text("حدد صفة كل حساب، واربط حسابات أولياء الأمور والطلاب بملفات الطلاب ليتمكنوا من متابعة الحفظ والحضور.",
            fontSize = 13.sp, color = SubText)
        LazyColumn(contentPadding = PaddingValues(vertical = 8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            items(state.users, key = { it.uid }) { u ->
                Card(Modifier.fillMaxWidth().clickable(enabled = u.role != Roles.ADMIN) { editing = u },
                    colors = CardDefaults.cardColors(containerColor = CardBg)) {
                    ListItem(
                        headlineContent = { Text(u.name.ifBlank { "بدون اسم" }, fontWeight = FontWeight.Bold) },
                        supportingContent = {
                            val linked = u.studentIds.mapNotNull { id -> state.students.firstOrNull { it.id == id }?.name }
                            Text(u.email + (if (linked.isNotEmpty()) "\nمرتبط بـ: ${linked.joinToString("، ")}" else "") +
                                (if (u.role == Roles.TEACHER && u.groups.isNotEmpty()) "\nالحلقات: ${u.groups.joinToString("، ")}" else ""))
                        },
                        leadingContent = { Icon(Icons.Default.AccountCircle, null, tint = Green) },
                        trailingContent = { Text(Roles.label(u.role), color = Gold, fontWeight = FontWeight.Bold) },
                        colors = ListItemDefaults.colors(containerColor = CardBg)
                    )
                }
            }
        }
    }
    editing?.let { u -> UserDialog(state, u) { editing = null } }
}

@Composable
private fun UserDialog(state: AppState, user: AppUser, close: () -> Unit) {
    var role by remember { mutableStateOf(user.role) }
    var linked by remember { mutableStateOf(user.studentIds.toSet()) }
    var groups by remember { mutableStateOf(user.groups.toSet()) }
    AlertDialog(
        onDismissRequest = close,
        title = { Text(user.name.ifBlank { user.email }) },
        text = {
            Column(Modifier.verticalScroll(rememberScrollState())) {
                Text("الصفة", fontWeight = FontWeight.Bold)
                Roles.all.filter { it != Roles.ADMIN }.forEach { r ->
                    Row(Modifier.fillMaxWidth().clickable { role = r }, verticalAlignment = Alignment.CenterVertically) {
                        RadioButton(selected = role == r, onClick = { role = r }); Text(Roles.label(r))
                    }
                }
                if (role == Roles.TEACHER) {
                    Spacer(Modifier.height(8.dp))
                    Text("الحلقات التي يدرّسها", fontWeight = FontWeight.Bold)
                    Text("إن لم تُحدَّد حلقة يرى المعلم جميع الطلاب.", fontSize = 12.sp, color = Color.Gray)
                    if (state.allGroups.isEmpty()) Text("لا توجد حلقات بعد (أضف اسم الحلقة في ملفات الطلاب)", color = Color.Gray, fontSize = 13.sp)
                    state.allGroups.forEach { g ->
                        Row(Modifier.fillMaxWidth().clickable { groups = if (g in groups) groups - g else groups + g },
                            verticalAlignment = Alignment.CenterVertically) {
                            Checkbox(checked = g in groups, onCheckedChange = { c -> groups = if (c) groups + g else groups - g })
                            Text(g)
                        }
                    }
                }
                if (role == Roles.PARENT || role == Roles.STUDENT) {
                    Spacer(Modifier.height(8.dp))
                    Text("ملفات الطلاب المرتبطة", fontWeight = FontWeight.Bold)
                    if (state.students.isEmpty()) Text("لا يوجد طلاب", color = Color.Gray)
                    state.students.forEach { s ->
                        Row(Modifier.fillMaxWidth().clickable { linked = if (s.id in linked) linked - s.id else linked + s.id },
                            verticalAlignment = Alignment.CenterVertically) {
                            Checkbox(checked = s.id in linked, onCheckedChange = { c -> linked = if (c) linked + s.id else linked - s.id })
                            Text(s.name)
                        }
                    }
                }
            }
        },
        confirmButton = {
            Button(onClick = {
                val ids = if (role == Roles.PARENT || role == Roles.STUDENT) linked.toList() else emptyList()
                state.updateUser(user, role, ids, if (role == Roles.TEACHER) groups.toList() else emptyList()); close()
            }) { Text("حفظ") }
        },
        dismissButton = { TextButton(onClick = close) { Text("إلغاء") } }
    )
}
