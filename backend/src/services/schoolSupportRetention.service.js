const fs = require('fs');
const path = require('path');
const SchoolSupportTicket = require('../models/SchoolSupportTicket');
const SchoolSupportAttachment = require('../models/SchoolSupportAttachment');
const getSupabase = require('../config/supabase');
const env = require('../config/env');
const logger = require('../utils/logger');
const supportEvents = require('./schoolSupportEvents.service');
const { ensurePrimaryUploadDir } = require('../utils/uploadPaths');

const RETENTION_DAYS = 30;
const RETENTION_MS = RETENTION_DAYS * 24 * 60 * 60 * 1000;
const SWEEP_INTERVAL_MS = 6 * 60 * 60 * 1000;
const BATCH_SIZE = 100;
const PRIVATE_UPLOAD_DIR = path.resolve(ensurePrimaryUploadDir(), '..', 'school-support-private');
let running = false;
let timer = null;
let legacyResolutionDatesBackfilled = false;

async function deleteStoredFiles(attachments, ticketId) {
  const databaseIds = [];
  for (const attachment of attachments) {
    if (attachment.storage === 'database') {
      if (attachment.path) databaseIds.push(attachment.path);
      continue;
    }
    if (attachment.storage === 'supabase') {
      if (!attachment.path) continue;
      const supabase = getSupabase();
      if (!supabase) throw new Error('Supabase não está configurado para apagar um anexo legado.');
      const { error } = await supabase.storage.from(env.SUPABASE_BUCKET).remove([attachment.path]);
      if (error) throw new Error(`Falha ao apagar anexo do Supabase: ${error.message}`);
      continue;
    }
    if (attachment.path) {
      const resolved = path.resolve(attachment.path);
      const privateRoot = `${PRIVATE_UPLOAD_DIR}${path.sep}`;
      if (!resolved.startsWith(privateRoot)) {
        logger.warn(`[school-support-retention] caminho local fora da pasta privada ignorado (chamado ${ticketId}).`);
        continue;
      }
      try { await fs.promises.unlink(resolved); }
      catch (error) { if (error.code !== 'ENOENT') throw error; }
    }
  }
  if (databaseIds.length) {
    await SchoolSupportAttachment.deleteMany({ ticket: ticketId, _id: { $in: databaseIds } });
  }
}

function publishAttachmentExpiry(ticket) {
  const event = {
    type: 'ticket.updated', ticketId: String(ticket._id), number: ticket.number,
    status: ticket.status, assignedTo: ticket.assignedTo, reason: 'attachment-expired',
  };
  supportEvents.publishToStaff(event);
  if (ticket.school) supportEvents.publishToSchool(ticket.school, event);
}

async function purgeTicketAttachments(ticket) {
  const attachments = ticket.attachments || [];
  if (!attachments.length) {
    const result = await SchoolSupportTicket.updateOne(
      { _id: ticket._id, attachmentsPurgePending: true },
      { $set: { attachmentsPurgePending: false, attachmentsPurgedAt: new Date() } }
    );
    if (result.modifiedCount) publishAttachmentExpiry(ticket);
    return;
  }

  // Deletion is idempotent: if a process stops partway through, the pending flag
  // makes the next sweep retry the remaining storage removals.
  await deleteStoredFiles(attachments, ticket._id);

  const namesById = new Map(attachments.map((file) => [String(file._id), file.name || 'arquivo']));
  const update = {
    $pull: { attachments: { _id: { $in: [...namesById.keys()] } } },
    $set: { attachmentsPurgePending: false, attachmentsPurgedAt: new Date() },
  };
  for (let index = 0; index < (ticket.messages || []).length; index += 1) {
    const message = ticket.messages[index];
    const attachmentId = message.attachmentId && String(message.attachmentId);
    if (!attachmentId || !namesById.has(attachmentId)) continue;
    update.$set[`messages.${index}.text`] = `Anexo removido após 30 dias: ${namesById.get(attachmentId)}`;
    update.$set[`messages.${index}.attachmentId`] = null;
  }
  const result = await SchoolSupportTicket.updateOne({ _id: ticket._id, attachmentsPurgePending: true }, update);
  if (result.modifiedCount) publishAttachmentExpiry(ticket);
}

async function backfillLegacyResolutionDates(now) {
  if (legacyResolutionDatesBackfilled) return;
  while (true) {
    const legacy = await SchoolSupportTicket.find({
      status: 'resolvido', resolvedAt: null, 'attachments.0': { $exists: true },
    }).select('_id updatedAt').limit(BATCH_SIZE).lean();
    if (!legacy.length) break;
    await SchoolSupportTicket.bulkWrite(legacy.map((ticket) => ({
      updateOne: {
        filter: { _id: ticket._id, status: 'resolvido', resolvedAt: null },
        update: { $set: { resolvedAt: ticket.updatedAt || now } },
      },
    })));
  }
  legacyResolutionDatesBackfilled = true;
}

async function runRetentionSweep(now = new Date()) {
  if (running) return { skipped: true };
  running = true;
  let purged = 0;
  try {
    await backfillLegacyResolutionDates(now);
    const cutoff = new Date(now.getTime() - RETENTION_MS);
    const pending = await SchoolSupportTicket.find({ attachmentsPurgePending: true })
      .select('_id number school status assignedTo attachments messages attachmentsPurgePending')
      .limit(BATCH_SIZE)
      .lean();
    for (const ticket of pending) {
      await purgeTicketAttachments(ticket);
      purged += 1;
    }

    const expired = await SchoolSupportTicket.find({
      status: 'resolvido',
      resolvedAt: { $lte: cutoff },
      attachmentsPurgePending: { $ne: true },
      'attachments.0': { $exists: true },
    }).select('_id resolvedAt').sort({ resolvedAt: 1 }).limit(BATCH_SIZE).lean();

    for (const candidate of expired) {
      const claimed = await SchoolSupportTicket.findOneAndUpdate(
        {
          _id: candidate._id,
          status: 'resolvido',
          resolvedAt: candidate.resolvedAt,
          attachmentsPurgePending: { $ne: true },
          'attachments.0': { $exists: true },
        },
        { $set: { attachmentsPurgePending: true } },
        { new: true }
      ).select('_id number school status assignedTo attachments messages attachmentsPurgePending').lean();
      if (!claimed) continue;
      await purgeTicketAttachments(claimed);
      purged += 1;
    }
    if (purged) logger.info(`[school-support-retention] anexos de ${purged} chamado(s) expirado(s) foram apagados.`);
    return { purged };
  } finally {
    running = false;
  }
}

function startSchoolSupportRetention() {
  if (timer) return;
  const runSafely = () => runRetentionSweep().catch((error) => {
    logger.error(`[school-support-retention] falha na limpeza de anexos: ${error.message}`);
  });
  runSafely();
  timer = setInterval(runSafely, SWEEP_INTERVAL_MS);
  timer.unref?.();
}

module.exports = { RETENTION_DAYS, runRetentionSweep, startSchoolSupportRetention };
