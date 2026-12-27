import mongoose from 'mongoose';

// Settings held once for the whole platform, never per company. Companies can read them but no
// company route changes them; the platform's operators change them in the database.
const platformSettingSchema = new mongoose.Schema(
  {
    key: { type: String, required: true, unique: true },
    value: { type: mongoose.Schema.Types.Mixed, required: true },
  },
  { timestamps: true }
);

export const PlatformSetting = mongoose.model('PlatformSetting', platformSettingSchema);
