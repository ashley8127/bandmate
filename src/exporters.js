(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.BandMateExporters = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var COZYINK_LIMIT = 100;

  function flatten(value) {
    if (value === null || value === undefined) return '';
    return String(value).replace(/[\t\r\n]+/g, ' ').trim();
  }

  function normalizeIpa(value) {
    var ipa = flatten(value);
    if (!ipa) return '';
    if (ipa.charAt(0) === '/' && ipa.charAt(ipa.length - 1) === '/') {
      return ipa;
    }
    return '/' + ipa.replace(/^\/+|\/+$/g, '') + '/';
  }

  function normalizeTags(value) {
    var items;
    if (Array.isArray(value)) {
      items = value;
    } else if (typeof value === 'string') {
      items = value.split(/[,\s]+/);
    } else {
      items = [];
    }
    return items.map(function (tag) {
      return flatten(tag);
    }).filter(Boolean);
  }

  function normalizeEntries(entries) {
    if (!Array.isArray(entries)) {
      return { entries: [], skipped: 0 };
    }

    var cleaned = [];
    var skipped = 0;
    var seen = Object.create(null);

    entries.forEach(function (entry) {
      entry = entry && typeof entry === 'object' ? entry : {};
      var word = flatten(entry.word !== undefined ? entry.word : entry.term);
      if (!word) {
        skipped += 1;
        return;
      }

      var key = word.toLowerCase();
      if (seen[key]) {
        skipped += 1;
        return;
      }
      seen[key] = true;

      var ipaValue = entry.ipa !== undefined ? entry.ipa : entry.phonetic;
      var meaningValue = entry.meaning !== undefined ? entry.meaning : entry.definition;
      var contextValue = entry.context !== undefined ? entry.context : entry.example;

      cleaned.push({
        word: word,
        ipa: flatten(ipaValue),
        meaning: flatten(meaningValue),
        context: flatten(contextValue),
        tags: normalizeTags(entry.tags)
      });
    });

    return { entries: cleaned, skipped: skipped };
  }

  function limitEntries(entries, options) {
    var limit = options && options.limit !== undefined ? Number(options.limit) : Infinity;
    if (!Number.isFinite(limit) || limit < 0) limit = Infinity;
    limit = Math.floor(limit);

    if (entries.length <= limit) {
      return { entries: entries, truncated: false, extra: 0 };
    }
    return {
      entries: entries.slice(0, limit),
      truncated: true,
      extra: entries.length - limit
    };
  }

  function prepare(entries, options, defaultLimit) {
    var normalized = normalizeEntries(entries);
    var limit = options && options.limit !== undefined
      ? options
      : (defaultLimit === undefined ? options : Object.assign({}, options, { limit: defaultLimit }));
    var limited = limitEntries(normalized.entries, limit);
    return {
      entries: limited.entries,
      skipped: normalized.skipped + limited.extra,
      truncated: limited.truncated
    };
  }

  function toCozyInk(entries, options) {
    var prepared = prepare(entries, options, COZYINK_LIMIT);
    var text = prepared.entries.map(function (entry) {
      var lines = [entry.word];
      var ipa = normalizeIpa(entry.ipa);
      if (ipa) lines.push(ipa);
      lines.push(entry.meaning);
      if (entry.context) lines.push(entry.context);
      return lines.join('\n');
    }).join('\n\n');

    return {
      text: text,
      count: prepared.entries.length,
      skipped: prepared.skipped,
      truncated: prepared.truncated
    };
  }

  function toQuizlet(entries, options) {
    var prepared = prepare(entries, options);
    var text = prepared.entries.map(function (entry) {
      var definitionParts = [];
      var ipa = normalizeIpa(entry.ipa);
      if (ipa) definitionParts.push(ipa);
      if (entry.meaning) definitionParts.push(entry.meaning);
      var definition = definitionParts.join(' ') || entry.context;
      return entry.word + '\t' + definition;
    }).join('\n');

    return {
      text: text,
      count: prepared.entries.length,
      skipped: prepared.skipped,
      truncated: prepared.truncated
    };
  }

  function toAnki(entries, options) {
    var prepared = prepare(entries, options);
    var defaultTag = options && options.defaultTag ? flatten(options.defaultTag) : '';
    var rows = prepared.entries.map(function (entry) {
      var front = entry.word;
      var ipa = normalizeIpa(entry.ipa);
      if (ipa) front += ' (' + ipa + ')';

      var back = entry.meaning;
      if (entry.context) back += (back ? ' — ' : '') + entry.context;

      var tags = entry.tags.map(function (tag) {
        return tag.replace(/\s+/g, '_');
      });
      if (defaultTag && tags.indexOf(defaultTag.replace(/\s+/g, '_')) === -1) {
        tags.push(defaultTag.replace(/\s+/g, '_'));
      }
      return front + '\t' + back + '\t' + (tags.length ? tags.join(' ') : 'bandmate');
    });
    var text = rows.length ? '#separator:Tab\n#html:false\n#columns:Front\tBack\tTags\n#tags column:3\n' + rows.join('\n') : '';

    return {
      text: text,
      count: prepared.entries.length,
      skipped: prepared.skipped,
      truncated: prepared.truncated
    };
  }

  function exportVocabulary(entries, format, options) {
    var normalizedFormat = String(format || '').toLowerCase();
    var exporters = {
      cozyink: { exporter: toCozyInk, filename: 'bandmate-vocab-cozyink.txt' },
      quizlet: { exporter: toQuizlet, filename: 'bandmate-vocab-quizlet.txt' },
      anki: { exporter: toAnki, filename: 'bandmate-vocab-anki.tsv' }
    };
    var selected = exporters[normalizedFormat];
    if (!selected) {
      throw new Error('Unknown vocabulary export format: ' + format);
    }
    var result = selected.exporter(entries, options);
    result.format = normalizedFormat;
    result.filename = selected.filename;
    return result;
  }

  return {
    normalizeEntries: normalizeEntries,
    toCozyInk: toCozyInk,
    toQuizlet: toQuizlet,
    toAnki: toAnki,
    exportVocabulary: exportVocabulary,
    COZYINK_LIMIT: COZYINK_LIMIT
  };
});
