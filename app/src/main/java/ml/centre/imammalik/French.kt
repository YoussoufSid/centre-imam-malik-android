package ml.centre.imammalik

import androidx.compose.material3.LocalTextStyle
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.TextLayoutResult
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.TextUnit

/** Interface language, saved on the phone. Arabic is the default; French switches texts and the layout direction. */
object Lang {
    var fr by mutableStateOf(false)
    fun load(context: android.content.Context) {
        fr = context.getSharedPreferences("ui", android.content.Context.MODE_PRIVATE).getBoolean("french", false)
    }
    fun toggle(context: android.content.Context) {
        fr = !fr
        context.getSharedPreferences("ui", android.content.Context.MODE_PRIVATE).edit().putBoolean("french", fr).apply()
    }
}

private val ARABIC = Regex("[\\u0600-\\u06FF]")
private const val LETTER = "[\\u0621-\\u065F\\u0670\\u0671]"   // a phrase must not touch another Arabic letter
private fun norm(s: String) = s.replace(Regex("\\s+"), " ").trim()
private val phraseMap: Map<String, String> by lazy { (FR_PHRASES + FR_APP_PHRASES).associate { norm(it.first) to it.second } }
private val phraseRegex: Regex by lazy {
    val keys = phraseMap.keys.sortedByDescending { it.length }
    Regex("(?<!$LETTER)(?:" + keys.joinToString("|") { Regex.escape(it).replace(" ", "\\E\\s+\\Q") } + ")(?!$LETTER)")
}
private val cache = HashMap<String, String>()

/** Arabic text -> French: the whole sentence if known, else its known phrases (longest first); other text is untouched. */
fun translateFr(text: String): String {
    if (!ARABIC.containsMatchIn(text)) return text
    cache[text]?.let { return it }
    val lead = text.takeWhile { it.isWhitespace() }; val trail = text.takeLastWhile { it.isWhitespace() }
    val key = norm(text)
    var out = phraseMap[key] ?: phraseRegex.replace(key) { phraseMap[norm(it.value)] ?: it.value }
    out = out.replace('،', ',').replace('؟', '?').replace('؛', ';').replace('٪', '%')
    return (lead + out + trail).also { if (cache.size < 4000) cache[text] = it }
}

/** Same as material3 Text, but shows French when the language is French (this file's Text wins over the star import). */
@Composable
fun Text(
    text: String, modifier: Modifier = Modifier, color: Color = Color.Unspecified, fontSize: TextUnit = TextUnit.Unspecified,
    fontStyle: FontStyle? = null, fontWeight: FontWeight? = null, fontFamily: FontFamily? = null, letterSpacing: TextUnit = TextUnit.Unspecified,
    textDecoration: TextDecoration? = null, textAlign: TextAlign? = null, lineHeight: TextUnit = TextUnit.Unspecified,
    overflow: TextOverflow = TextOverflow.Clip, softWrap: Boolean = true, maxLines: Int = Int.MAX_VALUE, minLines: Int = 1,
    onTextLayout: ((TextLayoutResult) -> Unit)? = null, style: TextStyle = LocalTextStyle.current
) {
    androidx.compose.material3.Text(if (Lang.fr) translateFr(text) else text, modifier, color, fontSize, fontStyle, fontWeight, fontFamily,
        letterSpacing, textDecoration, textAlign, lineHeight, overflow, softWrap, maxLines, minLines, onTextLayout, style)
}
