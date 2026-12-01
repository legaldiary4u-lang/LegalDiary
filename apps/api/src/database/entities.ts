import { AuditLog } from './entities/audit-log.entity.js';
import { Case } from './entities/case.entity.js';
import { ChamberInvite } from './entities/chamber-invite.entity.js';
import { ChamberMember } from './entities/chamber-member.entity.js';
import { Chamber } from './entities/chamber.entity.js';
import { Hearing } from './entities/hearing.entity.js';
import { RefreshToken } from './entities/refresh-token.entity.js';
import { User } from './entities/user.entity.js';

/** The import point for entities. Each class lives in its own file under ./entities/. */
export { AuditLog, Case, Chamber, ChamberInvite, ChamberMember, Hearing, RefreshToken, User };

/** For the migration CLI only; the app registers entities per module (autoLoadEntities). */
export const ENTITIES = [User, RefreshToken, Chamber, ChamberMember, ChamberInvite, Case, Hearing, AuditLog];
