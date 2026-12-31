import 'dart:convert';
import 'dart:io';
import 'package:amol_safar/data/sunset.dart';
import 'package:amol_safar/data/zikr_library.dart';
import 'package:amol_safar/l10n/bn.dart';
import 'package:amol_safar/l10n/zikr_bn.dart';

void main(List<String> a) {
  final out = a[0];
  File('$out/bn.js').writeAsStringSync('export default ${jsonEncode(bnStrings)};\n');
  File('$out/library.js').writeAsStringSync('export const zikrLibrary = ${jsonEncode([
    for (final z in zikrLibrary)
      {
        'name': z.name, 'arabic': z.arabic, 'transliteration': z.transliteration,
        'meaning': z.meaning, 'virtue': z.virtue, 'references': z.references,
        'aliases': z.aliases, 'target': z.suggestedTarget,
        'bn': bnZikr[z.name] == null ? null : {
          'name': bnZikr[z.name]!.name, 'pronunciation': bnZikr[z.name]!.pronunciation,
          'meaning': bnZikr[z.name]!.meaning, 'virtue': bnZikr[z.name]!.virtue,
        },
      }
  ])};\n');
  File('$out/places.js').writeAsStringSync('export const places = ${jsonEncode([for (final p in Place.all) [p.id, p.name, p.latitude, p.longitude]])};\n');
}
