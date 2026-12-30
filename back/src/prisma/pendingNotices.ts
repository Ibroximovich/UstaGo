import { prisma } from '../config/prisma';
import { queuePendingApplications } from '../services/moderationNotice.service';

queuePendingApplications()
  .then(count => console.log('Navbatga qo‘shilgan arizalar soni', count))
  .catch(() => { console.error('Arizalarni navbatga qo‘shib bo‘lmadi.'); process.exitCode = 1; })
  .finally(() => prisma.$disconnect());
