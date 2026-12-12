import {test} from 'node:test';
import assert from 'node:assert/strict';
import {paidAllowed} from './paidAi.ts';

test('paid AI is open to everyone until owners are named', () => {
  delete process.env.MUSEO_PAID_AI_EMAILS;
  assert.equal(paidAllowed({email:'anyone@example.com'}), true);
});

test('named owners may spend paid AI, others may not', () => {
  process.env.MUSEO_PAID_AI_EMAILS = ' Owner@Example.com , second@example.com';
  assert.equal(paidAllowed({email:'owner@example.com'}), true);
  assert.equal(paidAllowed({email:'SECOND@example.com'}), true);
  assert.equal(paidAllowed({email:'visitor@example.com'}), false);
  delete process.env.MUSEO_PAID_AI_EMAILS;
});
