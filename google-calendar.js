/**
 * The Google API client this module uses: `auth` (OAuth2 clients, fromJSON)
 * and the `calendar` service factory.
 *
 * It comes from @googleapis/calendar, Google's standalone package for just the
 * Calendar API, instead of the all-in-one `googleapis` package. `googleapis`
 * loads every API it ships (over 300) as soon as it is required, which takes
 * several seconds on a Raspberry Pi, and much longer from an SD card while
 * other services are starting at boot. MagicMirror loads node helpers one at a
 * time before its server starts listening, so that delay holds up the whole
 * mirror. The googleapis README recommends this switch "if you need to reduce
 * startup times".
 */

function loadClient() {
  try {
    require.resolve("@googleapis/calendar");
  } catch (notInstalled) {
    return loadLegacyClient(notInstalled);
  }
  // Installed: load it normally, so a broken install reports its real error.
  return require("@googleapis/calendar");
}

/**
 * Fallback for an install that pulled this version without re-running
 * `npm install`: it still has `googleapis` but not @googleapis/calendar.
 * Both packages expose the same `auth` and `calendar` interfaces, so keep
 * working on the old one until the next `npm install` replaces it.
 *
 * @param {Error} notInstalled the error from resolving @googleapis/calendar
 * @returns {{auth: object, calendar: Function}}
 */
function loadLegacyClient(notInstalled) {
  let google;
  try {
    ({ google } = require("googleapis"));
  } catch (err) {
    // Neither package is there: report the one this module actually needs.
    throw notInstalled;
  }
  return { auth: google.auth, calendar: google.calendar };
}

const { auth, calendar } = loadClient();

module.exports = { auth, calendar };
