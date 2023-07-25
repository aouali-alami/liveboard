import type { Activity, BoardSnapshot, BoardSummary, UserSummary } from '@liveboard/shared';
import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { AuthUser } from '../auth/auth.types';
import { CurrentUser } from '../auth/current-user.decorator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { BoardsService } from './boards.service';
import { ActivityQueryDto, AddMemberDto, CreateBoardDto } from './dto/boards.dto';

@ApiTags('boards')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('boards')
export class BoardsController {
  constructor(private readonly boards: BoardsService) {}

  @Get()
  list(@CurrentUser() user: AuthUser): Promise<BoardSummary[]> {
    return this.boards.listForUser(user.id);
  }

  @Post()
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateBoardDto): Promise<BoardSummary> {
    return this.boards.create(user.id, dto.name);
  }

  @Get(':id')
  async snapshot(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<BoardSnapshot> {
    await this.boards.assertMember(id, user.id);
    return this.boards.getSnapshot(id);
  }

  @Get(':id/members')
  async members(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<UserSummary[]> {
    await this.boards.assertMember(id, user.id);
    return this.boards.listMembers(id);
  }

  @Post(':id/members')
  async addMember(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AddMemberDto,
  ): Promise<UserSummary[]> {
    await this.boards.assertMember(id, user.id);
    return this.boards.addMember(id, dto.email);
  }

  /** The activity timeline; clients pass `after` to catch up after a reconnect. */
  @Get(':id/activity')
  async activity(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: ActivityQueryDto,
  ): Promise<Activity[]> {
    await this.boards.assertMember(id, user.id);
    return this.boards.listActivity(id, query);
  }
}
