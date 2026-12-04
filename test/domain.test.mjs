import {test} from 'node:test';
import assert from 'node:assert/strict';
import {record,counts} from '../src/domain.ts';
test('Sara moves from pending to followed without changing returns',()=>{
 const rows=record([],{id:'sara',channel:'Email',note:' Sent manually '});
 assert.equal(rows[0].note,'Sent manually');
 assert.deepEqual(counts(rows),{pending:2,followed:1,returned:1});
 assert.equal(record(rows,rows[0]),rows);
});
test('Blank notes never record follow-ups',()=>{
 assert.deepEqual(record([],{id:'sara',channel:'Email',note:' '}),[]);
});