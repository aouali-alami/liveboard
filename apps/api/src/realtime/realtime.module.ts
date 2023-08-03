import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { BoardsModule } from '../boards/boards.module';
import { CardsModule } from '../cards/cards.module';
import { BoardGateway } from './board.gateway';

@Module({
  imports: [AuthModule, BoardsModule, CardsModule],
  providers: [BoardGateway],
})
export class RealtimeModule {}
