/**
 * Optional Instant-Push Webhook for JobsForGeeks (jobsforgeeks.in)
 * ---------------------------------------------------------------
 * Paste this into your Google Sheet -> Extensions -> Apps Script.
 *
 * Set Script Properties (Project Settings -> Script Properties):
 *   SUPABASE_SYNC_URL = https://YOUR-PROJECT-REF.supabase.co/functions/v1/sheet-sync
 *   SHEET_SYNC_SECRET = your-long-random-secret (same as Supabase secret)
 *
 * Add an installable trigger:
 *   Triggers -> Add Trigger -> pushJobsToSupabase -> From spreadsheet -> On change
 *
 * Every time your crawler inserts/updates rows in the sheet, Supabase Postgres
 * updates within seconds — without waiting for the 2-hour GitHub Actions cron!
 */
function pushJobsToSupabase() {
  var props = PropertiesService.getScriptProperties();
  var url = props.getProperty('SUPABASE_SYNC_URL');
  var secret = props.getProperty('SHEET_SYNC_SECRET');
  if (!url || !secret) {
    throw new Error('Set SUPABASE_SYNC_URL and SHEET_SYNC_SECRET in Script Properties.');
  }

  var res = UrlFetchApp.fetch(url, {
    method: 'post',
    contentType: 'application/json',
    headers: {
      Authorization: 'Bearer ' + secret,
    },
    muteHttpExceptions: true,
  });

  Logger.log('sheet-sync HTTP ' + res.getResponseCode() + ': ' + res.getContentText());
}
