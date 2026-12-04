import assert from 'node:assert/strict';
import {test} from 'node:test';
import {localizedMarkup} from '../src/i18n.mjs';
import {queueMarkup} from '../src/queue.mjs';
import {leads} from '../src/domain.ts';
import {filterActivityRows} from '../src/activity.mjs';
test('Persian queue keeps action and form values stable and preserves a user note',()=>{
 const html=queueMarkup({leads,selected:leads[0],rows:[{id:'sara',channel:'Email',note:'Purchased',status:'Awaiting reply'}],filter:'Followed up',logging:false,apiMode:true});
 const persian=localizedMarkup(html,'fa');
 assert.ok(persian.includes('Followed up')&&persian.includes('data-action="filter:Followed up"'));
 assert.ok(persian.includes('<span data-no-i18n>Purchased</span>'));
 assert.ok(persian.includes('data-choice="Purchased"'));assert.notEqual(persian,html);assert.equal(localizedMarkup(html,'en'),html);
 assert.deepEqual(filterActivityRows([{known:'Sara Ahmadi',type:'Cart events',recent:true}],'سارا','All event types','Last 7 days'),[true]);
});

test('Persian chart uses Solar Hijri dates and anchors hover text inside its right edge',()=>{
 const sample='<g data-trend-label><text data-trend-date x="12" y="34">DEC 3</text><text data-trend-count x="12" y="52">9 followed up / 1 returned</text></g><span>Nov 27 &ndash; Dec 3</span>';
 const fa=localizedMarkup(sample,'fa');
 assert.match(fa,/data-trend-date x="141" y="34">۱۲ آذر/);
 assert.match(fa,/data-trend-count x="141"/);assert.match(fa,/۶ آذر &ndash; ۱۲ آذر/);assert.equal(localizedMarkup(sample,'en'),sample);
});
