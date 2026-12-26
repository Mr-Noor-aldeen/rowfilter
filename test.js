/* Run with: node test.js */
const assert = require('assert');
const F = require('./core.js');

let passed = 0;
function test(name, fn) {
  try {
    fn();
    passed++;
    console.log('ok   ' + name);
  } catch (err) {
    console.error('FAIL ' + name);
    console.error('     ' + err.message);
    process.exitCode = 1;
  }
}

const ORDERS = [
  ['order', 'customer', 'country', 'amount', 'status'],
  ['A-1', 'Ana Ruiz', 'Spain', '1,240.50', 'paid'],
  ['A-2', 'Ben Carter', 'UK', '980', 'open'],
  ['A-3', 'Cara Diaz', 'Spain', '(500)', 'paid'],
  ['A-4', 'Dan Marsh', 'UK', '', 'cancelled'],
  ['A-5', 'Ella Fischer', 'Germany', '2.010,00', 'paid']
];

const COL = { order: 0, customer: 1, country: 2, amount: 3, status: 4 };

test('contains is case-insensitive by default', () => {
  const out = F.filterRows(ORDERS, { conditions: [{ column: COL.country, op: 'contains', value: 'spain' }] });
  assert.deepStrictEqual(out.rows.slice(1).map((r) => r[0]), ['A-1', 'A-3']);
});

test('contains respects case when asked', () => {
  const out = F.filterRows(ORDERS, { conditions: [{ column: COL.country, op: 'contains', value: 'spain' }], ignoreCase: false });
  assert.strictEqual(out.kept, 0);
});

test('is exactly ignores surrounding spaces', () => {
  const out = F.filterRows(ORDERS, { conditions: [{ column: COL.status, op: 'equals', value: ' paid ' }] });
  assert.deepStrictEqual(out.rows.slice(1).map((r) => r[0]), ['A-1', 'A-3', 'A-5']);
});

test('is not drops the matching rows', () => {
  const out = F.filterRows(ORDERS, { conditions: [{ column: COL.status, op: 'notEquals', value: 'paid' }] });
  assert.deepStrictEqual(out.rows.slice(1).map((r) => r[0]), ['A-2', 'A-4']);
});

test('starts with and ends with', () => {
  const starts = F.filterRows(ORDERS, { conditions: [{ column: COL.order, op: 'startsWith', value: 'a-' }] });
  assert.strictEqual(starts.kept, 5);
  const ends = F.filterRows(ORDERS, { conditions: [{ column: COL.customer, op: 'endsWith', value: 'Ruiz' }] });
  assert.deepStrictEqual(ends.rows.slice(1).map((r) => r[0]), ['A-1']);
});

test('greater than compares as numbers, not text', () => {
  const out = F.filterRows(ORDERS, { conditions: [{ column: COL.amount, op: 'gt', value: '900' }] });
  assert.deepStrictEqual(out.rows.slice(1).map((r) => r[0]), ['A-1', 'A-2', 'A-5']);
});

test('greater than reads European amounts too', () => {
  const out = F.filterRows(ORDERS, { conditions: [{ column: COL.amount, op: 'gt', value: '1500' }] });
  assert.deepStrictEqual(out.rows.slice(1).map((r) => r[0]), ['A-5']);
});

test('less than keeps negatives', () => {
  const out = F.filterRows(ORDERS, { conditions: [{ column: COL.amount, op: 'lt', value: '0' }] });
  assert.deepStrictEqual(out.rows.slice(1).map((r) => r[0]), ['A-3']);
});

test('is empty finds the blanks, is not empty the rest', () => {
  const empty = F.filterRows(ORDERS, { conditions: [{ column: COL.amount, op: 'isEmpty' }] });
  assert.deepStrictEqual(empty.rows.slice(1).map((r) => r[0]), ['A-4']);
  const notEmpty = F.filterRows(ORDERS, { conditions: [{ column: COL.amount, op: 'isNotEmpty' }] });
  assert.strictEqual(notEmpty.kept, 4);
});

test('and needs every condition', () => {
  const out = F.filterRows(ORDERS, {
    mode: 'and',
    conditions: [
      { column: COL.country, op: 'equals', value: 'Spain' },
      { column: COL.status, op: 'equals', value: 'paid' }
    ]
  });
  assert.deepStrictEqual(out.rows.slice(1).map((r) => r[0]), ['A-1', 'A-3']);
});

test('or needs one', () => {
  const out = F.filterRows(ORDERS, {
    mode: 'or',
    conditions: [
      { column: COL.country, op: 'equals', value: 'Germany' },
      { column: COL.status, op: 'equals', value: 'cancelled' }
    ]
  });
  assert.deepStrictEqual(out.rows.slice(1).map((r) => r[0]), ['A-4', 'A-5']);
});

test('counts kept, dropped and total', () => {
  const out = F.filterRows(ORDERS, { conditions: [{ column: COL.country, op: 'equals', value: 'UK' }] });
  assert.strictEqual(out.kept, 2);
  assert.strictEqual(out.dropped, 3);
  assert.strictEqual(out.total, 5);
});

