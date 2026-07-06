import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { User } from '../models/User';
import { logger } from '../config/logger';

interface DecodedToken {
  id: string;
  role: string;
}

export const authGuard = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      res.status(401).json({ message: 'Authorization token required' });
      return;
    }

    const token = authHeader.split(' ')[1];
    const decoded = jwt.verify(token, process.env.JWT_SECRET || 'fallback-secret-key') as DecodedToken;

    const user = await User.findById(decoded.id);
    if (!user) {
      res.status(401).json({ message: 'User not found or deleted' });
      return;
    }

    req.user = user;
    next();
  } catch (error) {
    logger.warn('Token validation failed:', error);
    res.status(401).json({ message: 'Invalid or expired token' });
  }
};
