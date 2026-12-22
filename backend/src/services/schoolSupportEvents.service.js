const staffClients = new Set();

function send(client, event) {
  if (client.destroyed || client.writableEnded) {
    staffClients.delete(client);
    return;
  }
  try {
    client.write(`data: ${JSON.stringify(event)}\n\n`);
    if (typeof client.flush === 'function') client.flush();
  } catch {
    staffClients.delete(client);
  }
}

function addStaffClient(res) {
  staffClients.add(res);
  res.write(`data: ${JSON.stringify({ type: 'connected', at: new Date().toISOString() })}\n\n`);
  const heartbeat = setInterval(() => {
    if (res.destroyed || res.writableEnded) {
      clearInterval(heartbeat);
      staffClients.delete(res);
      return;
    }
    res.write(': heartbeat\n\n');
    if (typeof res.flush === 'function') res.flush();
  }, 25000);
  res.on('close', () => {
    clearInterval(heartbeat);
    staffClients.delete(res);
  });
}

function publishToStaff(event) {
  for (const client of staffClients) send(client, event);
}

module.exports = { addStaffClient, publishToStaff };
