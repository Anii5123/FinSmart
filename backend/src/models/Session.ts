import { Schema, model, Document, Types } from 'mongoose';

export interface IDevice {
  deviceId: string;
  os: string;
  browser: string;
  ipAddress: string;
  lastActive: Date;
  isTrusted: boolean;
}

export interface IUserSession extends Document {
  userId: Types.ObjectId;
  refreshTokenHash: string;
  device: IDevice;
  isValid: boolean;
  expiresAt: Date;
  createdAt: Date;
}

const DeviceSchema = new Schema<IDevice>({
  deviceId: { type: String, required: true },
  os: { type: String, required: true },
  browser: { type: String, required: true },
  ipAddress: { type: String, required: true },
  lastActive: { type: Date, default: Date.now },
  isTrusted: { type: Boolean, default: false }
});

const UserSessionSchema = new Schema<IUserSession>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    refreshTokenHash: { type: String, required: true, index: true },
    device: { type: DeviceSchema, required: true },
    isValid: { type: Boolean, default: true },
    expiresAt: { type: Date, required: true }
  },
  { timestamps: true }
);

// TTL index to automatically purge expired sessions from MongoDB
UserSessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const UserSession = model<IUserSession>('UserSession', UserSessionSchema);
