import { evenRanks } from '@liveboard/shared';
import { PrismaClient } from '@prisma/client';
import { hash } from 'bcryptjs';

/**
 * Demo data: two users sharing one board. Safe to run repeatedly — it only
 * creates what is missing.
 */
const DEMO_PASSWORD = 'demo1234';
const DEMO_USERS = [
  { email: 'anna@liveboard.dev', name: 'Anna' },
  { email: 'ben@liveboard.dev', name: 'Ben' },
];
const DEMO_BOARD = {
  name: 'Product launch',
  columns: [
    {
      title: 'Backlog',
      cards: [
        { title: 'Draft the launch announcement', description: 'Blog post and changelog entry.' },
        { title: 'Collect beta feedback', description: '' },
        { title: 'Record the product demo', description: 'Two windows side by side, under 90s.' },
      ],
    },
    {
      title: 'In progress',
      cards: [
        { title: 'Polish onboarding flow', description: 'First board should take under a minute.' },
        { title: 'Load-test the WebSocket gateway', description: '' },
      ],
    },
    { title: 'Review', cards: [{ title: 'Pricing page copy', description: '' }] },
    { title: 'Done', cards: [{ title: 'Set up CI pipeline', description: '' }] },
  ],
};

const prisma = new PrismaClient();

async function main(): Promise<void> {
  const passwordHash = await hash(DEMO_PASSWORD, 10);
  const users = await Promise.all(
    DEMO_USERS.map((user) =>
      prisma.user.upsert({
        where: { email: user.email },
        update: {},
        create: { ...user, passwordHash },
      }),
    ),
  );

  const existing = await prisma.board.findFirst({
    where: { name: DEMO_BOARD.name, members: { some: { userId: users[0].id } } },
  });
  if (existing) {
    console.log('Demo board already exists, nothing to seed.');
    return;
  }

  const board = await prisma.board.create({
    data: {
      name: DEMO_BOARD.name,
      members: { create: users.map((user) => ({ userId: user.id })) },
    },
  });
  for (const [position, column] of DEMO_BOARD.columns.entries()) {
    const ranks = evenRanks(column.cards.length);
    await prisma.column.create({
      data: {
        boardId: board.id,
        title: column.title,
        position,
        cards: {
          create: column.cards.map((card, i) => ({
            ...card,
            boardId: board.id,
            position: ranks[i],
          })),
        },
      },
    });
  }

  console.log(`Seeded "${DEMO_BOARD.name}" for ${DEMO_USERS.map((u) => u.email).join(' and ')}.`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
