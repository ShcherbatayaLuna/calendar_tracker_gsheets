function clearStatusCheckboxes() {
  const sheet = SpreadsheetApp.getActive().getSheetByName('Calendar');
  if (!sheet) return;

  withRetry(() => sheet.getRange('AD6:AD15').uncheck());
}
