'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const exporters = require('../src/exporters.js');

test('CozyInk formats two cards as exactly four lines each', () => {
  const result = exporters.toCozyInk([
    { word: 'serendipity', ipa: 'ˌser.ənˈdɪp.ə.ti', meaning: 'finding something good', context: 'A lucky discovery.' },
    { word: 'học', meaning: 'to study' }
  ]);

  assert.equal(
    result.text,
    'serendipity\n/ˌser.ənˈdɪp.ə.ti/\nfinding something good\nA lucky discovery.\n\nhọc\nto study'
  );
  assert.equal(result.count, 2);
  assert.equal(result.skipped, 0);
  assert.equal(result.truncated, false);
});

test('CozyInk caps exports and counts omitted cards as skipped', () => {
  const entries = Array.from({ length: 105 }, (_, index) => ({ word: 'word' + index }));
  const result = exporters.toCozyInk(entries);

  assert.equal(result.count, 100);
  assert.equal(result.truncated, true);
  assert.ok(result.skipped >= 5);
});

test('Quizlet uses tab-separated lines, IPA in definition, and context fallback', () => {
  const result = exporters.toQuizlet([
    { word: 'abundant', ipa: 'əˈbʌn.dənt', meaning: 'plentiful' },
    { word: 'elated', context: 'She felt very happy.' }
  ]);

  assert.equal(result.text, 'abundant\t/əˈbʌn.dənt/ plentiful\nelated\tShe felt very happy.');
  assert.equal(result.count, 2);
});

test('Anki emits TSV with IPA front, context back, normalized tags, and blank tags column', () => {
  const result = exporters.toAnki([
    { word: 'resilient', ipa: '/rɪˈzɪl.i.ənt/', meaning: 'able to recover', context: 'She stayed resilient.', tags: ['school life', 'IELTS'] },
    { word: 'quiet', meaning: 'making little noise' }
  ], { defaultTag: 'band mate' });

  assert.equal(
    result.text,
    '#separator:Tab\n#html:false\n#columns:Front\tBack\tTags\n#tags column:3\n' +
    'resilient (/rɪˈzɪl.i.ənt/)\table to recover — She stayed resilient.\tschool_life IELTS band_mate\n' +
    'quiet\tmaking little noise\tband_mate'
  );
});

test('normalization handles aliases, deduplication, empty words, flattening, and Vietnamese text', () => {
  const result = exporters.normalizeEntries([
    { term: '  Từ vựng\t', phonetic: 'təˈvʌŋ', definition: '  từ mới\r\nđể học ', example: 'Ví dụ\tở đây', tags: ' common, IELTS practice ' },
    { word: 'từ VỰNG', meaning: 'duplicate' },
    { word: '   ', meaning: 'empty word' }
  ]);

  assert.deepEqual(result, {
    entries: [{
      word: 'Từ vựng',
      ipa: 'təˈvʌŋ',
      meaning: 'từ mới để học',
      context: 'Ví dụ ở đây',
      tags: ['common', 'IELTS', 'practice']
    }],
    skipped: 2
  });
});

test('non-array input is empty for all exporters', () => {
  assert.deepEqual(exporters.normalizeEntries(null), { entries: [], skipped: 0 });
  assert.deepEqual(exporters.toCozyInk(null), { text: '', count: 0, skipped: 0, truncated: false });
  assert.deepEqual(exporters.toQuizlet(null), { text: '', count: 0, skipped: 0, truncated: false });
  assert.deepEqual(exporters.toAnki(null), { text: '', count: 0, skipped: 0, truncated: false });
});

test('dispatcher chooses matching filename and rejects unknown format', () => {
  const cozy = exporters.exportVocabulary([{ word: 'word' }], 'CozyInk');
  const quizlet = exporters.exportVocabulary([{ word: 'word' }], 'quizlet');
  const anki = exporters.exportVocabulary([{ word: 'word' }], 'anki');

  assert.equal(cozy.format, 'cozyink');
  assert.equal(cozy.filename, 'bandmate-vocab-cozyink.txt');
  assert.equal(quizlet.filename, 'bandmate-vocab-quizlet.txt');
  assert.equal(anki.filename, 'bandmate-vocab-anki.tsv');
  assert.throws(() => exporters.exportVocabulary([], 'unknown'), /Unknown vocabulary export format/);
});
