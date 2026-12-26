(function () {
  'use strict';

  var $ = function (id) { return document.getElementById(id); };

  var SAMPLE = [
    'order,customer,country,amount,status',
    'A-1,Ana Ruiz,Spain,"1,240.50",paid',
    'A-2,Ben Carter,UK,980,open',
    'A-3,Cara Diaz,Spain,(500),paid',
    'A-4,Dan Marsh,UK,,cancelled',
    'A-5,Ella Fischer,Germany,"2.010,00",paid',
    'A-6,Farid Haddad,UK,"1,310.00",paid'
  ].join('\n');

  var state = { rows: null, conditions: [], output: null, fileName: 'data.csv' };

  function toCSV(rows) {
    return '\uFEFF' + rows.map(function (row) {
      return row.map(function (cell) {
        var s = String(cell == null ? '' : cell);
        return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
      }).join(',');
    }).join('\r\n') + '\r\n';
  }

  function load(text, name) {
    var rows = ROWFILTER.parseCsv(text);
    if (!rows.length) { alert('That file is empty.'); return; }
    state.rows = rows;
    state.conditions = [];
    if (name) state.fileName = name;
    buildControls();
    $('workspace').classList.remove('hidden');
    $('result').classList.remove('hidden');
    render();
    $('workspace').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function buildControls() {
    var head = ROWFILTER.headerNames(state.rows);

    var columnSelect = $('condition-column');
    columnSelect.innerHTML = '';
    head.forEach(function (name, index) {
      var option = document.createElement('option');
      option.value = String(index);
      option.textContent = name;
      columnSelect.appendChild(option);
    });

    var operatorSelect = $('condition-operator');
    operatorSelect.innerHTML = '';
    ROWFILTER.OPERATORS.forEach(function (operator) {
      var option = document.createElement('option');
      option.value = operator.id;
      option.textContent = operator.label;
      operatorSelect.appendChild(option);
    });

    renderConditions();
  }

  function operatorById(id) {
    for (var i = 0; i < ROWFILTER.OPERATORS.length; i++) {
      if (ROWFILTER.OPERATORS[i].id === id) return ROWFILTER.OPERATORS[i];
    }
    return ROWFILTER.OPERATORS[0];
  }

  function renderConditions() {
    var box = $('condition-list');
    box.innerHTML = '';
    if (!state.conditions.length) {
      box.innerHTML = '<p class="note" style="margin:0">No condition yet. Add one below and the file is filtered as you type.</p>';
      return;
    }
    var head = ROWFILTER.headerNames(state.rows);
    state.conditions.forEach(function (condition, index) {
      var row = document.createElement('div');
      row.className = 'condition';
      var text = document.createElement('span');
      var operator = operatorById(condition.op);
      text.textContent = head[condition.column] + ' ' + operator.label +
        (operator.needsValue ? ' "' + condition.value + '"' : '');
      var remove = document.createElement('button');
      remove.textContent = 'Remove';
      remove.className = 'link';
      remove.addEventListener('click', function () {
        state.conditions.splice(index, 1);
        renderConditions();
        render();
      });
      row.appendChild(text);
      row.appendChild(remove);
      box.appendChild(row);
    });
  }

  function render() {
    if (!state.rows) return;
    var operator = operatorById($('condition-operator').value);
    $('value-wrap').classList.toggle('hidden', !operator.needsValue);

    if (!state.conditions.length) {
      var count = Math.max(0, state.rows.length - 1);
      $('summary').innerHTML = 'Add a condition to filter. The file has <span class="count">' +
        count + '</span> ' + (count === 1 ? 'row' : 'rows') + '.';
      $('preview').innerHTML = '';
      state.output = null;
      return;
    }

    var result = ROWFILTER.filterRows(state.rows, {
      conditions: state.conditions,
      mode: $('mode').value,
      ignoreCase: $('ignore-case').checked,
      ignoreMarks: $('ignore-marks').checked,
      invert: $('invert').checked
    });

    $('summary').innerHTML = 'Kept <span class="count">' + result.kept + '</span> of <span class="count">' +
      result.total + '</span> ' + (result.total === 1 ? 'row' : 'rows') + '. ' +
      (result.dropped ? 'Dropped ' + result.dropped + '.' : 'Nothing dropped.');

    var html = '<tr>' + result.rows[0].map(function (name) { return '<th>' + escapeHtml(name) + '</th>'; }).join('') + '</tr>';
    var limit = Math.min(result.rows.length, 12);
    for (var r = 1; r < limit; r++) {
      html += '<tr>' + result.rows[r].map(function (cell) { return '<td class="mono">' + escapeHtml(cell) + '</td>'; }).join('') + '</tr>';
    }
    $('preview').innerHTML = html;
    $('more').textContent = result.rows.length > limit
      ? 'Showing the first ' + (limit - 1) + ' of ' + (result.rows.length - 1) + ' kept rows. The download has all of them.'
      : '';
    state.output = result.kept ? toCSV(result.rows) : null;
    $('download').disabled = !state.output;
  }

  function escapeHtml(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  $('add-condition').addEventListener('click', function () {
    if (!state.rows) return;
    var operator = operatorById($('condition-operator').value);
    var condition = {
      column: Number($('condition-column').value),
      op: operator.id,
      value: operator.needsValue ? $('condition-value').value : ''
    };
    if (operator.needsValue && condition.value === '') {
      if (!confirm('That condition has no value, so it will match every row. Add it anyway?')) return;
    }
    state.conditions.push(condition);
    $('condition-value').value = '';
    renderConditions();
    render();
  });

  // Reads a file as text. UTF-8 first, and only when the bytes are not valid UTF-8 does it
  // fall back: Windows-1256 when the high bytes look Arabic, Windows-1252 otherwise.
  // Reads a file as text. The sniffing lives in core.js so it can be tested: UTF-8
  // first, then the UTF-16 byte order marks Excel writes, then the code-page guess.
  function readFileText(file, done) {
    var reader = new FileReader();
    reader.onload = function () {
      var result = ROWFILTER.decodeBytes(new Uint8Array(reader.result));
      done(result.text, result.encoding);
    };
    reader.readAsArrayBuffer(file);
  }

  function showEncoding(encoding) {
    var note = $('encoding-note');
    if (!note) return;
    if (encoding === 'utf-8') {
      note.textContent = '';
      note.classList.add('hidden');
      return;
    }
    note.textContent = 'Read as ' + encoding + '. If the text looks wrong, save the file as CSV UTF-8 and load it again.';
    note.classList.remove('hidden');
  }

  $('drop').addEventListener('click', function () { $('file').click(); });
  $('drop').addEventListener('dragover', function (e) { e.preventDefault(); $('drop').classList.add('hot'); });
  $('drop').addEventListener('dragleave', function () { $('drop').classList.remove('hot'); });
  $('drop').addEventListener('drop', function (e) {
    e.preventDefault();
    $('drop').classList.remove('hot');
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      var file = e.dataTransfer.files[0];
      readFileText(file, function (text, encoding) { showEncoding(encoding); load(text, file.name); });
    }
  });
  $('file').addEventListener('change', function () {
    if (!this.files || !this.files[0]) return;
    var file = this.files[0];
    readFileText(file, function (text, encoding) { showEncoding(encoding); load(text, file.name); });
  });
  $('sample').addEventListener('click', function () {
    load(SAMPLE, 'sample-orders.csv');
    // The sample shows the page working: the paid orders only, ready to change.
    var head = ROWFILTER.headerNames(state.rows);
    var at = head.indexOf('status');
    $('condition-column').value = String(at > -1 ? at : 0);
    $('condition-operator').value = 'equals';
    $('condition-operator').dispatchEvent(new Event('change'));
    $('condition-value').value = 'paid';
    $('add-condition').click();
  });
  $('paste-toggle').addEventListener('click', function () { $('paste-wrap').classList.toggle('hidden'); });
  $('paste-go').addEventListener('click', function () {
    if (!$('paste').value.trim()) return;
    load($('paste').value, 'pasted.csv');
  });

  ['condition-operator', 'mode', 'ignore-case', 'invert'].forEach(function (id) {
    $(id).addEventListener('change', function () { if (state.rows) render(); });
  });
  $('condition-value').addEventListener('keydown', function (e) {
    if (e.key === 'Enter') { e.preventDefault(); $('add-condition').click(); }
  });

  $('download').addEventListener('click', function () {
    if (!state.output) return;
    var blob = new Blob([state.output], { type: 'text/csv;charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = state.fileName.replace(/\.(csv|txt)$/i, '') + '-filtered.csv';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
  });

  $('reset').addEventListener('click', function () {
    state.rows = null;
    state.conditions = [];
    state.output = null;
    $('workspace').classList.add('hidden');
    $('result').classList.add('hidden');
    $('paste').value = '';
    $('file').value = '';
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });
})();
