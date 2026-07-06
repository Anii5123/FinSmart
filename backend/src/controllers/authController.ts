import { Request, Response } from 'express';
import QRCode from 'qrcode';
import { AuthService } from '../services/authService';
import { User } from '../models/User';
import { registerSchema, loginSchema, verify2FASchema } from '../validators/authValidator';
import { logger } from '../config/logger';

export class AuthController {
  /**
   * Register endpoint
   */
  public static async register(req: Request, res: Response): Promise<void> {
    try {
      const payload = registerSchema.parse(req.body);
      const user = await AuthService.register(payload.name, payload.email, payload.password);
      
      res.status(201).json({
        message: 'Registration successful',
        user: {
          id: user._id,
          name: user.name,
          email: user.email,
          preferences: user.preferences
        }
      });
    } catch (error: any) {
      logger.warn('Registration validation failed:', error);
      res.status(400).json({ message: error.message || 'Validation failed' });
    }
  }

  /**
   * Login endpoint
   */
  public static async login(req: Request, res: Response): Promise<void> {
    try {
      const payload = loginSchema.parse(req.body);
      const ipAddress = req.ip || req.socket.remoteAddress || 'unknown';
      
      const result = await AuthService.login(payload.email, payload.password, {
        deviceId: payload.deviceId,
        os: payload.os,
        browser: payload.browser,
        ipAddress
      });

      if (result.require2FA) {
        res.status(200).json({
          message: '2FA authentication code required',
          require2FA: true,
          email: result.user.email
        });
        return;
      }

      if (result.tokens) {
        // Set refresh token in secure cookie
        res.cookie('refreshToken', result.tokens.refreshToken, {
          httpOnly: true,
          secure: process.env.NODE_ENV === 'production',
          sameSite: 'strict',
          maxAge: 7 * 24 * 60 * 60 * 1000 // 7 days
        });

        res.status(200).json({
          message: 'Login successful',
          require2FA: false,
          accessToken: result.tokens.accessToken,
          user: {
            id: result.user._id,
            name: result.user.name,
            email: result.user.email,
            preferences: result.user.preferences
          }
        });
      }
    } catch (error: any) {
      logger.warn('Login failure:', error);
      res.status(400).json({ message: error.message || 'Login failed' });
    }
  }

  /**
   * Request 2FA Setup
   */
  public static async setup2FA(req: Request, res: Response): Promise<void> {
    try {
      if (!req.user) {
        res.status(401).json({ message: 'Unauthorized' });
        return;
      }

      const { secret, otpauthUrl } = AuthService.generate2FASecret(req.user);
      const qrCodeDataUrl = await QRCode.toDataURL(otpauthUrl);

      res.status(200).json({
        secret,
        qrCodeUrl: qrCodeDataUrl
      });
    } catch (error: any) {
      logger.error('2FA setup failed:', error);
      res.status(500).json({ message: 'Failed to generate 2FA setup options' });
    }
  }

  /**
   * Confirm and enable 2FA
   */
  public static async enable2FA(req: Request, res: Response): Promise<void> {
    try {
      if (!req.user) {
        res.status(401).json({ message: 'Unauthorized' });
        return;
      }

      const { secret, code } = req.body;
      if (!secret || !code) {
        res.status(400).json({ message: 'Secret and verification code are required' });
        return;
      }

      const success = await AuthService.enable2FA(req.user, secret, code);
      if (!success) {
        res.status(400).json({ message: 'Invalid verification code' });
        return;
      }

      res.status(200).json({ message: 'Two-factor authentication successfully enabled' });
    } catch (error: any) {
      logger.error('Error enabling 2FA:', error);
      res.status(500).json({ message: 'Failed to enable 2FA' });
    }
  }

  /**
   * Verify login 2FA code
   */
  public static async verify2FA(req: Request, res: Response): Promise<void> {
    try {
      const payload = verify2FASchema.parse(req.body);
      const ipAddress = req.ip || req.socket.remoteAddress || 'unknown';

      const user = await User.findOne({ email: payload.email });
      if (!user) {
        res.status(404).json({ message: 'User not found' });
        return;
      }

      const tokens = await AuthService.verifyLogin2FA(user, payload.code, {
        deviceId: payload.deviceId,
        os: payload.os,
        browser: payload.browser,
        ipAddress
      });

      // Write cookie
      res.cookie('refreshToken', tokens.refreshToken, {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'strict',
        maxAge: 7 * 24 * 60 * 60 * 1000 // 7 days
      });

      res.status(200).json({
        message: '2FA authentication successful',
        accessToken: tokens.accessToken,
        user: {
          id: user._id,
          name: user.name,
          email: user.email,
          preferences: user.preferences
        }
      });
    } catch (error: any) {
      logger.warn('2FA verification failure:', error);
      res.status(400).json({ message: error.message || 'MFA validation failed' });
    }
  }

  /**
   * Rotate session tokens
   */
  public static async refresh(req: Request, res: Response): Promise<void> {
    try {
      const rawRefreshToken = req.cookies.refreshToken;
      if (!rawRefreshToken) {
        res.status(401).json({ message: 'Refresh token not found' });
        return;
      }

      const ipAddress = req.ip || req.socket.remoteAddress || 'unknown';
      const browser = req.headers['user-agent'] || 'unknown';

      const tokens = await AuthService.rotateRefreshToken(rawRefreshToken, { ipAddress, browser });

      // Set new refresh cookie
      res.cookie('refreshToken', tokens.refreshToken, {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'strict',
        maxAge: 7 * 24 * 60 * 60 * 1000
      });

      res.status(200).json({
        accessToken: tokens.accessToken
      });
    } catch (error: any) {
      logger.warn('Token rotation failed:', error);
      res.status(401).json({ message: error.message || 'Session expired' });
    }
  }

  /**
   * Log out session
   */
  public static async logout(req: Request, res: Response): Promise<void> {
    try {
      const rawRefreshToken = req.cookies.refreshToken;
      if (rawRefreshToken) {
        await AuthService.logout(rawRefreshToken);
      }

      res.clearCookie('refreshToken');
      res.status(200).json({ message: 'Successfully logged out' });
    } catch (error: any) {
      logger.error('Logout error:', error);
      res.status(500).json({ message: 'Logout failed' });
    }
  }
}
