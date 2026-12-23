import { Router } from 'express';
import { listTeam, inviteTeammate, acceptInvite, removeTeammate } from '../controllers/teamController.js';
import { requireAuth } from '../middleware/auth.js';
import { requireRole } from '../middleware/roles.js';
import { ROLES } from '../constants/roles.js';

const router = Router();

router.post('/accept-invite', acceptInvite); // public: link from the invite email

router.get('/', requireAuth, requireRole(ROLES.OWNER), listTeam);
router.post('/invite', requireAuth, requireRole(ROLES.OWNER), inviteTeammate);
router.delete('/:userId', requireAuth, requireRole(ROLES.OWNER), removeTeammate);

export default router;
