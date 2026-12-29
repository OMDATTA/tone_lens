import assert from 'node:assert/strict';
import { omit } from '../public/experiment.mjs';
assert.equal(omit('Wonderful, wonderful news!', 'wonderful'), 'news !');
assert.equal(omit('I love it when it rains', 'it when'), 'i love it rains');
assert.equal(omit('I don’t agree', "don't"), 'i agree');
assert.equal(omit('Great!', 'great'), '!');
assert.equal(omit('hello', 'hello'), '');
assert.equal(omit('scar car caring', 'car'), 'scar caring');
console.log('Term removal tests passed');
