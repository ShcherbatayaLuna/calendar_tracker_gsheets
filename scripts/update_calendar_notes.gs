function updateCalendarNotes() {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) return;

  const props = PropertiesService.getScriptProperties();
  try {
    runUpdate();
    props.deleteProperty('failCount');
  } catch (e) {
    const fails = Number(props.getProperty('failCount') || 0) + 1;
    props.setProperty('failCount', String(fails));
    console.warn(`Збій №${fails} поспіль: ${e.message}`);
    if (fails >= MAX_SILENT_FAILURES) throw e;
  } finally {
    lock.releaseLock();
  }
}

function runUpdate() {
  const ss = withRetry(() => SpreadsheetApp.getActive(), 'getActive');
  const calSheet = withRetry(() => ss.getSheetByName('Calendar'), 'Calendar sheet');
  const yearInCalendar = Number(
    withRetry(() => ss.getSheetByName('Settings').getRange('B1').getValue(), 'Settings!B1')
  );

  const calRange = calSheet.getRange('B6:Z41');
  const calValues = withRetry(() => calRange.getValues(), 'calendar values');

  // Порожні нотатки
  const calNotes = calValues.map(row => row.map(() => ''));

  // Індекс: день -> { date, cells: [[r, c], ...] }
  const days = new Map();
  calValues.forEach((row, r) => row.forEach((v, c) => {
    if (!(v instanceof Date)) return;
    const key = dayKey(v);
    if (!days.has(key)) days.set(key, { date: startOfDay(v), cells: [] });
    days.get(key).cells.push([r, c]);
  }));

  const addNoteToCells = (cells, text) => {
    for (const [r, c] of cells) {
      calNotes[r][c] = calNotes[r][c] ? calNotes[r][c] + '\n' + text : text;
    }
  };

  const sources = [
    { name: 'Deadline', sheet: 'Deadline', dateCol: 1, descCol: 2 },
    { name: 'Call',     sheet: 'Call',     dateCol: 1, descCol: 2 },
    { name: 'Meeting',  sheet: 'Meeting',  dateCol: 1, descCol: 2 },
    { name: 'Reminder', sheet: 'Reminder', dateCol: 1, descCol: 2 },
    { name: 'Vacation', sheet: 'Vacation', dateColStart: 1, dateColEnd: 2, descCol: 3 },
    { name: 'Holiday',  sheet: 'Holidays', dateCol: 1, descCol: 2 },
    { name: 'Other',    sheet: 'Other',    dateCol: 1, descCol: 2 }
  ];

  for (const src of sources) {
    const sh = withRetry(() => ss.getSheetByName(src.sheet), src.sheet);
    if (!sh) continue;

    const lastRow = withRetry(() => sh.getLastRow(), src.sheet + ' lastRow');
    if (lastRow < 2) continue; // немає даних

    const isRange = src.dateColEnd != null;
    const width = Math.max(
      src.dateCol || 0, src.dateColStart || 0, src.dateColEnd || 0, src.descCol
    );
    const data = withRetry(
      () => sh.getRange(2, 1, lastRow - 1, width).getValues(), src.sheet + ' data'
    );

    for (const row of data) {
      const desc = row[src.descCol - 1];
      if (!desc) continue;
      const text = `${src.name}: ${desc}`;

      if (isRange) {
        const start = row[src.dateColStart - 1];
        const end = row[src.dateColEnd - 1];
        if (!(start instanceof Date) || !(end instanceof Date)) continue;
        const from = startOfDay(start);
        const to = startOfDay(end);
        for (const { date, cells } of days.values()) {
          if (date >= from && date <= to) addNoteToCells(cells, text);
        }
      } else {
        const date = row[src.dateCol - 1];
        if (!(date instanceof Date) || date.getFullYear() !== yearInCalendar) continue;
        const day = days.get(dayKey(date));
        if (day) addNoteToCells(day.cells, text);
      }
    }
  }

  const currentNotes = withRetry(() => calRange.getNotes(), 'getNotes');
  if (JSON.stringify(currentNotes) !== JSON.stringify(calNotes)) {
    withRetry(() => calRange.setNotes(calNotes), 'setNotes');
  }
}

function withRetry(fn, label = '', attempts = 5) {
  for (let i = 0; i < attempts; i++) {
    try {
      return fn();
    } catch (e) {
      console.warn(`${label}: спроба ${i + 1} невдала — ${e.message}`);
      if (i === attempts - 1) throw e;
      Utilities.sleep(Math.min(2 ** i * 2000, 30000) + Math.random() * 1000);
    }
  }
}

function startOfDay(d) {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

function dayKey(d) {
  return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();
}
