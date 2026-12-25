const { createHash } = require('node:crypto');

// Handle only explicitly labelled requests, before a pending address or search prompt.
function parseRequest(text) {
  const current = /^New order request #((?:WA-\d{6}-[A-F0-9]{16}))(?:\r?\n|$)/i.exec(text);
  const legacy = /^Hello PASALHO, please confirm stock and prices for these items:\r?\n- /i.test(text);
  if (!current && !legacy) return null;
  const reference = current ? current[1].toUpperCase() : null;
  return { reference, description: text.replace(/\r\n/g, '\n') };
}

async function receiveRequest(db, retailerId, request) {
  // Unique ticketNumber plus a transaction-aware Prisma client makes retries safe.
  const { reference, description } = request;
  const identity = reference || description;
  const ticketNumber = 'REQUEST-' + createHash('sha256')
    .update(JSON.stringify([retailerId, identity])).digest('hex').slice(0, 32);
  const ticket = await db.commerceSupportTicket.upsert({
    where: { ticketNumber },
    create: {
      ticketNumber, retailerId, description, priority: 'HIGH',
      subject: 'PASALHO basket ' + (reference || '• manual review'),
    },
    update: {},
    select: { description: true, status: true },
  });
  const label = reference || 'Your basket';
  if (ticket.description !== description) {
    return label + ' already has different details. These changes were not applied. Please contact staff before ordering again.';
  }
  if (['RESOLVED', 'CLOSED'].includes(ticket.status)) {
    return label + ' was already reviewed. No new order was created. Type support if you need help.';
  }
  return label + ' is awaiting staff review. Please wait for confirmation of stock, final price and delivery. This is not a confirmed order.';
}
module.exports = { parseRequest, receiveRequest };
