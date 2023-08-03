import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { AppModule } from './app.module';
import { configureApp } from './app.setup';
import { parseOrigins, type Env } from './config/env';
import { SocketIoAdapter } from './realtime/socket-io.adapter';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule);
  const config = app.get<ConfigService<Env, true>>(ConfigService);
  const origins = parseOrigins(config.get('CORS_ORIGIN', { infer: true }));

  configureApp(app);
  app.enableCors({ origin: origins });
  app.enableShutdownHooks();

  const socketAdapter = new SocketIoAdapter(app, origins);
  const redisUrl = config.get('REDIS_URL', { infer: true });
  if (redisUrl) await socketAdapter.connectToRedis(redisUrl);
  app.useWebSocketAdapter(socketAdapter);

  const swagger = new DocumentBuilder()
    .setTitle('LiveBoard API')
    .setDescription('REST endpoints for auth and boards. Board changes happen over Socket.IO.')
    .setVersion('1.0')
    .addBearerAuth()
    .build();
  SwaggerModule.setup('docs', app, SwaggerModule.createDocument(app, swagger));

  const port = config.get('PORT', { infer: true });
  await app.listen(port);
  new Logger('Bootstrap').log(`API listening on port ${port} (docs at /docs)`);
}

void bootstrap();
