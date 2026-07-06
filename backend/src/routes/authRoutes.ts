import { Router } from 'express';
import { AuthController } from '../controllers/authController';
import { authGuard } from '../middlewares/authMiddleware';
import { riskAssessmentGuard } from '../middlewares/riskMiddleware';

const router = Router();

router.post('/register', AuthController.register);
router.post('/login', AuthController.login);
router.post('/verify-2fa', AuthController.verify2FA);
router.post('/refresh', AuthController.refresh);
router.post('/logout', AuthController.logout);

// Protected MFA config routes
router.post('/2fa/setup', authGuard, riskAssessmentGuard, AuthController.setup2FA);
router.post('/2fa/enable', authGuard, riskAssessmentGuard, AuthController.enable2FA);

export default router;
