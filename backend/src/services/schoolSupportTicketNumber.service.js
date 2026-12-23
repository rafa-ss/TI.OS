const Counter = require('../models/Counter');
const SchoolSupportTicket = require('../models/SchoolSupportTicket');
const AppError = require('../utils/AppError');

const counterId = (year) => `school_support_ticket_${year}`;

function getSaoPauloYear(date = new Date()) {
  const year = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
  }).format(date);
  return Number(year);
}

function formatTicketNumber(sequence, year) {
  return `${String(sequence).padStart(4, '0')}/${year}`;
}

function parseTicketNumber(value) {
  const match = String(value || '').trim().match(/^(\d{4})\/(\d{4})$/);
  if (!match) return null;
  return { sequence: Number(match[1]), year: Number(match[2]) };
}

async function syncCounterToExisting(year) {
  const legacyNumbers = await SchoolSupportTicket.find({
    number: { $regex: `^\\d{4}/${year}$` },
  }).select('number').lean();
  let max = 0;
  for (const ticket of legacyNumbers) {
    const parsed = parseTicketNumber(ticket.number);
    if (parsed?.year === year && parsed.sequence > max) max = parsed.sequence;
  }
  if (max > 0) {
    try {
      await Counter.findByIdAndUpdate(counterId(year), { $max: { seq: max } }, { upsert: true, new: true });
    } catch (error) {
      if (error?.code !== 11000) throw error;
      await Counter.findByIdAndUpdate(counterId(year), { $max: { seq: max } }, { new: true, upsert: false });
    }
  }
}

async function incrementCounter(year) {
  try {
    return await Counter.next(counterId(year));
  } catch (error) {
    // Concurrent first-time upserts may race on the counter's unique _id.
    if (error?.code !== 11000) throw error;
    const updated = await Counter.findByIdAndUpdate(
      counterId(year),
      { $inc: { seq: 1 } },
      { new: true, upsert: false }
    ).lean();
    if (!updated) throw error;
    return updated.seq;
  }
}

async function nextTicketNumber(year = getSaoPauloYear()) {
  // When all test/support tickets have been removed, reset the annual sequence
  // even if the independent Counter collection was not included in that cleanup.
  const ticketCount = await SchoolSupportTicket.countDocuments({});
  if (ticketCount === 0) await Counter.deleteMany({ _id: { $regex: /^school_support_ticket_/ } });

  await syncCounterToExisting(year);
  const sequence = await incrementCounter(year);
  if (sequence > 9999) {
    throw new AppError(`O limite de 9.999 chamados para ${year} foi atingido.`, 409);
  }
  return formatTicketNumber(sequence, year);
}

async function createTicketWithNextNumber(ticketData, maxAttempts = 10) {
  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    const number = await nextTicketNumber();
    try {
      const ticket = await SchoolSupportTicket.create({ ...ticketData, number });
      return { ticket, number };
    } catch (error) {
      // If multiple instances raced while resetting an empty test dataset,
      // the unique ticket number index rejects the duplicate; reserve another.
      const duplicateNumber = error?.code === 11000
        && (error?.keyPattern?.number || error?.keyValue?.number);
      if (!duplicateNumber) throw error;
    }
  }
  throw new AppError('Não foi possível reservar um número único para o chamado. Tente novamente.', 503);
}

module.exports = {
  counterId,
  getSaoPauloYear,
  formatTicketNumber,
  parseTicketNumber,
  syncCounterToExisting,
  nextTicketNumber,
  createTicketWithNextNumber,
};
