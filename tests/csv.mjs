import {parseCSV,csvCell} from '../public/csv.mjs';
import assert from 'node:assert/strict';
assert.deepEqual(parseCSV('id,text\r\n1,"Hello, ""Joe""!"\r\n2,"a\nb"'),['Hello, "Joe"!','a b']);
assert.throws(()=>parseCSV('id\n1'));
assert.throws(()=>parseCSV('text\n"unfinished'));
assert.equal(csvCell('=2+3'),'"\'=2+3"');
console.log('CSV checks passed');
