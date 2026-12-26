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

  // 2. Seed initial admin user (idempotent via upsert)
  const adminFullName = process.env.SEED_ADMIN_FULL_NAME || 'UstaTop Admin';
  const adminPhoneRaw = process.env.SEED_ADMIN_PHONE || '+998900000000';
  const adminPassword = process.env.SEED_ADMIN_PASSWORD || 'ChangeMe123!';
  const adminPhone = normalizePhone(adminPhoneRaw);

  const existingAdmin = await prisma.user.findUnique({
    where: { phone: adminPhone },
  });

  if (existingAdmin) {
    console.log(`Admin user with phone ${adminPhone} already exists. Skipping creation.`);
  } else {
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
    console.log(`Created admin user: ${adminPhone}`);
  }

  console.log('Database seed completed successfully.');
}

main()
  .catch((error: unknown) => {
    console.error('Database seed failed:', error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
