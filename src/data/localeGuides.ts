import type { GuideSection } from './guides';
import type { PilotLocale } from '../lib/languages';

export interface LocaleGuideCopy {
  title: string;
  meta: string;
  h1: string;
  summary: string;
  readTime: string;
  updatedLabel: string;
  updated: string;
  ctaLabel: string;
  ctaToolPath: string;
  allGuidesLabel: string;
  sections: GuideSection[];
}

export interface LocaleGuide {
  locale: PilotLocale;
  slug: string;
  /** Absolute site path of the page (with locale prefix). */
  path: string;
  published: string;
  copy: LocaleGuideCopy;
}

/**
 * Standalone native-language pilot guides.
 * Encoding behaviour described here was checked against src/lib/subtitle/encoding.ts on 2026-12-22:
 * BOM sniff (UTF-8 / UTF-16LE / UTF-16BE) → UTF-16 without BOM → strict UTF-8 → legacy CJK
 * (GB18030, Big5, Shift_JIS, scored by common characters) → Windows-1252 lossy fallback with a warning.
 * Output is always UTF-8 without BOM. EUC-JP is not in the legacy list; double-encoded text is not undone.
 */
export const LOCALE_GUIDES: LocaleGuide[] = [
  {
    locale: 'ja',
    slug: 'srt-mojibake-shift-jis-utf-8',
    path: '/ja/guides/srt-mojibake-shift-jis-utf-8/',
    published: '2026-12-22',
    copy: {
      title: 'SRT 字幕の文字化けを直す：Shift_JIS を UTF-8 に変換 | Subrick',
      meta: 'Premiere Pro や YouTube で SRT 字幕が文字化けする原因は、Shift_JIS などの旧エンコーディングのまま保存されていることです。Subrick で Shift_JIS を自動判別して UTF-8 に変換し、書式エラーもまとめて確認する手順を実例付きで解説します。',
      h1: 'SRT 字幕の文字化けを直す：Shift_JIS を UTF-8 にする手順',
      summary: 'Premiere Pro や DaVinci Resolve、YouTube に SRT を読み込むと「縺薙ｓ縺ｫ縺｡縺ｯ」のような文字化けや記号の羅列になることがあります。原因はほぼエンコーディングです。Subrick の文字コード処理と書式チェックを使って、ブラウザ内で UTF-8 の SRT に直す手順をまとめました。',
      readTime: '約6分',
      updatedLabel: '更新日：',
      updated: '2026年12月22日',
      ctaLabel: 'Subtitle Preflight を開く（英語）',
      ctaToolPath: '/subtitle-preflight/',
      allGuidesLabel: '英語の字幕ガイドを見る',
      sections: [
        {
          h: 'SRT で日本語が文字化けする仕組み',
          p: [
            '.srt は単なるテキストファイルで、中身の文字コードの情報を自分では持ちません。Windows 向けの編集ソフトや古い字幕作成ツールは、日本語を <code>Shift_JIS</code> で保存することがあります。一方で Premiere Pro や YouTube、最近のテキストエディタは <code>UTF-8</code> を前提に読み込みます。この食い違いが起きると、正しい文字ではなく「縺薙ｓ縺ｫ縺｡縺ｯ」や記号の羅列として表示されます。',
            '逆に、UTF-8 で保存された SRT を古いソフトが Shift_JIS として読み込む場合も、同じように文字化けします。見た目は似ていますが、対処法は「ファイルを UTF-8 として書き出す」か「読み込む側の文字コードを UTF-8 に設定する」のどちらかです。<a href="/subtitle-preflight/">Subtitle Preflight（英語表記のツールページ）</a> に読み込めば、読み取った文字を確認しながら UTF-8（BOM なし）の SRT として書き出せます。',
          ],
        },
        {
          h: '修正前と修正後の SRT',
          codeLabel: '修正前（UTF-8 の SRT を Shift_JIS として読み込んだときによく出る文字化け）',
          code: `1
00:00:01,000 --> 00:00:04,000
縺薙ｓ縺ｫ縺｡縺ｯ縲∽ｸ也阜�ｼ�
莉頑律縺ｯ蟄怜ｹ輔�ｮ繝�繧ｹ繝医〒縺吶��

2
00:00:04,200 --> 00:00:07,000
ずっと正しい字幕を表示します。`,
        },
        {
          h: 'UTF-8 に修正した SRT',
          codeLabel: '修正後（UTF-8・BOM なし。Premiere Pro や YouTube で正しく表示される）',
          code: `1
00:00:01,000 --> 00:00:04,000
こんにちは、世界！
今日は字幕のテストです。

2
00:00:04,200 --> 00:00:07,000
ずっと正しい字幕を表示します。`,
        },
        {
          h: '文字化けの症状・原因・対処（一覧）',
          table: {
            headers: ['症状', '主な原因', '対処'],
            rows: [
              ['Premiere Pro やエディタで「縺薙ｓ縺ｫ縺｡縺ｯ」のように化ける', 'UTF-8 の SRT を、ソフトが Shift_JIS として読み込んでいる', 'ソフトの読み込み設定を UTF-8 に変更するか、Subrick で UTF-8（BOM なし）として書き出し直してから読み込む。'],
              ['YouTube や VLC で「」のような置換文字や記号の羅列になる', 'Shift_JIS の SRT のバイト列が UTF-8 として読まれている', 'Subrick に .srt を渡す。Shift_JIS は自動判別され、UTF-8（BOM なし）の SRT に書き出される。'],
              ['すでに「ãƒ†ã‚¹ãƒˆ」や「Ã©」のような二重エンコードの文字列になっている', 'UTF-8 を別の文字コードで読み、その結果をさらに UTF-8 で保存している', 'Subrick の自動判別では元に戻せない。元のソースから再書き出しするか、テキストエディタで文字列を修復する。'],
              ['EUC-JP で保存された .srt が「泣塑胳」のような別の漢字になる', 'Subrick の旧文字コード自動判別は GB18030・Big5・Shift_JIS の3種類で、EUC-JP は対象外', '読み込む前にテキストエディタで UTF-8（または Shift_JIS）に変換しておく。取り込み後に必ずプレビューの文字を確認する。'],
              ['UTF-8 にしたのに YouTube Studio や Premiere が読み込まない', '先頭に BOM が付いている、または時間コードや連番の書式が崩れている', 'Subtitle Preflight が BOM を除き、句点の時間コードや「時」の省略を補正し、連番の振り直しや重なりの修正までまとめて行う。'],
            ],
          },
        },
        {
          h: 'Subrick の文字コード処理（実際の動作）',
          p: ['Subrick はファイルのバイト列を次の順番で調べて文字に変換します。推測で読まず、読めなかった場合は警告を出す設計です。'],
          list: [
            '先頭の BOM（バイト順マーク）を見て、UTF-8・UTF-16 LE・UTF-16 BE を判別します。BOM のない UTF-16 も自動で見分けます。',
            '厳密な UTF-8 として読めるかを確認します。',
            'UTF-8 として読めない場合は、GB18030・Big5・Shift_JIS の3種類を試し、日本語・中国語として自然な文字が最も多いものを採用します。Shift_JIS の日本語 SRT はこの経路で自動的に UTF-8 へ変換されます。',
            'いずれにも当てはまらない場合は Windows-1252 として読み込み、「文字が正しく表示されない可能性があります」という警告を表示します。',
            '書き出すファイルは常に UTF-8（BOM なし）です。元ファイルは変更されず、処理はすべてブラウザ内で完結します。',
          ],
          pAfter: [
            '注意：EUC-JP は上記の自動判別の対象外です。また、すでに文字化けした文字列がテキストとして保存されている二重エンコードは自動で元に戻せないので、元のファイルから作り直してください。',
          ],
        },
        {
          h: '手順：Subrick で SRT を UTF-8 に整える',
          list: [
            'まず <a href="/subtitle-preflight/">Subtitle Preflight（英語表記のツールページ）</a> に .srt をドロップします。BOM の除去、句点や「時」が省略されたタイムコードの補正、詰まった字幕の分割、連番の振り直し、空字幕と表示されないタグの削除、重なりの 1 ミリ秒間隔への調整、逆転した時間の修復を一度に行い、変更点を一覧で表示します。',
            'タグや余分な空白だけを整理したい場合は <a href="/subtitle-cleaner/">Subtitle Cleaner（英語表記のツールページ）</a> を使います。SRT プレーヤーが表示しないタグを削除し（&lt;i&gt;・&lt;b&gt;・&lt;u&gt; は保持）、空の字幕を削除して連番を振り直します。重複字幕の結合は既定でオフなので、タイミングは変わりません。',
            '書き出したファイルは UTF-8（BOM なし）です。Premiere Pro、DaVinci Resolve、YouTube Studio にそのまま読み込めます。',
            '読み込み後に再び文字化けする場合は、ソフト側の文字コード設定（取り込み・書き出しともに UTF-8）を確認してください。編集中のソフトが Shift_JIS で保存し直していることもあります。',
          ],
        },
      ],
    },
  },
  {
    locale: 'es',
    slug: 'subtitulos-srt-acentos-error-youtube',
    path: '/es/guides/subtitulos-srt-acentos-error-youtube/',
    published: '2026-12-22',
    copy: {
      title: 'Error al subir subtítulos SRT a YouTube por acentos | Subrick',
      meta: '¿YouTube no acepta tu SRT o muestra «no válido»? Revisa acentos rotos (Ã¡, Ã©, Ã±), archivos Windows-1252 y errores de formato como milisegundos con punto o bloques sin línea en blanco. Cómo convertirlo a UTF-8 y comprobarlo antes de subir.',
      h1: 'Subtítulos SRT con acentos rotos o error al subir a YouTube: cómo arreglarlo',
      summary: 'Cuando YouTube rechaza un .srt o los acentos aparecen como «Ã¡», «Ã©» o «Â¿», casi siempre hay dos causas: un archivo guardado en Windows-1252/ISO-8859-1 en lugar de UTF-8, o un formato que no cumple las reglas de SubRip. Aquí tienes ejemplos reales, una tabla de síntomas y el flujo para corregirlo en tu navegador.',
      readTime: '6 min de lectura',
      updatedLabel: 'Actualizado:',
      updated: '22 de diciembre de 2026',
      ctaLabel: 'Abrir Subtitle Preflight (EN)',
      ctaToolPath: '/subtitle-preflight/',
      allGuidesLabel: 'Ver guías en inglés',
      sections: [
        {
          h: 'Por qué los acentos se rompen en un SRT',
          p: [
            'Un archivo .srt es texto plano y no guarda dentro qué codificación usa. Muchos programas de edición y herramientas antiguas de Windows guardan los subtítulos en <code>Windows-1252</code> o <code>ISO-8859-1</code>, donde á, é, í, ó, ú, ñ, ¿ y ¡ ocupan un solo byte. Cuando YouTube, un reproductor o un editor leen ese archivo como si fuera <code>UTF-8</code>, los acentos se convierten en secuencias como <code>Ã¡</code>, <code>Ã©</code>, <code>Ã</code> o <code>Â¿</code>.',
            'El otro caso es el doble codificado: el archivo ya es UTF-8 válido, pero el texto se guardó dos veces con codificaciones distintas y contiene literalmente «Â¡Hola! Â¿CÃ³mo estÃ¡s?». Subrick puede convertir un archivo antiguo a UTF-8, pero no adivina ni deshace un texto que ya está doblemente codificado; para eso hay que volver a exportar desde el programa original o corregir el texto en un editor.',
            'Antes de subir conviene saber qué revisa YouTube: que el archivo sea UTF-8 sin BOM, que cada bloque tenga su número y una línea en blanco, que los milisegundos usen coma (<code>00:00:01,000</code>) y no punto, que la hora exista (<code>00:00:01,000</code> y no <code>00:01,000</code>) y que los tiempos no se solapen ni vayan al revés. El <a href="/subtitle-preflight/">Subtitle Preflight (página en inglés)</a> revisa todo eso en una sola pasada.',
          ],
        },
        {
          h: 'Antes y después: SRT con acentos rotos y formato incorrecto',
          codeLabel: 'Antes (SRT en Windows-1252 leído como UTF-8: á, é, í, ñ y ¿ se sustituyen por caracteres de reemplazo (�), y la segunda línea de tiempo usa punto)',
          code: `1
00:00:01,000 --> 00:00:04,000
�Hola! �C�mo est�s? Ma�ana ser� un d�a estupendo.

2
00:00:04.200 --> 00:00:06,000
Se�or, el ni�o tambi�n quiere ir.`,
        },
        {
          h: 'SRT corregido y listo para YouTube',
          codeLabel: 'Después (UTF-8 sin BOM, acentos correctos y milisegundos con coma)',
          code: `1
00:00:01,000 --> 00:00:04,000
¡Hola! ¿Cómo estás? Mañana será un día estupendo.

2
00:00:04,200 --> 00:00:06,000
Señor, el niño también quiere ir.`,
        },
        {
          h: 'El caso del doble codificado (Ã¡, Ã©, Ã±) que Subrick no puede deshacer',
          p: ['Si el archivo ya contiene textos como «Â¡Hola! Â¿CÃ³mo estÃ¡s?» o «MaÃ±ana», los bytes son UTF-8 válido: Subrick lo muestra tal cual y no intenta revertirlo. Para eso hay que volver a exportar el SRT desde el programa de edición o corregir el texto en un editor.'],
          codeLabel: 'Texto ya doblemente codificado — Subrick lo muestra sin cambios',
          code: `1
00:00:01,000 --> 00:00:04,000
Â¡Hola! Â¿CÃ³mo estÃ¡s? MaÃ±ana serÃ¡ un dÃ­a estupendo.`,
        },
        {
          h: 'Síntoma, causa y solución',
          table: {
            headers: ['Síntoma', 'Causa habitual', 'Solución'],
            rows: [
              ['Los acentos se ven como Ã¡, Ã©, Ã± o Â¿', 'El archivo está en Windows-1252 o ISO-8859-1 y el reproductor lo lee como UTF-8 (o al revés)', 'Pasa el .srt por Subrick: los archivos que no son UTF-8 válidos se leen como Windows-1252 (con aviso) y se escriben en UTF-8 sin BOM. También puedes abrirlo en un editor y guardarlo como UTF-8.'],
              ['Ya aparece «Â¡Hola! Â¿CÃ³mo estÃ¡s?» (doble codificación)', 'El texto se volvió a codificar sobre un archivo que ya se había leído mal', 'Subrick no revierte la doble codificación automáticamente. Vuelve a exportar el SRT desde el programa de edición o corrige el texto en un editor.'],
              ['YouTube dice que el archivo «no es válido» o «no se pudo procesar» aunque los acentos estén bien', 'Milisegundos con punto (00:00:04.200), falta de horas (00:01,000), números repetidos o saltados, falta de línea en blanco entre bloques', 'Subtitle Preflight corrige punto y horas, separa bloques pegados, renumera y elimina bloques vacíos; después descargas el SRT listo para subir.'],
              ['Tiempos solapados o un bloque que termina antes de empezar', 'Edición manual o exportación defectuosa', 'Subtitle Preflight recorta los solapamientos a 1 ms de separación y repara los tiempos invertidos.'],
              ['El archivo empieza con caracteres invisibles o es un .txt renombrado', 'BOM UTF-8 al principio o extensión cambiada', 'Subtitle Preflight elimina el BOM y comprueba que el texto tenga bloques SRT reales. Asegúrate de que la extensión sea .srt.'],
            ],
          },
        },
        {
          h: 'Cómo trata Subrick las codificaciones (comprobado)',
          p: ['Subrick revisa los bytes del archivo en este orden y no supone una codificación a ciegas: si no puede leerlo, avisa.'],
          list: [
            'Primero busca la marca BOM (UTF-8, UTF-16 LE, UTF-16 BE) y también reconoce UTF-16 sin BOM.',
            'Si no hay BOM, intenta leer el archivo como UTF-8 estricto.',
            'Si no es UTF-8 válido, prueba GB18030, Big5 y Shift_JIS (pensados para chino y japonés) y se queda con el que produce texto natural.',
            'Si ninguno encaja, lee el archivo como Windows-1252 y muestra un aviso de que algunos caracteres podrían no verse bien (en la interfaz en inglés: «Some characters may display incorrectly. Save the file as UTF-8 and try again.»).',
            'La salida siempre es UTF-8 sin BOM. Todo se procesa en tu navegador: el archivo no sale de tu dispositivo.',
          ],
          pAfter: [
            'En un SRT en español guardado en Windows-1252, á, é, í, ó, ú, ñ, ¿ y ¡ están en el rango que Windows-1252 comparte con Latin-1, así que el texto se recupera y se escribe en UTF-8. Revisa igualmente la vista previa: si algún símbolo raro (comillas tipográficas, € u otro signo fuera de ese rango) no aparece bien, vuelve a guardar el original como UTF-8 desde el editor.',
          ],
        },
        {
          h: 'Flujo paso a paso antes de subir a YouTube',
          list: [
            'Abre <a href="/subtitle-preflight/">Subtitle Preflight (página en inglés)</a> y arrastra tu .srt. Con los ajustes por defecto quita el BOM, corrige tiempos con punto o sin hora, separa bloques pegados, renumera, elimina bloques vacíos y etiquetas que SRT no muestra, recorta solapamientos a 1 ms y repara tiempos invertidos; cada cambio aparece contado.',
            'Si solo quieres limpiar etiquetas <code>&lt;font&gt;</code>, espacios sobrantes o bloques vacíos sin tocar el tiempo, usa <a href="/subtitle-cleaner/">Subtitle Cleaner (página en inglés)</a>: conserva &lt;i&gt;, &lt;b&gt; y &lt;u&gt;, elimina el resto de etiquetas y renumera. La opción de fusionar bloques duplicados está desactivada por defecto, así que el tiempo no cambia.',
            'Descarga el archivo (UTF-8 sin BOM) y súbelo en YouTube Studio → Subtítulos. Si ves «Â» o «Ã» otra vez, el archivo de partida estaba doblemente codificado: vuelve a exportarlo desde el editor o corrige el texto a mano.',
          ],
        },
      ],
    },
  },
  {
    locale: 'fr',
    slug: 'sous-titres-accents-casses-srt-utf-8',
    path: '/fr/guides/sous-titres-accents-casses-srt-utf-8/',
    published: '2026-12-22',
    copy: {
      title: 'Accents cassés dans un SRT (Ã©, Ã§, Å“) : convertir en UTF-8 | Subrick',
      meta: 'Vos sous-titres affichent «Ã©», «Ã§», «Å“uvre» ou «lâ€™école» dans le lecteur, Premiere ou YouTube ? Voici pourquoi les accents français cassent et comment remettre le fichier SRT en UTF-8 propre, avec exemples avant/après et contrôle avant import.',
      h1: 'Sous-titres SRT : accents cassés (Ã©, Ã§, Å“) — comment corriger l’encodage en UTF-8',
      summary: 'Quand un fichier .srt passe dans Premiere Pro, VLC ou YouTube, les accents français se transforment parfois en «Ã©», «Ã¨», «Ã§», «Å“» ou «â€™». La cause est presque toujours la même : Windows-1252, ISO-8859-1 ou un double encodage au lieu d’UTF-8. Voici comment identifier le problème et le corriger dans votre navigateur.',
      readTime: '6 min de lecture',
      updatedLabel: 'Mis à jour :',
      updated: '22 décembre 2026',
      ctaLabel: 'Ouvrir Subtitle Preflight (EN)',
      ctaToolPath: '/subtitle-preflight/',
      allGuidesLabel: 'Voir les guides en anglais',
      sections: [
        {
          h: 'Pourquoi les accents français cassent dans un fichier SRT',
          p: [
            'Un fichier .srt est du texte brut : il n’indique pas lui-même quel encodage a été utilisé. Beaucoup de logiciels de montage et d’outils anciens sous Windows enregistrent les sous-titres en <code>Windows-1252</code> ou <code>ISO-8859-1</code>, où é, è, ê, ç, à, œ et l’apostrophe typographique ’ tiennent sur un seul octet. Quand Premiere Pro, un lecteur ou YouTube lisent ce fichier en supposant de l’<code>UTF-8</code>, chaque octet est interprété comme le début d’un autre caractère : « é » devient « Ã© », « ç » devient « Ã§ », « œ » devient « Å“ » et « l’ » devient « lâ€™ ».',
            'Il existe aussi le cas du double encodage : le fichier est bien en UTF-8 valide, mais le texte a déjà été enregistré deux fois avec des encodages différents. Le texte contient alors littéralement « DÃ©jÃ  Ã©tÃ© » ou « lâ€™Ã©cole ». Subrick convertit un fichier dans un ancien encodage vers UTF-8, mais ne devine pas et ne défait pas un texte déjà doublement encodé : il faut le réexporter depuis le logiciel d’origine ou le corriger dans un éditeur.',
            'Le <a href="/subtitle-preflight/">Subtitle Preflight (page en anglais)</a> vérifie aussi ce qui bloque l’import dans Premiere ou YouTube : BOM en tête de fichier, millisecondes avec un point au lieu d’une virgule, heures manquantes, numéros répétés, blocs sans ligne vide, temps qui se chevauchent ou qui s’inversent.',
          ],
        },
        {
          h: 'Avant et après : un SRT Windows-1252 remis en UTF-8',
          codeLabel: 'Avant (SRT enregistré en Windows-1252 et lu comme UTF-8 : les accents deviennent des caractères de remplacement (�))',
          code: `1
00:00:01,000 --> 00:00:04,000
D�j� �t�, gar�on, �uvre, � No�l, l��cole.

2
00:00:04.200 --> 00:00:06,000
Le gar�on a chant� apr�s la r�p�tition.`,
        },
        {
          h: 'SRT corrigé en UTF-8 sans BOM',
          codeLabel: 'Après (UTF-8 sans BOM, accents et apostrophe corrects, millisecondes avec virgule)',
          code: `1
00:00:01,000 --> 00:00:04,000
Déjà été, garçon, œuvre, à Noël, l’école.

2
00:00:04,200 --> 00:00:06,000
Le garçon a chanté après la répétition.`,
        },
        {
          h: 'Le cas du double encodage (Ã©, Å“, â€™) que Subrick ne peut pas deviner',
          p: ['Si le fichier contient déjà des suites comme « DÃ©jÃ  Ã©tÃ© » ou « lâ€™Ã©cole », les octets sont un UTF-8 valide : Subrick les affiche tels quels et n’essaie pas de les recalculer. Il faut réexporter depuis le logiciel d’origine en UTF-8 ou corriger le texte dans un éditeur.'],
          codeLabel: 'Texte déjà doublement encodé — affiché tel quel par Subrick, à réexporter depuis la source',
          code: `1
00:00:01,000 --> 00:00:04,000
DÃ©jÃ  Ã©tÃ©, garÃ§on, Å“uvre, lâ€™Ã©cole.`,
        },
        {
          h: 'Symptôme, cause et solution',
          table: {
            headers: ['Symptôme', 'Cause probable', 'Solution'],
            rows: [
              ['Les accents affichent « Ã© », « Ã¨ », « Ã§ », « Å“ » ou « â€™ »', 'Fichier UTF-8 déjà doublement encodé (lu une première fois dans un autre encodage puis réenregistré)', 'Subrick ne défait pas le double encodage automatiquement. Réexportez le SRT depuis le logiciel de montage en UTF-8 ou corrigez le texte dans un éditeur.'],
              ['Les accents deviennent des caractères de remplacement (�) ou des symboles étranges', 'Fichier enregistré en Windows-1252 / ISO-8859-1 et lu comme UTF-8', 'Passez le .srt dans Subrick : un fichier non UTF-8 est lu en secours comme Windows-1252 (avec avertissement) puis écrit en UTF-8 sans BOM. Vérifiez l’aperçu pour le œ et l’apostrophe ’.'],
              ['Premiere Pro ou YouTube refuse le fichier', 'Millisecondes avec un point (00:00:04.200), heures absentes (00:01,000), numéros répétés, bloc sans ligne vide, BOM', 'Subtitle Preflight corrige la ponctuation des temps, sépare les blocs collés, renumérote et retire le BOM.'],
              ['Des sous-titres se chevauchent ou restent bloqués', 'Temps qui se chevauchent ou finissent avant de commencer', 'Subtitle Preflight réduit le chevauchement à 1 ms et répare les temps inversés.'],
              ['Des balises <font> ou des codes ASS restent visibles', 'Export ou sous-titres téléchargés avec des balises non prises en charge', 'Subtitle Cleaner (page en anglais) retire ces balises, garde i, b et u et renumérote les blocs.'],
            ],
          },
        },
        {
          h: 'Comment Subrick traite les encodages (vérifié)',
          p: ['Subrick examine les octets dans cet ordre et ne suppose pas un encodage au hasard : s’il n’arrive pas à lire, il prévient.'],
          list: [
            'Il repère d’abord le BOM (UTF-8, UTF-16 LE, UTF-16 BE) et reconnaît aussi l’UTF-16 sans BOM.',
            'Sans BOM, il tente une lecture UTF-8 stricte.',
            'Si ce n’est pas de l’UTF-8 valide, il essaie GB18030, Big5 et Shift_JIS (encodages chinois et japonais) et garde celui qui produit le texte le plus naturel.',
            'Si aucun ne convient, il lit le fichier comme Windows-1252 et affiche un avertissement indiquant que certains caractères peuvent mal s’afficher (dans l’interface en anglais : « Some characters may display incorrectly. Save the file as UTF-8 and try again. »).',
            'La sortie est toujours en UTF-8 sans BOM. Tout est traité dans votre navigateur : le fichier ne quitte pas votre appareil.',
          ],
          pAfter: [
            'Pour un SRT français enregistré en Windows-1252, é, è, ê, ç, à et les autres lettres accentuées du jeu Latin-1 sont récupérées telles quelles. Le œ (0x9C) et l’apostrophe typographique ’ (0x92) dépendent du décodage Windows-1252 du navigateur : vérifiez la prévisualisation, et si ces deux signes manquent, enregistrez la source en UTF-8 avant de la charger.',
          ],
        },
        {
          h: 'Pas à pas avant d’importer dans Premiere ou YouTube',
          list: [
            'Ouvrez <a href="/subtitle-preflight/">Subtitle Preflight (page en anglais)</a> et déposez votre .srt. Avec les réglages par défaut, l’outil retire le BOM, corrige les temps avec point ou sans heure, sépare les blocs collés, renumérote, supprime les blocs vides et les balises que SRT n’affiche pas, réduit les chevauchements à 1 ms et répare les temps inversés ; chaque changement est compté.',
            'Pour seulement nettoyer les balises <code>&lt;font&gt;</code>, les espaces en trop ou les blocs vides sans toucher aux temps, utilisez <a href="/subtitle-cleaner/">Subtitle Cleaner (page en anglais)</a> : il garde &lt;i&gt;, &lt;b&gt; et &lt;u&gt;, retire les autres balises et renumérote. La fusion des blocs en double est désactivée par défaut, donc les temps ne changent pas.',
            'Téléchargez le fichier (UTF-8 sans BOM) puis importez-le dans Premiere Pro, DaVinci Resolve ou YouTube Studio. Si les « Ã© » réapparaissent, le fichier de départ était doublement encodé : réexportez-le depuis le logiciel ou corrigez le texte à la main.',
          ],
        },
      ],
    },
  },
  {
    locale: 'de',
    slug: 'srt-umlaute-fehler-utf-8',
    path: '/de/guides/srt-umlaute-fehler-utf-8/',
    published: '2026-12-22',
    copy: {
      title: 'SRT-Umlaute falsch (Ã¤, Ã¶, Ã¼, ÃŸ): UTF-8 richtig speichern | Subrick',
      meta: 'VLC, Plex, Premiere Pro oder YouTube zeigen im SRT plötzlich „Ã¤“, „Ã¶“, „Ã¼“ oder „ÃŸ“ statt ä, ö, ü, ß? Meist liegt es an Windows-1252 statt UTF-8. So wandeln Sie die Datei sicher in UTF-8 um und prüfen Format und Umlaute vor dem Upload.',
      h1: 'SRT-Umlaute werden falsch angezeigt (Ã¤, Ã¶, Ã¼, ÃŸ): Datei auf UTF-8 umstellen',
      summary: 'Wenn VLC, Plex, Premiere Pro oder YouTube deutsche Umlaute und das ß als „Ã¼“, „ÃŸ“ oder „Ã–sterreich“ anzeigen, wurde die SRT-Datei nicht als UTF-8 gespeichert oder doppelt kodiert. Hier stehen die Ursachen, eine Symptom-Tabelle und der Weg zur sauberen UTF-8-Datei – direkt im Browser.',
      readTime: '6 Min. Lesezeit',
      updatedLabel: 'Aktualisiert:',
      updated: '22. Dezember 2026',
      ctaLabel: 'Subtitle Preflight öffnen (EN)',
      ctaToolPath: '/subtitle-preflight/',
      allGuidesLabel: 'Englische Anleitungen ansehen',
      sections: [
        {
          h: 'Warum Umlaute in SRT-Dateien kaputtgehen',
          p: [
            'Eine .srt-Datei ist reiner Text und speichert nicht mit, welche Zeichenkodierung verwendet wurde. Viele Schnittprogramme und ältere Windows-Werkzeuge schreiben Untertitel in <code>Windows-1252</code> oder <code>ISO-8859-1</code>; dort belegen ä, ö, ü, ß und € jeweils ein einzelnes Byte. Liest VLC, Plex, Premiere Pro oder YouTube die Datei als <code>UTF-8</code>, werden diese Bytes zu Folgen wie <code>Ã¤</code>, <code>Ã¶</code>, <code>Ã¼</code>, <code>ÃŸ</code> oder <code>Ã„</code>. Aus „Größe, Straße“ wird dann „GrÃ¶ÃŸe, StraÃŸe“.',
            'Ein zweiter Fall ist die doppelte Kodierung: Die Datei ist gültiges UTF-8, wurde aber schon einmal falsch gelesen und erneut als UTF-8 gespeichert. Der Text enthält dann tatsächlich „GrÃ¶ÃŸe“ oder „schÃ¶n“. Subrick kann eine Datei aus einem alten Zeichensatz nach UTF-8 umwandeln, aber eine bereits doppelt kodierte Zeichenfolge nicht automatisch zurückrechnen. Dafür müssen Sie das SRT neu exportieren oder den Text im Editor korrigieren.',
            'Vor dem Upload prüft der <a href="/subtitle-preflight/">Subtitle Preflight (englische Oberfläche)</a> außerdem die Formatfehler, wegen derer YouTube oder Premiere die Datei ablehnen: BOM am Dateianfang, Millisekunden mit Punkt (<code>00:00:04.200</code>) statt Komma, fehlende Stunden, doppelte oder springende Nummern, fehlende Leerzeilen, überlappende oder umgedrehte Zeiten.',
          ],
        },
        {
          h: 'Vorher und nachher: Windows-1252 wird zu sauberem UTF-8',
          codeLabel: 'Vorher (SRT in Windows-1252 gespeichert und als UTF-8 gelesen: Umlaute werden zu Ersatzzeichen (�))',
          code: `1
00:00:01,000 --> 00:00:04,000
Gr��e, Stra�e, �bung, �sterreich, sch�n, �pfel.

2
00:00:04.200 --> 00:00:06,000
Sch�n w�re es, wenn die Umlaute stimmen.`,
        },
        {
          h: 'Korrigierte SRT in UTF-8 ohne BOM',
          codeLabel: 'Nachher (UTF-8 ohne BOM, Umlaute und ß korrekt, Millisekunden mit Komma)',
          code: `1
00:00:01,000 --> 00:00:04,000
Größe, Straße, Übung, Österreich, schön, Äpfel.

2
00:00:04,200 --> 00:00:06,000
Schön wäre es, wenn die Umlaute stimmen.`,
        },
        {
          h: 'Der Fall doppelte Kodierung (Ã¤, Ã¶, Ã¼, ÃŸ) – was Subrick nicht zurückrechnet',
          p: ['Enthält die Datei schon Folgen wie „GrÃ¶ÃŸe“ oder „schÃ¶n“, handelt es sich um gültiges UTF-8: Subrick zeigt diesen Text unverändert an und rechnet ihn nicht automatisch zurück. Exportieren Sie das SRT erneut als UTF-8 aus dem Schnittprogramm oder korrigieren Sie den Text in einem Editor.'],
          codeLabel: 'Bereits doppelt kodierter Text – wird von Subrick unverändert angezeigt',
          code: `1
00:00:01,000 --> 00:00:04,000
GrÃ¶ÃŸe, StraÃŸe, Ãœbung, Ã–sterreich, schÃ¶n, Ã„pfel.`,
        },
        {
          h: 'Symptom, Ursache und Lösung',
          table: {
            headers: ['Symptom', 'Häufige Ursache', 'Lösung'],
            rows: [
              ['VLC, Plex, Premiere oder YouTube zeigt Ã¤, Ã¶, Ã¼, ÃŸ oder Ã„', 'Datei ist doppelt kodiert (UTF-8-Text, der schon einmal falsch gelesen wurde)', 'Subrick rechnet doppelte Kodierung nicht zurück. SRT im Schnittprogramm erneut als UTF-8 exportieren oder Text im Editor ersetzen.'],
              ['Umlaute erscheinen als Ersatzzeichen (�) oder völlig fremde Zeichen', 'Datei wurde in Windows-1252/ISO-8859-1 gespeichert und als UTF-8 gelesen', 'Datei in Subrick laden: Nicht-UTF-8-Dateien werden als Windows-1252 eingelesen (mit Warnung) und als UTF-8 ohne BOM geschrieben. Oder im Editor als UTF-8 speichern.'],
              ['Premiere Pro oder YouTube lehnt die SRT ab', 'Punkt statt Komma bei Millisekunden, fehlende Stunden, doppelte Nummern, fehlende Leerzeile, BOM', 'Subtitle Preflight korrigiert Zeitangaben, trennt zusammengeklebte Blöcke, nummeriert neu und entfernt das BOM.'],
              ['Untertitel überlappen oder verschwinden zu früh', 'Zeiten überlappen sich oder das Ende liegt vor dem Anfang', 'Subtitle Preflight kürzt Überlappungen auf 1 ms Abstand und repariert umgedrehte Zeiten.'],
              ['Sichtbare <font>-Tags oder ASS-Codes im Untertitel', 'Export mit nicht unterstützten Formatierungen', 'Subtitle Cleaner (englische Oberfläche) entfernt sie, behält i, b und u und nummeriert neu.'],
            ],
          },
        },
        {
          h: 'Wie Subrick Zeichenkodierungen behandelt (geprüft)',
          p: ['Subrick prüft die Bytes in dieser Reihenfolge und rät nicht blind: Wenn es nicht sicher lesen kann, warnt es.'],
          list: [
            'Zuerst wird der BOM gesucht (UTF-8, UTF-16 LE, UTF-16 BE); UTF-16 ohne BOM wird ebenfalls erkannt.',
            'Ohne BOM wird eine strenge UTF-8-Leseprobe versucht.',
            'Ist die Datei kein gültiges UTF-8, werden GB18030, Big5 und Shift_JIS (für Chinesisch und Japanisch) probiert; gewählt wird die Variante mit dem natürlichsten Text.',
            'Passt keine davon, wird die Datei als Windows-1252 gelesen und ein Warnhinweis angezeigt, dass einige Zeichen falsch dargestellt werden könnten (in der englischen Oberfläche: „Some characters may display incorrectly. Save the file as UTF-8 and try again.“).',
            'Die Ausgabe ist immer UTF-8 ohne BOM. Alles läuft im Browser: Die Datei verlässt Ihr Gerät nicht.',
          ],
          pAfter: [
            'Bei einer deutschen SRT in Windows-1252 liegen ä, ö, ü, ß und die meisten Sonderzeichen im Bereich, den Windows-1252 mit Latin-1 teilt; sie werden korrekt gelesen und als UTF-8 geschrieben. Prüfen Sie trotzdem die Vorschau: Falls Zeichen wie € oder typografische Anführungszeichen fehlen, speichern Sie die Quelle im Editor als UTF-8.',
          ],
        },
        {
          h: 'Schritt für Schritt vor dem Import in VLC, Premiere oder YouTube',
          list: [
            'Öffnen Sie <a href="/subtitle-preflight/">Subtitle Preflight (englische Oberfläche)</a> und ziehen Sie die .srt hinein. Mit den Standardeinstellungen entfernt es das BOM, korrigiert Zeitangaben mit Punkt oder ohne Stunden, teilt zusammengeklebte Blöcke, nummeriert neu, entfernt leere Blöcke und nicht dargestellte Tags, kürzt Überlappungen auf 1 ms und repariert umgedrehte Zeiten; jede Änderung wird gezählt.',
            'Wenn Sie nur <code>&lt;font&gt;</code>-Tags, doppelte Leerzeichen oder leere Blöcke entfernen wollen, ohne die Zeiten anzufassen, nehmen Sie den <a href="/subtitle-cleaner/">Subtitle Cleaner (englische Oberfläche)</a>: Er behält &lt;i&gt;, &lt;b&gt; und &lt;u&gt;, entfernt die übrigen Tags und nummeriert neu. Das Zusammenführen doppelter Blöcke ist standardmäßig aus, die Zeiten bleiben also gleich.',
            'Laden Sie die Datei herunter (UTF-8 ohne BOM) und importieren Sie sie in Premiere Pro, DaVinci Resolve, VLC oder YouTube Studio. Erscheinen „Ã¤“ usw. erneut, war die Ausgangsdatei doppelt kodiert: Neu exportieren oder den Text von Hand korrigieren.',
          ],
        },
      ],
    },
  },
];

export const localeGuideBySlug = (locale: PilotLocale, slug: string) => LOCALE_GUIDES.find((g) => g.locale === locale && g.slug === slug);
