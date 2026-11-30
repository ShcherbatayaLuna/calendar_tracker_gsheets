function insertStatusCheckboxes() {
  const sheet = SpreadsheetApp.getActive().getSheetByName('Calendar');
  if (!sheet) return;

  const abValues = withRetry(() => sheet.getRange('AB6:AC15').getValues());
  const adRange = sheet.getRange('AD6:AD15');

  const checkbox = SpreadsheetApp.newDataValidation().requireCheckbox().build();
  const rules = [];
  const values = [];

  for (const [ab, ac] of abValues) {
    const hasData = Boolean(ab || ac); // AB або AC не порожні
    rules.push([hasData ? checkbox : null]); // null = прибрати чекбокс
    values.push([hasData ? false : '']);     // пустий чекбокс або порожня клітинка
  }

  withRetry(() => {
    adRange.setDataValidations(rules);
    adRange.setValues(values);
  });
}
