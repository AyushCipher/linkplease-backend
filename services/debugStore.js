// Temporary in-memory ring buffer for diagnosing the deployed signature
// mismatch without needing to read Render's log dashboard by hand. Not
// meant to be a permanent feature -- remove once the mismatch is found.
const MAX_ENTRIES = 10;
const sigFailures = [];

function recordSigFailure(entry) {
  sigFailures.unshift({ at: new Date().toISOString(), ...entry });
  if (sigFailures.length > MAX_ENTRIES) sigFailures.length = MAX_ENTRIES;
}

function getSigFailures() {
  return sigFailures;
}

module.exports = { recordSigFailure, getSigFailures };
