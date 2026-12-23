const mongoose = require('mongoose');

const messageSchema = new mongoose.Schema({
  authorType: { type: String, enum: ['school', 'staff'], required: true },
  authorName: { type: String, required: true, maxlength: 120 },
  staffUser: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  attachmentId: { type: mongoose.Schema.Types.ObjectId, default: null },
  requestsClosure: { type: Boolean, default: false },
  text: { type: String, required: true, maxlength: 5000 },
}, { timestamps: true });

const attachmentSchema = new mongoose.Schema({
  name: String, url: String, path: String,
  storage: { type: String, enum: ['supabase', 'local', 'database'], default: 'local' },
  mimeType: String, size: Number,
}, { timestamps: true });

const ticketSchema = new mongoose.Schema({
  number: { type: String, required: true, unique: true, index: true },
  school: { type: mongoose.Schema.Types.ObjectId, ref: 'School', required: true, index: true },
  account: { type: mongoose.Schema.Types.ObjectId, ref: 'SchoolPortalAccount', required: true },
  subject: { type: String, required: true, trim: true, maxlength: 180 },
  product: { type: String, default: 'GestorWeb' },
  module: { type: String, required: true, trim: true, maxlength: 120 },
  category: { type: String, enum: ['duvida', 'problema', 'solicitacao'], default: 'duvida' },
  // Marca a entrada na fila FIFO; atualizada quando a escola reabre um chamado aguardando resposta.
  queueEnteredAt: { type: Date, default: Date.now, index: true },
  status: { type: String, enum: ['aberto', 'em_atendimento', 'aguardando_escola', 'resolvido'], default: 'aberto', index: true },
  assignedTo: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null, index: true },
  archivedAt: { type: Date, default: null, index: true },
  archivedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  messages: { type: [messageSchema], default: [] },
  attachments: { type: [attachmentSchema], default: [] },
  attachmentsPurgePending: { type: Boolean, default: false },
  attachmentsPurgedAt: { type: Date, default: null },
  lastSchoolReplyAt: { type: Date, default: null },
  lastStaffReplyAt: { type: Date, default: null },
  resolvedAt: { type: Date, default: null },
  resolvedBy: { type: String, enum: ['staff', 'school'], default: null },
  closureRequestedAt: { type: Date, default: null, index: true },
  closureRequestedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
}, { timestamps: true });

ticketSchema.index({ school: 1, updatedAt: -1 });
ticketSchema.index({ status: 1, queueEnteredAt: 1, createdAt: 1 });
ticketSchema.index({ status: 1, updatedAt: -1 });
ticketSchema.index({ status: 1, resolvedAt: 1, attachmentsPurgePending: 1 });
ticketSchema.index({ school: 1, status: 1, archivedAt: 1 });

module.exports = mongoose.model('SchoolSupportTicket', ticketSchema);
