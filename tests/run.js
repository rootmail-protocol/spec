'use strict';

// Runs vectors.json against a JavaScript resolver with ona-resolve's
// interface: parseAddress, parseRecord and resolve(address, {lookupTxt}).
//   node tests/run.js <path to the resolver>
const assert = require('node:assert/strict');
const path = require('node:path');
const vectors = require('./vectors.json');

if (!process.argv[2]) {
  console.error('Usage: node tests/run.js <path to the resolver>');
  process.exit(2);
}
const {parseAddress, parseRecord, resolve} = require(path.resolve(process.argv[2]));

let failed = 0, count = 0;
async function check(what, run) {
  count++;
  try {
    await run();
  } catch (e) {
    failed++;
    console.log(`FAILED  ${what}\n${e.message}\n`);
  }
}
// Compares only the fields the test case gives
const pick = (from, like) => Object.fromEntries(Object.keys(like).map(k => [k, from[k]]));

(async () => {
  for (const {input, expect} of vectors.addresses) {
    await check(`address "${input}"`, () => {
      if (!expect) return assert.throws(() => parseAddress(input));
      assert.deepEqual(pick(parseAddress(input), expect), expect);
    });
  }
  for (const {about, value, expect} of vectors.records) {
    await check(`record: ${about}`, () => {
      const got = parseRecord(value);
      if (!expect) return assert.equal(got, null);
      assert.ok(got, 'the record was not accepted');
      assert.deepEqual(pick(got, expect), expect);
    });
  }
  for (const {about, address, answers, expect} of vectors.resolve) {
    await check(`resolve: ${about}`, async () => {
      const lookupTxt = async owner => {
        const a = answers[owner] || {txt: []};
        if (a === 'unreachable') throw new Error('no answer');
        return {values: a.txt, authenticated: a.validated !== false, rcode: a.rcode || 'NOERROR'};
      };
      assert.deepEqual(pick(await resolve(address, {lookupTxt}), expect), expect);
    });
  }
  console.log(`${count - failed} of ${count} test cases passed`);
  process.exitCode = failed ? 1 : 0;
})();
