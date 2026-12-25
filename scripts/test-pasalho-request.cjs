const test = require('node:test');
const assert = require('node:assert/strict');
const { parseRequest, receiveRequest } = require('../src/services/pasalhoRequest');

const draft = 'New order request #WA-261225-0123456789ABCDEF\n\nItems:\n1 x Rice - Rs. 20 [SKU:R01]';
test('requests are identifiable and ordinary chat remains separate', () => {
  assert.equal(parseRequest('search milk'), null);
  assert.equal(parseRequest('menu'), null);
  assert.equal(parseRequest(draft).reference, 'WA-261225-0123456789ABCDEF');
  assert.ok(parseRequest('Hello PASALHO, please confirm stock and prices for these items:\n- 1 × Rice'));
});
test('one review per sender and reference, with no duplicate sale or overwrites', async () => {
  const records = new Map();
  const db = {commerceSupportTicket:{upsert:async ({where,create,update}) => {
    assert.deepEqual(update,{});
    if (!records.has(where.ticketNumber)) records.set(where.ticketNumber,{...create, status:'OPEN'});
    return records.get(where.ticketNumber);
  }}};
  const submit = (sender, body) => receiveRequest(db,sender,parseRequest(body));
  assert.match(await submit('first',draft), /awaiting staff review/);
  await submit('first',draft);
  assert.equal(records.size,1);
  assert.match(await submit('first',draft.replace('1 x','2 x')), /not applied/);
  assert.equal([...records.values()][0].description,draft);
  await submit('second',draft);
  assert.equal(records.size,2);
  [...records.values()][0].status='RESOLVED';
  assert.match(await submit('first',draft), /already reviewed/);
});
