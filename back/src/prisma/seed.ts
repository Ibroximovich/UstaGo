import { PrismaClient, UserRole } from '@prisma/client';
import dotenv from 'dotenv';
import { hashPassword } from '../utils/password';
import { normalizePhone } from '../utils/phone';

dotenv.config();

const prisma = new PrismaClient();

const INITIAL_CATEGORIES = [
  { name: 'Elektrik', slug: 'elektrik', icon: 'zap' },
  { name: 'Santexnik', slug: 'santexnik', icon: 'droplet' },
  { name: 'Duradgor', slug: 'duradgor', icon: 'hammer' },
  { name: 'Maishiy texnika', slug: 'maishiy-texnika', icon: 'wrench' },
  { name: 'Mayda ta’mirlash', slug: 'mayda-tamirlash', icon: 'tool' },
] as const;

async function main(): Promise<void> {
  console.log('Starting UstaTop database seed...');

  // 1. Seed initial categories (idempotent via upsert)
  for (const category of INITIAL_CATEGORIES) {
    await prisma.category.upsert({
      where: { slug: category.slug },
      update: {
        name: category.name,
        icon: category.icon,
        isActive: true,
      },
      create: {
        name: category.name,
        slug: category.slug,
        icon: category.icon,
        isActive: true,
      },
    });
  }
  console.log(`Seeded ${INITIAL_CATEGORIES.length} categories.`);

  // Never invent credentials or change an existing account.
  const adminFullName = process.env.SEED_ADMIN_FULL_NAME || 'UstaTop Admin';
  const adminPhoneRaw = process.env.SEED_ADMIN_PHONE;
  if (!adminPhoneRaw) {
    console.log('No admin phone configured. Skipping admin creation.');
    return;
  }
  const adminPassword = process.env.SEED_ADMIN_PASSWORD;
  const adminPhone = normalizePhone(adminPhoneRaw);

  const existingAdmin = await prisma.user.findUnique({
    where: { phone: adminPhone },
  });

  if (existingAdmin) {
    console.log('Account already exists. Skipping admin creation.');
  } else {
    if (!adminPassword || !/^\+[1-9]\d{8,14}$/.test(adminPhone)) throw Error('Admin seed credentials required.');
    const passwordHash = await hashPassword(adminPassword);
    await prisma.user.create({
      data: {
        fullName: adminFullName,
        phone: adminPhone,
        passwordHash,
        role: UserRole.ADMIN,
        isActive: true,
      },
    });
    console.log('Created admin user.');
  }

  console.log('Database seed completed successfully.');
}

main()
  .catch(() => {
    console.error('Database seed failed.');
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
