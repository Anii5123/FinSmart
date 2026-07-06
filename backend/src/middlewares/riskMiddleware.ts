import { Request, Response, NextFunction } from 'express';
import { UserSession } from '../models/Session';
import { AuditLog } from '../models/AuditLog';
import { logger } from '../config/logger';

export const riskAssessmentGuard = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const ipAddress = req.ip || req.socket.remoteAddress || 'unknown';
    const userAgent = req.headers['user-agent'] || 'unknown';

    // If request is authenticated, cross-reference session data
    if (req.user) {
      const activeSession = await UserSession.findOne({
        userId: req.user._id,
        isValid: true
      }).sort({ createdAt: -1 });

      if (activeSession) {
        const sessionDevice = activeSession.device;
        
        // Detect variations in User Agent or IP (Risk factors)
        const ipMismatch = sessionDevice.ipAddress !== ipAddress;
        const uaMismatch = sessionDevice.browser !== userAgent && !userAgent.includes('Postman') && !userAgent.includes('Jest');

        if (ipMismatch || uaMismatch) {
          logger.warn(`Unusual login risk detected for user: ${req.user.email}. IP Change: ${ipMismatch}, UA Change: ${uaMismatch}`);
          
          // Write an entry to the Audit Log database
          await AuditLog.create({
            userId: req.user._id,
            action: 'SUSPICIOUS_REQUEST_ALERT',
            ipAddress,
            userAgent,
            status: 'failure',
            details: {
              reason: 'Unusual IP or user-agent change detected mid-session',
              originalIP: sessionDevice.ipAddress,
              incomingIP: ipAddress,
              originalUA: sessionDevice.browser,
              incomingUA: userAgent
            }
          });
          
          // In a high-security context, we would challenge the user or require re-auth
          // For now, we log the alert and allow execution (auditing only) to avoid locking out developers
        }
      }
    }

    next();
  } catch (error) {
    logger.error('Error executing risk assessment guard:', error);
    next(); // Fail-open for request handling
  }
};
