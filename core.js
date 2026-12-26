/* Keeping the rows that match a condition, and dropping the rest. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.ROWFILTER = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // Arabic-locale Excel writes digits as U+0660..U+0669, Persian as U+06F0..U+06F9, and uses
  // U+066B, U+066C and U+066A for the decimal point, thousands mark and percent sign.
  // Read them as the ordinary characters so a file straight out of an Arabic spreadsheet works.
  function asciiDigits(text) {
    return String(text == null ? '' : text)
      .replace(/[\u0660-\u0669]/g, function (d) { return String(d.charCodeAt(0) - 0x0660); })
      .replace(/[\u06f0-\u06f9]/g, function (d) { return String(d.charCodeAt(0) - 0x06f0); })
      .replace(/\u066b/g, '.')
      .replace(/\u066c/g, ',')
      .replace(/\u066a/g, '%');
  }


  var OPERATORS = [
    { id: 'contains', label: 'contains', needsValue: true },
    { id: 'notContains', label: 'does not contain', needsValue: true },
    { id: 'equals', label: 'is exactly', needsValue: true },
    { id: 'notEquals', label: 'is not', needsValue: true },
    { id: 'startsWith', label: 'starts with', needsValue: true },
    { id: 'endsWith', label: 'ends with', needsValue: true },
    { id: 'gt', label: 'is greater than', needsValue: true },
    { id: 'gte', label: 'is at least', needsValue: true },
    { id: 'lt', label: 'is less than', needsValue: true },
    { id: 'lte', label: 'is at most', needsValue: true },
    { id: 'isEmpty', label: 'is empty', needsValue: false },
    { id: 'isNotEmpty', label: 'is not empty', needsValue: false }
  ];

  function parseCsv(text) {
    var source = String(text == null ? '' : text).replace(/^\uFEFF/, '');
    var firstLine = source.split(/\r?\n/)[0] || '';
    var delimiter = ',';
    var best = 0;
    [',', ';', '\t'].forEach(function (candidate) {
      var count = firstLine.split(candidate).length - 1;
      if (count > best) { best = count; delimiter = candidate; }
    });

    var rows = [], row = [], field = '', inQuotes = false, i = 0;
    while (i < source.length) {
      var ch = source[i];
      if (inQuotes) {
        if (ch === '"') {
          if (source[i + 1] === '"') { field += '"'; i += 2; continue; }
          inQuotes = false; i++; continue;
        }
        field += ch; i++; continue;
      }
      if (ch === '"' && field === '') { inQuotes = true; i++; continue; }
      if (ch === delimiter) { row.push(field); field = ''; i++; continue; }
      if (ch === '\r') { i++; continue; }
      if (ch === '\n') { row.push(field); rows.push(row); row = []; field = ''; i++; continue; }
      field += ch; i++;
    }
    if (field !== '' || row.length) { row.push(field); rows.push(row); }
    return rows.filter(function (r) {
      return r.length > 1 || (r.length === 1 && String(r[0]).trim() !== '');
    });
  }

  function toCsv(rows) {
    return rows.map(function (row) {
      return row.map(function (cell) {
        var text = cell == null ? '' : String(cell);
        return /[",\n\r]/.test(text) || /^\s|\s$/.test(text)
          ? '"' + text.replace(/"/g, '""') + '"'
          : text;
      }).join(',');
    }).join('\n');
  }

  function parseNumber(value) {
    if (value == null) return null;
    var text = asciiDigits(String(value).trim());
    if (text === '') return null;
    if (text.indexOf('%') > -1) return null;
    var negative = false;
    if (/^\(.*\)$/.test(text)) { negative = true; text = text.slice(1, -1).trim(); }
    if (/-\s*$/.test(text)) { negative = true; text = text.replace(/-\s*$/, '').trim(); }
    text = text.replace(/[^\d.,\-]/g, '');
    if (text === '' || text === '-') return null;
    var lastComma = text.lastIndexOf(',');
    var lastDot = text.lastIndexOf('.');
    if (lastComma > -1 && lastDot > -1) {
      if (lastComma > lastDot) text = text.replace(/\./g, '').replace(',', '.');
      else text = text.replace(/,/g, '');
    } else if (lastComma > -1) {
      var after = text.length - lastComma - 1;
      var commas = (text.match(/,/g) || []).length;
      text = (commas > 1 || after === 3) ? text.replace(/,/g, '') : text.replace(',', '.');
    }
    var number = Number(text);
    if (!isFinite(number)) return null;
    return negative ? -number : number;
  }

  function headerNames(rows) {
    return (rows && rows[0] ? rows[0] : []).map(function (name, i) {
      return String(name == null || name === '' ? 'column ' + (i + 1) : name);
    });
  }

  // A filter that looks for a word in Arabic has to decide whether the same word written with
  // a vowel mark, a tatweel, or a different alef, ya or ta marbuta counts as the same word.
  // When the box is ticked it does; when it is not, the comparison stays exact.
  function foldArabic(text) {
    var out = '';
    for (var i = 0; i < text.length; i++) {
      var ch = text.charAt(i);
      if (ch === '\u0640' || (ch >= '\u064B' && ch <= '\u0652') || ch === '\u0670') continue;
      if (ch === '\u0623' || ch === '\u0625' || ch === '\u0622' || ch === '\u0671') ch = '\u0627';
      else if (ch === '\u0649') ch = '\u064A';
      else if (ch === '\u0629') ch = '\u0647';
      out += ch;
    }
    return out;
  }

  function fold(text, ignoreCase, ignoreMarks) {
    var value = ignoreMarks ? foldArabic(text) : text;
    return ignoreCase === false ? value : value.toLowerCase();
  }

  function testValue(cell, condition, ignoreCase, ignoreMarks) {
    var raw = cell == null ? '' : String(cell);
    var text = fold(raw, ignoreCase, ignoreMarks);
    var target = fold(String(condition.value == null ? '' : condition.value), ignoreCase, ignoreMarks);
    var trimmed = text.trim();

    switch (condition.op) {
      case 'contains': return target === '' ? true : text.indexOf(target) > -1;
      case 'notContains': return target === '' ? true : text.indexOf(target) === -1;
      case 'equals': return trimmed === target.trim();
      case 'notEquals': return trimmed !== target.trim();
      case 'startsWith': return target === '' ? true : trimmed.indexOf(target.trim()) === 0;
      case 'endsWith': {
        if (target === '') return true;
        var end = target.trim();
        return trimmed.slice(-end.length) === end;
      }
      case 'isEmpty': return trimmed === '';
      case 'isNotEmpty': return trimmed !== '';
      case 'gt':
      case 'gte':
      case 'lt':
      case 'lte': {
        var left = parseNumber(raw);
        var right = parseNumber(condition.value);
        // A blank or unreadable cell is not "less than 0": it is left out of a numeric comparison.
        if (right !== null && left === null) return false;
        var comparison;
        if (left !== null && right !== null) comparison = left === right ? 0 : (left < right ? -1 : 1);
        else comparison = trimmed.localeCompare(String(condition.value == null ? '' : String(condition.value)).trim());
        if (condition.op === 'gt') return comparison > 0;
        if (condition.op === 'gte') return comparison >= 0;
        if (condition.op === 'lt') return comparison < 0;
        return comparison <= 0;
      }
      default: return true;
    }
  }

  function filterRows(rows, options) {
    options = options || {};
    var header = headerNames(rows);
    var conditions = (options.conditions || []).filter(function (condition) {
      return condition && condition.column !== null && condition.column !== undefined && !isNaN(Number(condition.column));
    });
    var mode = options.mode === 'or' ? 'or' : 'and';
    var ignoreCase = options.ignoreCase !== false;

    if (!conditions.length) {
      return { rows: rows.slice(), kept: Math.max(0, rows.length - 1), dropped: 0, total: Math.max(0, rows.length - 1), header: header };
    }

    var out = [rows[0] || []];
    var kept = 0;
    for (var r = 1; r < rows.length; r++) {
      var row = rows[r];
      var match = mode === 'and';
      for (var c = 0; c < conditions.length; c++) {
        var condition = conditions[c];
        var result = testValue(row[Number(condition.column)], condition, ignoreCase, options.ignoreMarks);
        if (mode === 'and' && !result) { match = false; break; }
        if (mode === 'or' && result) { match = true; break; }
      }
      if (options.invert) match = !match;
      if (match) { out.push(row); kept++; }
    }
    return {
      rows: out,
      kept: kept,
      dropped: Math.max(0, rows.length - 1) - kept,
      total: Math.max(0, rows.length - 1),
      header: header
    };
  }

    // Reading the bytes of a file the person dropped in. UTF-8 first, then the two byte order
  // marks that mean UTF-16 - which is what Excel's "Unicode Text" export writes, and the export
  // Arabic speakers reach for because it is the one that keeps Arabic intact. Without this the
  // UTF-16 file falls through to the code-page guess and every character arrives as garbage.
  // Scores a decoding: Arabic letters and ordinary printable text count in its favour,
  // control characters and replacement characters count hard against it.
  function badness(text) {
    var bad = 0, good = 0, n = text.length;
    for (var i = 0; i < n; i++) {
      var c = text.charCodeAt(i);
      if (c === 0 || (c < 0x20 && c !== 9 && c !== 10 && c !== 13) || c === 0xFFFD) { bad++; continue; }
      if (c < 0x7F) { good++; continue; }
      if ((c >= 0x0600 && c <= 0x06FF) || (c >= 0xFB50 && c <= 0xFEFF)) { good += 2; continue; }
      if ((c >= 0x00A0 && c <= 0x024F) || (c >= 0x2000 && c <= 0x206F) || (c >= 0x0600 && c <= 0x065F)) { good++; continue; }
      if (c === 0x20AC || c === 0x2018 || c === 0x2019 || c === 0x201C || c === 0x201D || c === 0x2013 || c === 0x2014) { good++; continue; }
      // Anything else - CJK, Hangul, private use, symbols - is what a single-byte Arabic file
      // turns into when it is read as UTF-16, so it counts against the reading.
      bad += 2;
    }
    return { bad: bad, score: good - bad * 4 };
  }

  function decodeBytes(bytes) {
    var b = bytes || new Uint8Array(0);
    if (!b.length) return { text: '', encoding: 'utf-8' };
    if (b.length >= 2 && b[0] === 0xFF && b[1] === 0xFE) {
      return { text: new TextDecoder('utf-16le').decode(b.subarray(2)), encoding: 'utf-16le' };
    }
    if (b.length >= 2 && b[0] === 0xFE && b[1] === 0xFF) {
      return { text: new TextDecoder('utf-16be').decode(b.subarray(2)), encoding: 'utf-16be' };
    }
    // No byte order mark. Excel and several ERP exports write UTF-16 without one, and an
    // Arabic file in that shape is mostly ASCII bytes in the low position plus 0x06 in the
    // high one, so a NUL count alone does not catch it and UTF-8 "succeeds" on the noise.
    // Decode every plausible way and keep the one with the fewest control characters.
    var evenNul = 0, oddNul = 0, pairs = 0;
    for (var i = 0; i + 1 < b.length; i += 2) {
      pairs++;
      if (b[i] === 0) evenNul++;
      if (b[i + 1] === 0) oddNul++;
    }
    if (pairs > 4 && oddNul > pairs * 0.6) return { text: new TextDecoder('utf-16le').decode(b), encoding: 'utf-16le' };
    if (pairs > 4 && evenNul > pairs * 0.6) return { text: new TextDecoder('utf-16be').decode(b), encoding: 'utf-16be' };

    var candidates = [];
    if (pairs > 4 && b.length % 2 === 0) {
      try {
        var le = new TextDecoder('utf-16le').decode(b);
        var sl = badness(le);
        candidates.push({ encoding: 'utf-16le', text: le, bad: sl.bad, score: sl.score });
      } catch (error) { /* ignore */ }
      try {
        var be = new TextDecoder('utf-16be').decode(b);
        var sb = badness(be);
        candidates.push({ encoding: 'utf-16be', text: be, bad: sb.bad, score: sb.score });
      } catch (error) { /* ignore */ }
    }
    var utf8 = null;
    try {
      var u = new TextDecoder('utf-8', { fatal: true }).decode(b);
      var su = badness(u);
      utf8 = { encoding: 'utf-8', text: u, bad: su.bad, score: su.score };
    } catch (error) { /* not UTF-8 */ }
    if (utf8) candidates.push(utf8);

    if (candidates.length) {
      var best = candidates[0];
      for (var k = 1; k < candidates.length; k++) {
        // A UTF-16 reading wins only if it scores strictly better, so ordinary UTF-8 text
        // that happens to be even-length is never pulled into UTF-16 by a tie.
        if (candidates[k].score > best.score) best = candidates[k];
      }
      if (best.bad === 0 || best.encoding === 'utf-8') return { text: best.text, encoding: best.encoding };
      // every reading has control characters: fall through to the legacy single-byte path
    }
    var high = 0, run = 0, longestRun = 0;
    for (var j = 0; j < b.length; j++) {
      if (b[j] < 0x80) { run = 0; continue; }
      high++;
      run++;
      if (run > longestRun) longestRun = run;
    }
    var encoding = high && longestRun >= 2 ? 'windows-1256' : 'windows-1252';
    return { text: new TextDecoder(encoding).decode(b), encoding: encoding };
  }

return {
    OPERATORS: OPERATORS,
    parseCsv: parseCsv,
    toCsv: toCsv,
    parseNumber: parseNumber,
    headerNames: headerNames,
    testValue: testValue,
    filterRows: filterRows,
    decodeBytes: decodeBytes
  };
});
