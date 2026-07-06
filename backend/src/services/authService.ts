import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import speakeasy from 'speakeasy';
import crypto from 'crypto';
import { User, IUser } from '../models/User';
import { UserSession } from '../models/Session';
import { AuditLog } from '../models/AuditLog';
import { logger } from '../config/logger';

const JWT_SECRET = process.env.JWT_SECRET || 'fallback-secret-key';

export class AuthService {
  /**
   * Register a new user
   */
  public static async register(name: string, email: string, password: string): Promise<IUser> {
    const existingUser = await User.findOne({ email });
    if (existingUser) {
      throw new Error('User already exists with this email');
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const user = new User({
      name,
      email,
      passwordHash,
      isVerified: true // Auto-verify for setup convenience
    });

    await user.save();
    
    logger.info(`User registered successfully: ${email}`);
    return user;
  }

  /**
   * Process initial login check. Returns tokens OR flags that 2FA verification is required.
   */
  public static async login(
    email: string,
    password: string,
    deviceInfo: { deviceId: string; os: string; browser: string; ipAddress: string }
  ): Promise<{ user: IUser; require2FA: boolean; tokens?: { accessToken: string; refreshToken: string } }> {
    const user = await User.findOne({ email });
    if (!user) {
      throw new Error('Invalid email or password');
    }

    const matches = await bcrypt.compare(password, user.passwordHash);
    if (!matches) {
      // Record failure audit log
      await AuditLog.create({
        userId: user._id,
        action: 'USER_LOGIN_FAILED',
        ipAddress: deviceInfo.ipAddress,
        userAgent: deviceInfo.browser,
        status: 'failure',
        details: { reason: 'Incorrect password' }
      });
      throw new Error('Invalid email or password');
    }

    // If 2FA is active, halt and request verification code
    if (user.twoFactorEnabled) {
      return { user, require2FA: true };
    }

    // Otherwise, generate active access and refresh token session set
    const tokens = await this.createSession(user, deviceInfo);

    // Audit successful authentication
    await AuditLog.create({
      userId: user._id,
      action: 'USER_LOGIN_SUCCESS',
      ipAddress: deviceInfo.ipAddress,
      userAgent: deviceInfo.browser,
      status: 'success'
    });

    return { user, require2FA: false, tokens };
  }

  /**
   * Setup 2FA: returns Speakeasy secret parameters and OTPAuth URL for QR compilation
   */
  public static generate2FASecret(user: IUser): { secret: string; otpauthUrl: string } {
    const secret = speakeasy.generateSecret({
      name: `FinSmartAI:${user.email}`
    });

    return {
      secret: secret.base32,
      otpauthUrl: secret.otpauth_url || ''
    };
  }

  /**
   * Verify and enable 2FA setup for user
   */
  public static async enable2FA(user: IUser, secret: string, code: string): Promise<boolean> {
    const verified = speakeasy.totp.verify({
      secret,
      encoding: 'base32',
      token: code,
      window: 1 // allows 30 seconds clock drift
    });

    if (!verified) {
      return false;
    }

    user.twoFactorEnabled = true;
    user.twoFactorSecret = secret;
    await user.save();
    return true;
  }

  /**
   * Verify 2FA code during login workflow
   */
  public static async verifyLogin2FA(
    user: IUser,
    code: string,
    deviceInfo: { deviceId: string; os: string; browser: string; ipAddress: string }
  ): Promise<{ accessToken: string; refreshToken: string }> {
    if (!user.twoFactorSecret) {
      throw new Error('2FA has not been configured for this account');
    }

    const verified = speakeasy.totp.verify({
      secret: user.twoFactorSecret,
      encoding: 'base32',
      token: code,
      window: 1
    });

    if (!verified) {
      throw new Error('Invalid authentication code');
    }

    // Create session and log audits
    const tokens = await this.createSession(user, deviceInfo);
    await AuditLog.create({
      userId: user._id,
      action: 'USER_MFA_SUCCESS',
      ipAddress: deviceInfo.ipAddress,
      userAgent: deviceInfo.browser,
      status: 'success'
    });

    return tokens;
  }

  /**
   * Rotate Refresh Tokens (Refresh Token Rotation pattern)
   */
  public static async rotateRefreshToken(
    rawRefreshToken: string,
    deviceInfo: { ipAddress: string; browser: string }
  ): Promise<{ accessToken: string; refreshToken: string }> {
    const hashedToken = crypto.createHash('sha256').update(rawRefreshToken).digest('hex');
    
    const session = await UserSession.findOne({ refreshTokenHash: hashedToken, isValid: true });
    if (!session) {
      throw new Error('Invalid session or session has been revoked');
    }

    // If session has expired
    if (new Date() > session.expiresAt) {
      session.isValid = false;
      await session.save();
      throw new Error('Session has expired');
    }

    const user = await User.findById(session.userId);
    if (!user) {
      throw new Error('User account not found');
    }

    // Invalidate previous session token
    session.isValid = false;
    await session.save();

    // Create a new fresh session (Token Rotation)
    const newTokens = await this.createSession(user, {
      deviceId: session.device.deviceId,
      os: session.device.os,
      browser: deviceInfo.browser,
      ipAddress: deviceInfo.ipAddress
    });

    return newTokens;
  }

  /**
   * Invalidate User Session
   */
  public static async logout(rawRefreshToken: string): Promise<void> {
    const hashedToken = crypto.createHash('sha256').update(rawRefreshToken).digest('hex');
    await UserSession.updateMany({ refreshTokenHash: hashedToken }, { $set: { isValid: false } });
  }

  /**
   * Create access / refresh token set and save session parameters in Mongoose database
   */
  private static async createSession(
    user: IUser,
    deviceInfo: { deviceId: string; os: string; browser: string; ipAddress: string }
  ): Promise<{ accessToken: string; refreshToken: string }> {
    const accessToken = jwt.sign({ id: user._id, role: user.role }, JWT_SECRET, { expiresIn: '15m' });
    const rawRefreshToken = crypto.randomBytes(40).toString('hex');
    
    // Hash refresh token for DB security
    const refreshTokenHash = crypto.createHash('sha256').update(rawRefreshToken).digest('hex');
    
    const sessionExpires = new Date();
    sessionExpires.setDate(sessionExpires.getDate() + 7); // 7 days lifespan

    // Save session
    await UserSession.create({
      userId: user._id,
      refreshTokenHash,
      device: {
        deviceId: deviceInfo.deviceId,
        os: deviceInfo.os,
        browser: deviceInfo.browser,
        ipAddress: deviceInfo.ipAddress,
        lastActive: new Date(),
        isTrusted: true
      },
      isValid: true,
      expiresAt: sessionExpires
    });

    return { accessToken, refreshToken: rawRefreshToken };
  }
}
