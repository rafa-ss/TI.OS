const staffClients = new Set();
const schoolClients = new Set();

function send(client, event) {
  const res = client.res;
  if (res.destroyed || res.writableEnded) {
    client.clients.delete(client);
    return;
  }
  try {
    res.write(`data: ${JSON.stringify(event)}\n\n`);
    if (typeof res.flush === 'function') res.flush();
  } catch {
    client.clients.delete(client);
  }
}

function addClient(clients, res, identity = {}) {
  const client = { res, clients, ...identity };
  clients.add(client);
  send(client, { type: 'connected', at: new Date().toISOString() });
  const heartbeat = setInterval(() => {
    if (res.destroyed || res.writableEnded) {
      clearInterval(heartbeat);
      clients.delete(client);
      return;
    }
    res.write(': heartbeat\n\n');
    if (typeof res.flush === 'function') res.flush();
  }, 20000);
  res.on('close', () => {
    clearInterval(heartbeat);
    clients.delete(client);
  });
}

function addStaffClient(res, user) {
  addClient(staffClients, res, { userId: user._id.toString(), role: user.role });
}

function addSchoolClient(res, schoolId) {
  addClient(schoolClients, res, { schoolId: String(schoolId) });
}

function publishToStaff(event) {
  const assignee = event.assignedTo?._id?.toString() || event.assignedTo?.toString() || null;
  for (const client of staffClients) {
    const canSee = ['admin', 'superadmin'].includes(client.role) || !assignee || assignee === client.userId;
    if (canSee) send(client, event);
    else send(client, { type: 'ticket.removed', ticketId: event.ticketId });
  }
}

function publishToSchool(schoolId, event) {
  if (!schoolId) return;
  const targetSchoolId = String(schoolId?._id || schoolId);
  for (const client of schoolClients) {
    if (client.schoolId === targetSchoolId) send(client, event);
  }
}

module.exports = { addStaffClient, addSchoolClient, publishToStaff, publishToSchool };
