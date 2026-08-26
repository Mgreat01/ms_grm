const test = require('node:test');
const assert = require('node:assert/strict');
const { buildSlotDate } = require('../src/scheduler');

test('buildSlotDate applique l heure de début de la disponibilité', () => {
  const date = buildSlotDate(new Date(2026, 8, 10), '09:30');

  assert.equal(date.getFullYear(), 2026);
  assert.equal(date.getMonth(), 8);
  assert.equal(date.getDate(), 10);
  assert.equal(date.getHours(), 9);
  assert.equal(date.getMinutes(), 30);
});
