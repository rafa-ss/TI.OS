const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const ROLES = ['superadmin', 'admin', 'tecnico', 'atendente'];
const SUPER_ADMIN_EMAIL = 'rafasantos.tec@gmail.com';

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      index: true,
    },
    password: { type: String, required: true, minlength: 6, select: false },
    role: { type: String, enum: ROLES, default: 'atendente', index: true },
    permissions: { type: [String], default: [] },
    active: { type: Boolean, default: true, index: true },
    phone: { type: String, default: '' },
    avatarUrl: { type: String, default: '' },
    avatarMeta: { type: mongoose.Schema.Types.Mixed, default: null }, // metadados pra deletar do storage
    lastLoginAt: { type: Date },
    lastSeenAt: { type: Date }, // ping de presença para status online/offline
  },
  { timestamps: true }
);

userSchema.pre('save', async function (next) {
  const isDesignatedSuperAdmin = String(this.email || '').toLowerCase() === SUPER_ADMIN_EMAIL;
  if (isDesignatedSuperAdmin) this.role = 'superadmin';
  else if (this.role === 'superadmin') return next(new Error('O perfil Super Admin é reservado à conta designada.'));
  if (!this.isModified('password')) return next();
  try {
    this.password = await bcrypt.hash(this.password, 10);
    next();
  } catch (err) { next(err); }
});

userSchema.methods.comparePassword = function (plain) {
  return bcrypt.compare(plain, this.password);
};

userSchema.methods.toJSON = function () {
  const obj = this.toObject();
  delete obj.password;
  delete obj.__v;
  return obj;
};

userSchema.statics.ROLES = ROLES;

module.exports = mongoose.model('User', userSchema);
