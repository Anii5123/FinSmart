import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { AuthService } from '../services/authService';
import { User } from '../models/User';
import { UserSession } from '../models/Session';

jest.mock('../models/User');
jest.mock('../models/Session');
jest.mock('../models/AuditLog');
jest.mock('bcryptjs');
jest.mock('jsonwebtoken');

describe('AuthService Register/Login Unit Tests', () => {
  const mockUserPayload = {
    name: 'Test User',
    email: 'test@user.com',
    password: 'SecurePassword123'
  };

  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('AuthService.register', () => {
    it('should successfully register a user and hash their password', async () => {
      (User.findOne as jest.Mock).mockResolvedValue(null);
      (bcrypt.hash as jest.Mock).mockResolvedValue('hashedPasswordHash');
      
      const mockSavedUser = {
        _id: 'mockUserId123',
        name: mockUserPayload.name,
        email: mockUserPayload.email,
        passwordHash: 'hashedPasswordHash',
        save: jest.fn().mockResolvedValue(this)
      };
      
      (User as unknown as jest.Mock).mockImplementation(() => mockSavedUser);

      const result = await AuthService.register(
        mockUserPayload.name,
        mockUserPayload.email,
        mockUserPayload.password
      );

      expect(User.findOne).toHaveBeenCalledWith({ email: mockUserPayload.email });
      expect(bcrypt.hash).toHaveBeenCalledWith(mockUserPayload.password, 10);
      expect(result.name).toBe(mockUserPayload.name);
    });

    it('should throw an error if the email is already registered', async () => {
      (User.findOne as jest.Mock).mockResolvedValue({ id: 'exists' });

      await expect(
        AuthService.register(mockUserPayload.name, mockUserPayload.email, mockUserPayload.password)
      ).rejects.toThrow('User already exists with this email');
    });
  });

  describe('AuthService.login', () => {
    const mockDevice = {
      deviceId: 'device123',
      os: 'Windows',
      browser: 'Chrome',
      ipAddress: '127.0.0.1'
    };

    it('should successfully login user and return a session token', async () => {
      const mockDbUser = {
        _id: 'mockUserId123',
        email: mockUserPayload.email,
        passwordHash: 'hashedPasswordHash',
        twoFactorEnabled: false
      };

      (User.findOne as jest.Mock).mockResolvedValue(mockDbUser);
      (bcrypt.compare as jest.Mock).mockResolvedValue(true);
      (jwt.sign as jest.Mock).mockReturnValue('mockAccessTokenVal');
      (UserSession.create as jest.Mock).mockResolvedValue({ id: 'sessionId' });

      const result = await AuthService.login(
        mockUserPayload.email,
        mockUserPayload.password,
        mockDevice
      );

      expect(User.findOne).toHaveBeenCalledWith({ email: mockUserPayload.email });
      expect(bcrypt.compare).toHaveBeenCalledWith(mockUserPayload.password, 'hashedPasswordHash');
      expect(result.require2FA).toBe(false);
      expect(result.tokens).toBeDefined();
      expect(result.tokens?.accessToken).toBe('mockAccessTokenVal');
    });

    it('should throw an error if password comparisons fail', async () => {
      const mockDbUser = {
        _id: 'mockUserId123',
        email: mockUserPayload.email,
        passwordHash: 'hashedPasswordHash'
      };

      (User.findOne as jest.Mock).mockResolvedValue(mockDbUser);
      (bcrypt.compare as jest.Mock).mockResolvedValue(false);

      await expect(
        AuthService.login(mockUserPayload.email, mockUserPayload.password, mockDevice)
      ).rejects.toThrow('Invalid email or password');
    });
  });
});
