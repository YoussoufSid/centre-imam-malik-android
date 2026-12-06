package ml.centre.imammalik

import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp

/** Chips to filter students by attendance type ("" = all). Counts are shown when [students] is given. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun BoardingChips(selected: String, students: List<Student> = emptyList(), onSelect: (String) -> Unit) {
    Row(Modifier.horizontalScroll(rememberScrollState()).padding(vertical = 2.dp), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
        FilterChip(selected == "", { onSelect("") }, { Text("كل أنواع الدوام") })
        Boarding.all.forEach { b ->
            val n = students.count { it.boarding == b }
            FilterChip(selected == b, { onSelect(if (selected == b) "" else b) }, { Text(if (students.isEmpty()) b else "$b ($n)") })
        }
    }
}
