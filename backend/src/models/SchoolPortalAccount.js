const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const accountSchema = new mongoose.Schema({
  school: { type: mongoose.Schema.Types.ObjectId, ref: 'School', required: true, unique: true, index: true },
  inep: { type: String, required: true, unique: true, index: true },
  fullName: { type: String, required: true, trim: true, maxlength: 120 },
  phone: { type: String, required: true, trim: true, maxlength: 30 },
  position: { type: String, default: '', trim: true, maxlength: 100 },
  password: { type: String, default: '', select: false },
  status: { type: String, enum: ['pending_review', 'pending_activation', 'active', 'rejected', 'blocked'], default: 'pending_review', index: true },
  blockedFromStatus: { type: String, enum: ['pending_review', 'pending_activation', 'active'], default: null },
  sessionVersion: { type: Number, default: 0 },
  activationCodeHash: { type: String, default: '', select: false },
  activationCodeExpiresAt: { type: Date, default: null },
  activationAttempts: { type: Number, default: 0 },
  reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  reviewedAt: { type: Date, default: null },
  lastLoginAt: { type: Date, default: null },
}, { timestamps: true });

accountSchema.pre('save', async function hashSecrets(next) {
  try {
    if (this.isModified('password') && this.password) this.password = await bcrypt.hash(this.password, 12);
    if (this.isModified('activationCodeHash') && this.activationCodeHash && !this.activationCodeHash.startsWith('$2')) {
      this.activationCodeHash = await bcrypt.hash(this.activationCodeHash, 10);
    }
    next();
  } catch (error) { next(error); }
});

accountSchema.methods.comparePassword = function comparePassword(value) { return bcrypt.compare(value, this.password); };
accountSchema.methods.compareActivationCode = function compareActivationCode(value) { return bcrypt.compare(value, this.activationCodeHash); };

module.exports = mongoose.model('SchoolPortalAccount', accountSchema);
