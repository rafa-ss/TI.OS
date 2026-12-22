const staffClients = new Set();

function send(client, event) {
  const res = client.res;
  if (res.destroyed || res.writableEnded) {
    staffClients.delete(client);
    return;
  }
  try {
    res.write(`data: ${JSON.stringify(event)}\n\n`);
    if (typeof res.flush === 'function') res.flush();
  } catch {
    staffClients.delete(client);
  }
}

function addStaffClient(res, user) {
  const client = { res, userId: user._id.toString(), role: user.role };
  staffClients.add(client);
  res.write(`data: ${JSON.stringify({ type: 'connected', at: new Date().toISOString() })}\n\n`);
  const heartbeat = setInterval(() => {
    if (res.destroyed || res.writableEnded) {
      clearInterval(heartbeat);
      staffClients.delete(client);
      return;
    }
    res.write(': heartbeat\n\n');
    if (typeof res.flush === 'function') res.flush();
  }, 25000);
  res.on('close', () => {
    clearInterval(heartbeat);
    staffClients.delete(client);
  });
}

function publishToStaff(event) {
  const assignee = event.assignedTo?._id?.toString() || event.assignedTo?.toString() || null;
  for (const client of staffClients) {
    const canSee = client.role === 'admin' || !assignee || assignee === client.userId;
    if (canSee) send(client, event);
    else send(client, { type: 'ticket.removed', ticketId: event.ticketId });
  }
}

module.exports = { addStaffClient, publishToStaff };
