const mongoose = require('mongoose');

const schoolSupportAttachmentSchema = new mongoose.Schema({
  ticket: { type: mongoose.Schema.Types.ObjectId, ref: 'SchoolSupportTicket', required: true, index: true },
  name: { type: String, required: true, maxlength: 180 },
  mimeType: { type: String, required: true },
  size: { type: Number, required: true },
  data: { type: Buffer, required: true, select: false },
}, { timestamps: true, versionKey: false, collection: 'school_support_attachments' });

module.exports = mongoose.models.SchoolSupportAttachment
  || mongoose.model('SchoolSupportAttachment', schoolSupportAttachmentSchema);
