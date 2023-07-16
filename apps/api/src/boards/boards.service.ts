import type { Activity, BoardSnapshot, BoardSummary, UserSummary } from '@liveboard/shared';
import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { activityUserSelect, toActivity, toBoardSummary, toCard } from '../common/mappers';
import { PrismaService } from '../prisma/prisma.service';

const DEFAULT_COLUMNS = ['To do', 'In progress', 'Done'];
const DEFAULT_ACTIVITY_LIMIT = 50;

@Injectable()
export class BoardsService {
  constructor(private readonly prisma: PrismaService) {}

  async listForUser(userId: string): Promise<BoardSummary[]> {
    const boards = await this.prisma.board.findMany({
      where: { members: { some: { userId } } },
      orderBy: { createdAt: 'asc' },
    });
    return boards.map(toBoardSummary);
  }

  async create(userId: string, name: string): Promise<BoardSummary> {
    const board = await this.prisma.board.create({
      data: {
        name,
        members: { create: { userId } },
        columns: { create: DEFAULT_COLUMNS.map((title, position) => ({ title, position })) },
      },
    });
    return toBoardSummary(board);
  }

  /** Board access is scoped to members; every board entry point goes through this check. */
  async assertMember(boardId: string, userId: string): Promise<void> {
    const membership = await this.prisma.boardMember.findUnique({
      where: { boardId_userId: { boardId, userId } },
    });
    if (!membership) throw new ForbiddenException('You are not a member of this board');
  }

  async getSnapshot(boardId: string): Promise<BoardSnapshot> {
    const [board, activity] = await this.prisma.$transaction([
      this.prisma.board.findUnique({
        where: { id: boardId },
        include: { columns: { orderBy: { position: 'asc' } }, cards: true },
      }),
      this.prisma.activity.aggregate({ where: { boardId }, _max: { id: true } }),
    ]);
    if (!board) throw new NotFoundException('Board not found');

    return {
      board: toBoardSummary(board),
      columns: board.columns.map(({ id, title, position }) => ({ id, title, position })),
      cards: board.cards.map(toCard),
      lastActivityId: activity._max.id ?? 0,
    };
  }

  async listMembers(boardId: string): Promise<UserSummary[]> {
    const members = await this.prisma.boardMember.findMany({
      where: { boardId },
      orderBy: { createdAt: 'asc' },
      include: { user: { select: { id: true, name: true } } },
    });
    return members.map((member) => member.user);
  }

  async addMember(boardId: string, email: string): Promise<UserSummary[]> {
    const user = await this.prisma.user.findUnique({ where: { email } });
    if (!user) throw new NotFoundException('No account uses that email');

    await this.prisma.boardMember.upsert({
      where: { boardId_userId: { boardId, userId: user.id } },
      create: { boardId, userId: user.id },
      update: {},
    });
    return this.listMembers(boardId);
  }

  /** Newest first. With `after`, only the entries a client has not seen yet. */
  async listActivity(
    boardId: string,
    { after, limit = DEFAULT_ACTIVITY_LIMIT }: { after?: number; limit?: number } = {},
  ): Promise<Activity[]> {
    const rows = await this.prisma.activity.findMany({
      where: { boardId, ...(after !== undefined && { id: { gt: after } }) },
      orderBy: { id: 'desc' },
      take: limit,
      include: { user: activityUserSelect },
    });
    return rows.map(toActivity);
  }
}