test('keeps the header row untouched', () => {
  const out = F.filterRows(ORDERS, { conditions: [{ column: COL.country, op: 'equals', value: 'UK' }] });
  assert.deepStrictEqual(out.rows[0], ORDERS[0]);
});

test('no conditions keeps every row', () => {
  const out = F.filterRows(ORDERS, { conditions: [] });
  assert.strictEqual(out.kept, 5);
  assert.strictEqual(out.dropped, 0);
});

test('an empty value in contains matches everything', () => {
  const out = F.filterRows(ORDERS, { conditions: [{ column: COL.country, op: 'contains', value: '' }] });
  assert.strictEqual(out.kept, 5);
});

test('a condition on a missing column is ignored', () => {
  const out = F.filterRows(ORDERS, { conditions: [{ column: null, op: 'contains', value: 'x' }] });
  assert.strictEqual(out.kept, 5);
});

test('text comparison when the column is not numeric', () => {
  const rows = [['name'], ['apple'], ['Banana'], ['cherry']];
  const out = F.filterRows(rows, { conditions: [{ column: 0, op: 'gt', value: 'banana' }] });
  assert.deepStrictEqual(out.rows.slice(1).map((r) => r[0]), ['cherry']);
});

test('parses quoted CSV in and writes it back out', () => {
  const rows = F.parseCsv('a,b\n"Ruiz, Ana","said ""hi"""\n');
  assert.deepStrictEqual(rows, [['a', 'b'], ['Ruiz, Ana', 'said "hi"']]);
  assert.strictEqual(F.toCsv(rows), 'a,b\n"Ruiz, Ana","said ""hi"""');
});

test('keeps semicolon files working', () => {
  assert.deepStrictEqual(F.parseCsv('a;b\n1;2\n'), [['a', 'b'], ['1', '2']]);
});

test('invert keeps the rows that do not match', () => {
  const out = F.filterRows(ORDERS, { invert: true, conditions: [{ column: COL.country, op: 'equals', value: 'UK' }] });
  assert.deepStrictEqual(out.rows.slice(1).map((r) => r[0]), ['A-1', 'A-3', 'A-5']);
});

test('every operator in the list has a label', () => {
  assert.ok(F.OPERATORS.length >= 12);
  F.OPERATORS.forEach((op) => assert.ok(op.label && typeof op.needsValue === 'boolean'));
});

test('compares Arabic-Indic digits as numbers', () => {
  assert.strictEqual(F.testValue('\u0661\u0662\u0663\u0664', { op: 'gt', value: '1000' }, false), true);
  assert.strictEqual(F.testValue('\u0661\u0662\u0663\u0664', { op: 'lt', value: '1000' }, false), false);
});

test('keeps a row whose Arabic differs only in a vowel mark when asked', () => {
  const rows = [['n'], ['\u0645\u062D\u0645\u062F'], ['\u0645\u062D\u0645\u0651\u062F']];
  const off = F.filterRows(rows, { conditions: [{ column: 0, op: 'contains', value: '\u0645\u062D\u0645\u062F' }] });
  const on = F.filterRows(rows, { conditions: [{ column: 0, op: 'contains', value: '\u0645\u062D\u0645\u062F' }], ignoreMarks: true });
  assert.strictEqual(off.kept, 1);
  assert.strictEqual(on.kept, 2);
});

test('keeps a row whose alef is spelled differently when asked', () => {
  const rows = [['n'], ['\u0625\u0631\u0628\u062F'], ['\u0639\u0645\u0627\u0646']];
  const out = F.filterRows(rows, { conditions: [{ column: 0, op: 'equals', value: '\u0627\u0631\u0628\u062F' }], ignoreMarks: true });
  assert.strictEqual(out.kept, 1);
  assert.strictEqual(out.rows[1][0], '\u0625\u0631\u0628\u062F');
});

test('keeps a row whose Arabic word carries a tatweel when asked', () => {
  const rows = [['n'], ['\u0639\u0644\u0640\u0640\u064A']];
  const out = F.filterRows(rows, { conditions: [{ column: 0, op: 'contains', value: '\u0639\u0644\u064A' }], ignoreMarks: true });
  assert.strictEqual(out.kept, 1);
});

test('reads a UTF-16 file the way Excel writes one for Arabic', () => {
  const text = '\u0627\u0644\u0627\u0633\u0645';
  const bytes = new Uint8Array(2 + text.length * 2);
  bytes[0] = 0xFF; bytes[1] = 0xFE;
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    bytes[2 + i * 2] = code & 0xFF;
    bytes[3 + i * 2] = code >> 8;
  }
  const out = F.decodeBytes(bytes);
  assert.strictEqual(out.encoding, 'utf-16le');
  assert.strictEqual(out.text, text);
});

test('still guesses Windows-1256 for a page of Arabic bytes', () => {
  const out = F.decodeBytes(new Uint8Array([0xE3, 0xCD, 0xE3, 0xCF]));
  assert.strictEqual(out.encoding, 'windows-1256');
  assert.strictEqual(out.text, '\u0645\u062D\u0645\u062F');
});

console.log('\n' + passed + ' checks passed');
